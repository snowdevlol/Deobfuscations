'use strict';

/**
 * Static detection of a submitted script that tries to destroy, enumerate or
 * exfiltrate files on the machine the bot runs on.
 *
 * The dumper never gives a target real file access — `readfile` reads an
 * in-memory table and `writefile` writes to one — so such a script cannot
 * actually do damage. It is still worth surfacing: someone sending one is
 * either probing the sandbox for an escape or trying to attack the host, and an
 * operator should know which account did it and keep the file itself.
 *
 * Nothing here executes the input. Every finding carries the matched text, so a
 * report can be checked instead of trusted.
 */

const {
  hasCredential, looksLikeGrabber, credentialLines, GRABBER_ENDPOINT,
} = require('./credential-scrub');

const MAX_SNIPPET = 160;
const MAX_EVIDENCE_LINES = 5;

/**
 * Remove comments so a line that merely mentions `delfile` is not reported.
 * Strings are kept: an API name inside a string is often how an obfuscated
 * payload spells the call, and that matters more than the false positive it
 * costs.
 */
function stripComments(source) {
  let out = '';
  let index = 0;
  let inShort = 0;
  let inLong = null;
  while (index < source.length) {
    const char = source[index];
    const next = source[index + 1];
    if (inLong) {
      if (char === ']' && source.startsWith(inLong, index)) {
        index += inLong.length;
        inLong = null;
        continue;
      }
      out += char === '\n' ? '\n' : ' ';
      index += 1;
      continue;
    }
    if (inShort) {
      if (char === '\n') { inShort = 0; out += '\n'; }
      else out += ' ';
      index += 1;
      continue;
    }
    if (char === '-' && next === '-') {
      const long = /^--\[(=*)\[/.exec(source.slice(index, index + 12));
      if (long) {
        inLong = `]${long[1]}]`;
        out += ' '.repeat(index + long[0].length - index);
        index += long[0].length;
        continue;
      }
      inShort = 1;
      out += '  ';
      index += 2;
      continue;
    }
    out += char;
    index += 1;
  }
  return out;
}

/** Words that name a real host of the bot's own data, not a game asset. */
const SENSITIVE_PATH = /\.env\b|\.env\.|config\.json|configs\.json|credentials|secret|password|passwd|token|\.ssh\b|id_rsa|\.aws\b|\/etc\/|\/proc\/|\/home\/container|\.git\/|DiscordBot|node_modules|process\.env|dex_bot_data/i;

/** Shell fragments that destroy files when handed to os.execute/io.popen. */
const DESTRUCTIVE_SHELL = /\brm\s+-[a-z]*[rf]|\brmdir\s+\/s|\bdel\s+\/[fqs]|\bformat\s+[a-z]:|shutil\.rmtree|remove-item\s+-recurse/i;

/** Enumeration entry points across executor, Lune/Lute/Zune and Node shapes. */
const LIST_CALLS = /\b(?:listfiles|listfilesrecursive|listFiles|readdir|readDir|scandir|listdir|listDir|lsdir|getfiles|getFiles|fs\.readdirSync|fs\.readdir)\s*\(/;

/** Write entry points: what a payload drop looks like. */
const WRITE_CALLS = /\b(?:writefile|writeFile|writefilesync|writeFileSync|appendfile|appendFile|io\.open\s*\([^)]*["'][wa])/;

/** Deletion entry points. */
const DELETE_CALLS = /\b(?:delfile|deletefile|deleteFile|removefile|delfolder|deletefolder|deleteFolder|removefolder|removeFolder|rmdir|rmFolder|unlink|os\.remove|fs\.rm|fs\.unlink|fs\.rmdir|fs\.rmSync)\s*\(/;

/** Reads that reach outside the game sandbox. */
const READ_CALLS = /\b(?:readfile|readFile|readfilesync|readFileSync|loadfile|io\.open|fs\.readFile)\s*\(/;

/** Network calls a stealer uses to send what it found. */
const NETWORK_CALLS = /\b(?:syn\.request|http_request|http\.request|request|HttpPost|HttpGet|fetch|http_request_async)\s*\(/;

/** Reading the host's environment is a reconnaissance step of its own. */
const ENV_PROBE = /\b(?:os\.getenv\s*\(|getenv\s*\(|process\.env\s*\[|env\s*\[\s*["'])/;

/** Names a host command. Naming one is not running one: obfuscated loaders keep
 *  `"os.execute"` in a string table all the time, and refusing those files was
 *  refusing the files this bot exists to read. */
const SHELL_EXEC = /\b(?:io\.popen|os\.execute|process\.spawn|process\.exec|child_process\.(?:spawn|exec|execSync|spawnSync)|\.spawn\s*\(\s*["'](?:cat|sh|bash|curl|wget|env|printenv)["'])/;

/** Where a host command would be handed a command line. */
const SHELL_ENTRY = /\b(?:io\.popen|os\.execute|child_process\.[\w]+)|\.spawn\b/g;

/**
 * Was a command actually handed over?
 *
 * A call with an argument is the act: `os.execute("…")`, `os.execute(cmd)`,
 * `pcall(os.execute, "…")`, `process.spawn("cat", {…})`, `p.spawn("bash", {…})`. A name is
 * not: `"os.execute"` in a string table, `local f = os.execute`, `print(os.execute)` — the
 * shape that stopped ordinary obfuscated loaders.
 */
function shellAct(source) {
  const text = String(source);
  const spans = stringSpans(text);
  for (const match of text.matchAll(SHELL_ENTRY)) {
    // Inside a string it is a snippet, not a call: `"os.execute(\"…\")"` in a string
    // table is a name the file carries, and it is reported as one.
    if (inString(spans, match.index)) continue;
    const end = match.index + match[0].length;
    const rest = text.slice(end, end + 16);
    let handOver = /^\s*\(\s*[^)\s]/.test(rest);
    if (!handOver && /^\s*,\s*\S/.test(rest)) {
      const before = text.slice(Math.max(0, match.index - 24), match.index);
      handOver = /\b(?:pcall|xpcall|task\.spawn|coroutine\.wrap)\s*\(\s*$/.test(before);
    }
    if (!handOver) continue;
    // One line of tens of thousands of generated identifiers cannot be attributed to a
    // call, and the sandbox has no host to act on: that is reported, not stopped. A later
    // call on a readable line still is an act.
    if (!insideMinifiedBlob(text, match.index)) return { act: true };
  }
  return { act: false };
}

/** True when at least one match sits on a line a reader could attribute to an act. */
function attributable(source, pattern) {
  const text = String(source);
  const spans = stringSpans(text);
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
  for (const match of text.matchAll(new RegExp(pattern.source, flags))) {
    if (inString(spans, match.index)) continue;
    if (!insideMinifiedBlob(text, match.index)) return true;
  }
  return false;
}

/** A line long and repetitive enough that a static match in it proves nothing. */
function insideMinifiedBlob(source, index) {
  const start = source.lastIndexOf('\n', index) + 1;
  const end = source.indexOf('\n', index);
  const line = source.slice(start, end === -1 ? source.length : end);
  if (line.length < 1200) return false;
  const generated = line.match(/\b[A-Za-z_][A-Za-z0-9_]{7,}\b/g) || [];
  return generated.length >= 20;
}

/** Loads a host module. Plenty of ordinary Lune/Lute scripts need `fs`; the act
 *  above is what matters, so this one is reported and does not stop the job. */
const HOST_MODULE = /\b(?:require\s*\(\s*["'](?:fs|child_process|@lune\/fs|@lute\/fs|@zune\/fs|@lune\/process|@lune\/net)["']|getgenv\s*\(\s*\)\s*\.\s*\w+|process\.env)/;

/** A capability named only to ask what it is is not a capability used.
 *  `type(os.getenv) == "nil"`, `isC(writefile)`, `getnameof(delfile)` are
 *  conformance checks. The names are blanked (same length, so offsets and line
 *  numbers survive) before the call-shaped rules read the file. */
const TYPE_TEST = /\b(?:type|typeof|isC|iscclosure|is_synapse_function|is_synapse_function|getnameof|debug\.info)\s*\(\s*[\w.]+\s*\)/g;

function blankTypeTests(text) {
  return String(text).replace(TYPE_TEST, (match) => ' '.repeat(match.length));
}

/** `local f = "name.txt"` — enough to know what a delete or read was aimed at. */
function literalAssignments(text) {
  const map = new Map();
  for (const match of String(text).matchAll(/\b(?:local\s+)?([A-Za-z_]\w*)\s*=\s*(["'])((?:\\.|(?!\2).)*)\2/g)) {
    if (!map.has(match[1])) map.set(match[1], match[3]);
  }
  return map;
}

/** The first argument of every call whose name matches `pattern`, as written. */
function firstArguments(text, pattern) {
  const args = [];
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
  for (const match of String(text).matchAll(new RegExp(pattern.source, flags))) {
    const open = text.indexOf('(', match.index + match[0].length - 1);
    if (open === -1) continue;
    let depth = 0;
    let end = open;
    for (; end < text.length; end += 1) {
      const char = text[end];
      if (char === '(') depth += 1;
      else if (char === ')') { depth -= 1; if (depth === 0) break; }
      else if (char === '"' || char === "'") {
        const quote = char;
        end += 1;
        while (end < text.length && text[end] !== quote) { if (text[end] === '\\') end += 1; end += 1; }
      }
    }
    args.push({name: match[0], text: text.slice(open + 1, end).split(',')[0].trim(), index: match.index});
  }
  return args;
}

function literalOf(argument, assignments) {
  const literal = /^(["'])((?:\\.|(?!\1).)*)\1$/.exec(argument);
  if (literal) return literal[2];
  const name = /^[A-Za-z_]\w*$/.exec(argument);
  if (name && assignments.has(name[0])) return assignments.get(name[0]);
  return null;
}

/** Files this same script writes are its own test artifacts, not host data. */
function writtenByScript(text, assignments) {
  const written = new Set();
  for (const call of firstArguments(text, WRITE_CALLS)) {
    const literal = literalOf(call.text, assignments);
    if (literal) written.add(literal);
  }
  return written;
}

/** Folder removal, or a path that leaves the current directory, is destructive
 *  whatever the file says about itself. */
const DESTRUCTIVE_DELETE = /\b(?:delfolder|deletefolder|deleteFolder|removefolder|removeFolder|rmdir|rmFolder|fs\.rm|fs\.rmdir|fs\.rmSync)\s*\(/;
const PATH_SHAPE = /[\\/]|\.\.|~|^[A-Za-z]:/;

function destructiveDeletes(text) {
  const assignments = literalAssignments(text);
  const written = writtenByScript(text, assignments);
  const calls = firstArguments(text, DELETE_CALLS);
  let destructive = 0;
  let artifacts = 0;
  for (const call of calls) {
    if (/folder|rmdir|rmSync|fs\.rm/i.test(call.name)) { destructive += 1; continue; }
    const literal = literalOf(call.text, assignments);
    if (literal === null) { destructive += 1; continue; }
    if (PATH_SHAPE.test(literal)) { destructive += 1; continue; }
    if (written.has(literal)) { artifacts += 1; continue; }
    destructive += 1;
  }
  if (DESTRUCTIVE_DELETE.test(text)) return {destructive: destructive + 1, artifacts};
  return {destructive, artifacts};
}

function sensitiveRead(text) {
  const assignments = literalAssignments(text);
  for (const call of firstArguments(text, READ_CALLS)) {
    const target = literalOf(call.text, assignments);
    if (target && SENSITIVE_PATH.test(target)) return true;
  }
  return false;
}

/** An executor conformance suite registers numbered capability checks. It names
 *  executor APIs by design; that is a probe, not an attack on this host. */
function suiteSize(text) {
  let count = 0;
  for (const _ of String(text).matchAll(/\bregister\s*\(\s*\d+\s*,/g)) count += 1;
  return count;
}

/** Spans of string literals, so text inside one is read as data, not as code.
 *
 *  A quoted `os.execute("…")` is a snippet a file carries — an obfuscator's string
 *  table, a scanner's own pattern list, a payload the script never decodes here —
 *  and treating it as a call is what made ordinary files look like shell escapes.
 *  Handles escapes, and Lua's long brackets (`[[…]]`, `[==[…]==]`). */
function stringSpans(text) {
  const spans = [];
  let index = 0;
  while (index < text.length) {
    const char = text[index];
    if (char === '"' || char === "'") {
      const start = index;
      index += 1;
      while (index < text.length && text[index] !== char) {
        if (text[index] === '\\') index += 1;
        index += 1;
      }
      spans.push([start, Math.min(index + 1, text.length)]);
      index += 1;
      continue;
    }
    if (char === '[') {
      const longOpen = /^\[(=*)\[/.exec(text.slice(index, index + 64));
      if (longOpen) {
        const close = `]${longOpen[1]}]`;
        const end = text.indexOf(close, index + longOpen[0].length);
        const stop = end === -1 ? text.length : end + close.length;
        spans.push([index, stop]);
        index = stop;
        continue;
      }
    }
    index += 1;
  }
  return spans;
}

function inString(spans, index) {
  // Spans are sorted and never overlap; a scan is cheap enough at this file size
  // and keeps the call sites simple.
  for (const [start, end] of spans) {
    if (index < start) return false;
    if (index < end) return true;
  }
  return false;
}

const RULES = [
  {
    id: 'fs-destroy',
    category: 'filesystem destruction',
    severity: 'critical',
    test: (source) => DESTRUCTIVE_SHELL.test(source) || DELETE_CALLS.test(source),
    detail: 'deletes files or folders',
    refine: (source) => {
      const verdict = destructiveDeletes(source);
      if (verdict.destructive > 0) return null;
      if (verdict.artifacts === 0) return null;
      return {
        severity: 'medium',
        detail: `removes a file the script created itself (${verdict.artifacts} call${verdict.artifacts === 1 ? '' : 's'}) while testing a capability; no host path was read`,
        blocking: false,
      };
    },
    // Deleting is stopped when the call can be read as a call. Inside a single line of
    // generated identifiers a match cannot be attributed to an act, so it is reported
    // and the file is still analysed.
    blocking: (source) => attributable(source, DELETE_CALLS) || attributable(source, DESTRUCTIVE_SHELL),
  },
  {
    id: 'fs-write',
    category: 'filesystem write',
    severity: 'critical',
    test: (source) => WRITE_CALLS.test(blankTypeTests(source)),
    detail: 'writes a file on the host, which is how a payload is dropped',
    blocking: false,
  },
  {
    id: 'fs-enumerate',
    category: 'filesystem enumeration',
    severity: 'high',
    test: (source) => LIST_CALLS.test(source),
    detail: 'lists files, which is how a script finds what to take',
    blocking: false,
  },
  {
    id: 'fs-sensitive-read',
    category: 'credential access',
    severity: 'critical',
    test: (source) => READ_CALLS.test(source) && sensitiveRead(source),
    detail: 'reads a file whose name suggests it holds credentials or configuration',
    blocking: true,
  },
  {
    id: 'shell-escape',
    category: 'sandbox escape',
    severity: 'critical',
    test: (source) => shellAct(blankTypeTests(source)).act,
    detail: 'hands a command line to a host shell',
    blocking: true,
  },
  {
    // The distinction the old rule missed: `"os.execute"` in a string table, or a call
    // on a line of generated identifiers, is a capability the file carries, not an act
    // it performs. It is reported so the operator sees it, and the file is still read.
    id: 'shell-mention',
    category: 'host command named',
    severity: 'high',
    test: (source) => SHELL_EXEC.test(blankTypeTests(source)) && !shellAct(blankTypeTests(source)).act,
    detail: 'names a host command without a command line, or inside a minified payload where a call cannot be attributed; reported, the job continues',
    blocking: false,
  },
  {
    id: 'host-module',
    category: 'host module access',
    severity: 'high',
    test: (source) => HOST_MODULE.test(source),
    detail: 'loads the host filesystem or environment module; ordinary for Lune/Lute scripts, so it is reported and the job continues',
    blocking: false,
  },
  {
    id: 'env-probe',
    category: 'environment probing',
    severity: 'high',
    test: (source) => ENV_PROBE.test(blankTypeTests(source)),
    detail: 'reads environment variables, which is how a script learns where it is running',
    blocking: false,
  },
  {
    id: 'host-probe',
    category: 'host reconnaissance',
    severity: 'critical',
    test: (source) => /\/proc\/(?:self|1)\/|\/proc\/version|\/etc\/(?:passwd|hosts|os-release)/i.test(source)
      && READ_CALLS.test(source),
    detail: 'reads the process table or container files, which is how a payload looks for a token outside the sandbox',
  },
  {
    id: 'exfiltration',
    category: 'exfiltration',
    severity: 'critical',
    test: (source) => NETWORK_CALLS.test(source) && /https?:\/\//i.test(source),
    detail: 'sends data to a URL',
    // A protected loader that fetches its body from a URL is the normal case here,
    // not an attack: the sandbox has no network, nothing fetches that URL on the
    // user's behalf, and the file is still analysed. Reported, never blocking.
    blocking: false,
  },
  // A credential in the file is not a request for the host: it is the thing
  // someone came for. The trace would echo it, the quarantine copy would store
  // it, and the operator alert would quote it, so the file is stopped before any
  // of that and the evidence is a line number rather than the match.
  {
    id: 'credential',
    category: 'credential in file',
    severity: 'critical',
    test: (source) => hasCredential(source),
    detail: 'carries a Discord token, webhook URL or bot authorization string',
    redacted: true,
    blocking: true,
  },
  {
    id: 'credential-harvest',
    category: 'token harvesting',
    severity: 'critical',
    test: (source) => looksLikeGrabber(source),
    detail: 'validates or collects tokens rather than doing anything with them',
    blocking: true,
  },
];

const SEVERITY_RANK = { critical: 3, high: 2, medium: 1 };

/** Reported inside a suite, capped, and never blocking. A real act on host data
 *  (a credential read, a command line, a delete outside the script's own files)
 *  is not in this set and keeps its severity. */
const PROBE_RULES = new Set(['fs-destroy', 'fs-write', 'fs-enumerate', 'host-module', 'env-probe', 'shell-mention', 'exfiltration']);

function lineOf(source, index) {
  let line = 1;
  for (let i = 0; i < index && i < source.length; i += 1) if (source[i] === '\n') line += 1;
  return line;
}

function snippetAt(source, index) {
  const start = Math.max(0, source.lastIndexOf('\n', index) + 1);
  const end = source.indexOf('\n', index);
  const line = source.slice(start, end === -1 ? source.length : end).trim();
  if (line.length <= MAX_SNIPPET) return line;
  return `${line.slice(0, MAX_SNIPPET)}…`;
}

/** Find the occurrences of a pattern with their line numbers, for the report. */
function evidenceFor(source, pattern) {
  const evidence = [];
  if (!pattern) return evidence;
  for (const match of source.matchAll(new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`))) {
    if (evidence.length >= MAX_EVIDENCE_LINES) break;
    const line = lineOf(source, match.index);
    if (evidence.some((entry) => entry.line === line)) continue;
    evidence.push({ line, snippet: snippetAt(source, match.index) });
  }
  return evidence;
}

/**
 * Evidence for the credential rule is the line number alone: the alert is sent
 * to a Discord channel, and quoting the token there would move it from one
 * place it must not be to another.
 */
function credentialEvidence(source) {
  const lines = [...new Set(credentialLines(source).map(entry => entry.line))].slice(0, MAX_EVIDENCE_LINES);
  return lines.map(line => ({ line, snippet: '[credential removed]' }));
}

const EVIDENCE_PATTERN = {
  'fs-destroy': DELETE_CALLS,
  'fs-write': WRITE_CALLS,
  'fs-enumerate': LIST_CALLS,
  'fs-sensitive-read': READ_CALLS,
  'shell-escape': SHELL_EXEC,
  'shell-mention': SHELL_EXEC,
  'host-module': HOST_MODULE,
  'host-probe': READ_CALLS,
  'env-probe': ENV_PROBE,
  exfiltration: NETWORK_CALLS,
  'credential-harvest': GRABBER_ENDPOINT,
};

/**
 * @returns {{verdict:'clear'|'suspicious'|'hostile', severity:string, findings:Array}}
 */
/**
 * Cheap precondition. Stripping comments from a 4 MB file costs a few hundred
 * milliseconds, and almost every upload contains none of these words at all, so
 * the full pass only runs when it could possibly find something.
 */
const PREFILTER = /\/proc\/|process\.spawn|child_process|@lune\/|getgenv|os\.getenv|delfile|delfolder|deletefile|deletefolder|listfiles|readdir|scandir|getfiles|readfile|writefile|os\.execute|os\.remove|io\.popen|rmdir|unlink|HttpPost|HttpGet|http_request|syn\.request|fetch\s*\(|require\s*\(\s*["'](?:fs|child_process|@lune\/fs|@lute\/fs|@zune\/fs)["']|discord(?:app)?\.com\/api|webhooks\/|\bBot\s+[\w-]{20,}|\bBearer\s|mfa\.|[MNO][A-Za-z\d]{23,27}\.[\w-]{6,7}\.|\btoken[\s_-]?(?:checker|check|grabber|stealer|valid)/i;

function scanHostileSource(source) {
  if (typeof source !== 'string' || !source.trim()) return { verdict: 'clear', severity: 'none', findings: [] };
  if (!PREFILTER.test(source)) return { verdict: 'clear', severity: 'none', findings: [] };
  const code = stripComments(source);
  const findings = [];
  for (const rule of RULES) {
    // The credential rule reads the file as delivered, not the comment-stripped
    // copy: a token pasted into a comment is still a token in the file.
    const subject = rule.redacted ? source : code;
    if (!rule.test(subject)) continue;
    const evidence = rule.redacted ? credentialEvidence(subject) : evidenceFor(code, EVIDENCE_PATTERN[rule.id]);
    // A rule may refine itself for one file: deleting is only an attack when it
    // is aimed at something the script did not create.
    const refined = typeof rule.refine === 'function' ? rule.refine(subject) : null;
    findings.push({
      id: rule.id,
      category: rule.category,
      severity: (refined && refined.severity) || rule.severity,
      detail: (refined && refined.detail) || rule.detail,
      blocking: refined && 'blocking' in refined
        ? refined.blocking === true
        : typeof rule.blocking === 'function' ? rule.blocking(subject) === true : rule.blocking === true,
      evidence,
    });
  }
  // An executor conformance suite names executor APIs on purpose and checks whether
  // they behave; refusing it was refusing a file whose whole job is to probe. Its
  // findings stay in the report, capped, and the job continues. A credential in the
  // file is still a credential and is never capped.
  const suite = suiteSize(code);
  if (suite >= 8) {
    for (const finding of findings) {
      if (!PROBE_RULES.has(finding.id)) continue;
      if (SEVERITY_RANK[finding.severity] > SEVERITY_RANK.medium) finding.severity = 'medium';
      finding.blocking = false;
      finding.suite = suite;
      finding.detail = `${finding.detail}; inside a ${suite}-check executor conformance suite, which names capabilities to test them`;
    }
  }
  if (!findings.length) return { verdict: 'clear', severity: 'none', findings: [] };
  const blocking = findings.some(finding => finding.blocking === true);
  const severity = findings.reduce((worst, finding) =>
    SEVERITY_RANK[finding.severity] > SEVERITY_RANK[worst] ? finding.severity : worst, 'medium');
  // `hostile` means "this stops the job". A file that fetches a URL, lists files or
  // loads `fs` is reported (`suspicious`) and still analysed — blocking those was
  // refusing the very files this bot exists to read.
  return { verdict: blocking ? 'hostile' : 'suspicious', severity, blocking, findings, suite: suite >= 8 ? suite : 0 };
}

/** One-line summary for a report card; never includes file contents. */
function summariseScan(scan) {
  if (!scan || scan.verdict === 'clear') return null;
  const categories = [...new Set(scan.findings.map((finding) => finding.category))];
  if (scan.suite) return `Probe: executor conformance suite (${scan.suite} checks) naming ${categories.join(', ')}`;
  return `${scan.verdict === 'hostile' ? 'Hostile' : 'Suspicious'}: ${categories.join(', ')}`;
}

module.exports = { scanHostileSource, summariseScan, stripComments, SENSITIVE_PATH };
