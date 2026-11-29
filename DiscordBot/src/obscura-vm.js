'use strict';
// Static analysis of an Obscura VM payload (the shape a `.get`/`.deobf` user
// actually ends up with). The payload is a generated Lua program that carries
// its protected body as escaped byte literals and interprets it with a small
// dispatcher; nothing here executes it, and nothing here claims to have lifted
// the interpreters back into source. What it does is read the shape, decode the
// byte literals, and recover the printable strings and constants the payload
// uses, which is where the endpoints, keys and error messages live.
//
// The report is written as a Lua program that returns a table, so it can be
// read as a file, pasted back into the bot, or inspected by any Lua parser.

const fs = require('node:fs');

const MAX_SOURCE_BYTES = 8 * 1024 * 1024;
const MAX_REGION = 4 * 1024 * 1024;
const MIN_BLOB_BYTES = 12;
const MIN_STRING = 5;
const MAX_STRINGS = 400;
const MAX_NUMBERS = 64;

// Evidence, not authentication: every signal here is something a forged wrapper
// could also contain, so a single one is never enough.
const SIGNALS = [
  { key: 'header', weight: 45, test: source => /^--\s*Obscura VM\s*\[[0-9a-f]{8,}\]/im.exec(source) },
  { key: 'badOpcode', weight: 20, test: source => source.includes('VM: bad opcode') },
  { key: 'integrity', weight: 20, test: source => source.includes('VM: integrity check failed') },
  { key: 'numericConstant', weight: 10, test: source => source.includes('VM: invalid numeric constant') },
  { key: 'bit32', weight: 10, test: source => /bit32\.bxor|bit\.bxor/.test(source) },
  { key: 'wrap32', weight: 10, test: source => source.includes('%4294967296') },
  { key: 'mixedEnv', weight: 5, test: source => /unpack or table\.unpack/.test(source) && /getfenv and getfenv\(\)/.test(source) },
];

// A bootstrap is the other half of the same product: the loader a game client
// runs, which asks the host for a nonce and then for the payload. It is small,
// it is readable, and it is what a user is left holding when the payload path is
// gated — so it is worth naming field by field instead of calling it unknown.
const BOOTSTRAP_SIGNALS = [
  { key: 'handshake', weight: 40, test: source => /op=hsnonce/.test(source) },
  { key: 'antiHookCalls', weight: 30, test: source => /op=ahdump/.test(source) },
  { key: 'dumperBanner', weight: 30, test: source => /Unauthorized script dump detected/.test(source) },
  { key: 'roundTripToken', weight: 20, test: source => /__odrt/.test(source) },
  { key: 'projectToken', weight: 10, test: source => /\/k\/"\s*\.\.\s*PT|"\/k\/"\.\.PT/.test(source) },
];

// The one-line loader is the third shape users actually paste: it names the
// script by id and calls it with `loadstring`. There is no payload in it, but the
// id is the whole handshake target, so it is worth reporting as a loader.
const ENTRY_PATTERN = /https:\/\/(?:api|protected)\.obscuravm\.com\/(?:scripts\/(\d{6,25})|[0-9a-f]{8,64}\/[0-9a-f]{16,128}\/download)/;

function loader(source) {
  const text = String(source ?? '');
  if (!/loadstring\s*\(/.test(text) || !/game\s*:\s*HttpGet/.test(text)) return null;
  const entry = ENTRY_PATTERN.exec(text);
  if (!entry) return null;
  const url = entry[0];
  return {
    detected: true,
    kind: 'loader',
    score: 100,
    confidence: 'high',
    signals: ['loadstringHttpGet', entry[1] ? 'scriptId' : 'downloadEntry'],
    url,
    endpoint: new URL(url).origin,
    scriptId: entry[1] || null,
    // The loader is what the author hands out; the payload is what the entry
    // answers to a game client.
    note: 'the protected script is behind this URL, not in this file',
  };
}

/** The bootstrap's own challenge: h = (h * 31 + byte) % 16777213, as %06x. */
function challenge(keys) {
  if (!Array.isArray(keys) || keys.length !== 2) return null;
  let hash = 0;
  for (const byte of Buffer.from(keys.join(''), 'latin1')) hash = (hash * 31 + byte) % 16777213;
  return hash.toString(16).padStart(6, '0');
}

function bootstrap(source) {
  const text = String(source ?? '');
  const signals = [];
  let score = 0;
  for (const signal of BOOTSTRAP_SIGNALS) {
    if (!signal.test(text)) continue;
    signals.push(signal.key);
    score += signal.weight;
  }
  if (score < 40) return null;

  // The bootstrap states its own coordinates in one assignment.
  const triple = /"([^"]+)"\s*,\s*"([0-9a-f]{16,})"\s*,\s*"([^"]+)"/.exec(text);
  const keys = /([0-9a-f]{16})"\s*,\s*"([0-9a-f]{16})"/.exec(text);
  const base = triple ? triple[1] : null;
  const project = triple ? triple[2] : null;
  const download = triple ? triple[3] : null;
  const request = [];
  for (const flag of ['rx', 'op', 'c', 'r', 'uid', 'pid', 'plr', 'exec', 'hwid', 'drt', 'n', 'rt', 't', 'x']) {
    if (new RegExp(`[?&]${flag}=`).test(text)) request.push(flag);
  }
  // A detected client is handed this variant: it leads with a blocking banner
  // and a base that is not the project's own, so following it only records more.
  const decoy = /^\s*--[^\n]*(?:Detected and blocked|Unauthorized script dump)/i.test(text);
  return {
    detected: true,
    kind: 'bootstrap',
    decoy,
    score,
    confidence: score >= 90 ? 'high' : 'medium',
    signals,
    base,
    project,
    download,
    keys: keys ? [keys[1], keys[2]] : null,
    challenge: keys ? challenge([keys[1], keys[2]]) : null,
    request,
    // Everything this loader asks the client for before it may download.
    clientChecks: ['uid', 'pid', 'plr', 'exec', 'hwid'].filter(flag => request.includes(flag)),
    protections: [
      signals.includes('antiHookCalls') ? 'antiHookProbe' : null,
      signals.includes('roundTripToken') ? 'roundTripToken' : null,
      /gethwid/.test(text) || /GetClientId/.test(text) ? 'hardwareId' : null,
    ].filter(Boolean),
    vmPayload: false,
  };
}

/** Decode the Lua escape sequences a generated byte literal is made of. */
function unescape(text) {
  const out = [];
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch !== '\\') { out.push(text.charCodeAt(i) & 0xff); continue; }
    const next = text[i + 1];
    if (next >= '0' && next <= '9') {
      const match = /^\d{1,3}/.exec(text.slice(i + 1));
      out.push(Number(match[0]) & 0xff);
      i += match[0].length;
      continue;
    }
    const escapes = { n: 10, t: 9, r: 13, a: 7, b: 8, f: 12, v: 11, '\\': 92, '"': 34, "'": 39, '\n': 10 };
    if (next !== undefined && Object.prototype.hasOwnProperty.call(escapes, next)) {
      out.push(escapes[next]);
      i += 1;
      continue;
    }
    if (next === 'x') {
      const hex = /^[0-9a-fA-F]{1,2}/.exec(text.slice(i + 2));
      if (hex) { out.push(parseInt(hex[0], 16) & 0xff); i += 1 + hex[0].length; continue; }
    }
    
  }
  return Buffer.from(out);
}

/** Numeric array literal contents as numbers, or null when it is not one. */
function numbers(list) {
  const parts = String(list).split(',').map(part => part.trim()).filter(Boolean);
  if (!parts.length || parts.some(part => !/^\d{1,3}$/.test(part))) return null;
  return parts.map(Number);
}

// A payload chunk is `bc={...}` with its own byte key table beside it, and the
// dispatcher reads `opcode = bxor(bc[i], key[(i - 1) % #key + 1])`. That is the
// whole decoding step, and it needs no execution: the key is in the file.
function chunks(source) {
  const found = [];
  const pattern = /bc=\{([\d,\s]*)\}/g;
  let match;
  while ((match = pattern.exec(source)) !== null) {
    const bytes = numbers(match[1]);
    if (!bytes || bytes.length < 4) continue;
    const tail = source.slice(match.index + match[0].length, match.index + match[0].length + 600);
    const block = /bk=\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/.exec(tail);
    let key = null;
    if (block) {
      const inner = /\{([\d,\s]*)\}/.exec(block[1]);
      key = numbers(inner ? inner[1] : block[1]);
    }
    const opcodes = key && key.length
      ? bytes.map((byte, index) => (byte ^ key[index % key.length]) & 0xff)
      : null;
    found.push({ bytes: bytes.length, key: key ? key.length : 0, opcodes });
  }
  return found;
}

/** Every quoted literal in the source, with its decoded bytes. */
function literals(source) {
  const found = [];
  const pattern = /"((?:[^"\\\n]|\\.)*)"/g;
  let match;
  while ((match = pattern.exec(source)) !== null) {
    const raw = match[1];
    // Only literals that carry escapes are candidate byte blobs; plain text
    // literals are still useful as strings, so keep both.
    const decoded = unescape(raw);
    found.push({ raw, decoded, escaped: raw.includes('\\') });
  }
  return found;
}

function printableRuns(buffer, min = MIN_STRING) {
  const runs = [];
  let start = -1;
  for (let i = 0; i <= buffer.length; i += 1) {
    const byte = i < buffer.length ? buffer[i] : 0;
    const printable = byte >= 0x20 && byte <= 0x7e;
    if (printable && start < 0) start = i;
    else if (!printable && start >= 0) {
      if (i - start >= min) runs.push(buffer.subarray(start, i).toString('latin1'));
      start = -1;
    }
  }
  return runs;
}

function unique(list, limit) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (seen.has(item) || out.length >= limit) continue;
    seen.add(item);
    out.push(item);
  }
  return out;
}

function luaString(text) {
  return `"${String(text).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n\t]/g, ch => ({ '\r': '\\r', '\n': '\\n', '\t': '\\t' }[ch]))}"`;
}

/**
 * A payload is often not the whole file: it sits inside a saved page, a log or a
 * JSON wrapper. Looking only at byte zero misses it, so when the file itself is
 * not a payload but carries a payload marker, the region that starts there is
 * tried as one. Bounded, and never a guess: the region still has to analyse.
 */
function embedded(source, analyzeRegion) {
  const text = String(source ?? '');
  const markers = ['-- Obscura VM [', 'Obscura VM [', 'VM: bad opcode'];
  for (const marker of markers) {
    let at = text.indexOf(marker);
    while (at >= 0) {
      // Step back to the start of the statement that carries the marker, but not
      // past the beginning of the file.
      const start = Math.max(0, text.lastIndexOf('\n', at) >= 0 ? text.lastIndexOf('\n', at) + 1 : 0);
      const region = text.slice(start, start + MAX_REGION);
      const analysis = analyzeRegion(region);
      if (analysis?.detected) return { ...analysis, embedded: true, offset: start };
      at = text.indexOf(marker, at + marker.length);
    }
  }
  return null;
}

function analyze(source) {
  const text = String(source ?? '');
  if (!text || text.length > MAX_SOURCE_BYTES) {
    return { detected: false, score: 0, confidence: 'low', signals: [], strings: [], numbers: [], blobs: [], chunks: 0,
      chunkBytes: 0, opcodes: null, opcodeDistinct: 0, keyed: 0, header: null };
  }
  // A bootstrap builds its own requests, so it outranks a loader that only calls
  // one; a one-line loader has no handshake in it at all.
  const bootstrapReport = bootstrap(text);
  if (bootstrapReport) return bootstrapReport;
  const loaderReport = loader(text);
  if (loaderReport) return loaderReport;

  const signals = [];
  let score = 0;
  for (const signal of SIGNALS) {
    if (!signal.test(text)) continue;
    signals.push(signal.key);
    score += signal.weight;
  }
  const detected = score >= 40;
  const headerMatch = /^--\s*Obscura VM\s*(\[[0-9a-f]{8,}\])/im.exec(text);

  if (!detected) {
    return { detected: false, score, confidence: 'low', signals, strings: [], numbers: [], blobs: [], chunks: 0,
      chunkBytes: 0, opcodes: null, opcodeDistinct: 0, keyed: 0, header: headerMatch ? headerMatch[1] : null };
  }

  const entries = literals(text);
  const blobs = [];
  const strings = [];
  for (const entry of entries) {
    if (entry.escaped) {
      const bytes = entry.decoded;
      // A byte blob is mostly non-text: the payload body, not a message.
      const nonText = bytes.reduce((count, byte) => count + (byte < 0x20 || byte > 0x7e ? 1 : 0), 0);
      if (bytes.length >= MIN_BLOB_BYTES && nonText / bytes.length >= 0.5) {
        blobs.push({ length: bytes.length, text: printableRuns(bytes) });
        strings.push(...printableRuns(bytes));
        continue;
      }
    }
    const visible = entry.decoded.toString('latin1').replace(/[\u0000-\u001f]/g, '');
    if (visible.length >= MIN_STRING) strings.push(visible);
  }

  const constants = unique((text.match(/\b\d{4,}\b/g) || []).filter(value => value.length <= 18), MAX_NUMBERS);
  const payload = chunks(text);
  const decoded = payload.filter(chunk => chunk.opcodes);

  return {
    detected: true,
    kind: 'payload',
    score,
    confidence: score >= 95 ? 'high' : 'medium',
    signals,
    header: headerMatch ? headerMatch[1] : null,
    blobs: blobs.map(blob => ({ length: blob.length, strings: blob.text })),
    strings: unique(strings, MAX_STRINGS),
    numbers: constants,
    chunks: payload.length,
    chunkBytes: payload.reduce((sum, chunk) => sum + chunk.bytes, 0),
    opcodes: decoded.length ? decoded[0].opcodes : null,
    opcodeDistinct: decoded.length ? new Set(decoded[0].opcodes).size : 0,
    keyed: decoded.length,
  };
}

/** The loader report: the entry, its id, and where the payload actually lives. */
function loaderReport(analysis) {
  const lines = [
    '-- Obscura loader report — the script is behind this URL, not in this file.',
    '-- Nothing here is executed or fetched; the URL is reported so it can be',
    '-- requested deliberately, and the id is what the host keys the script on.',
    '',
    'return {',
    '  format = "obscura-loader-report",',
    '  kind = "loader",',
    '  endpoint = ' + luaString(analysis.endpoint) + ',',
    '  scriptId = ' + (analysis.scriptId ? luaString(analysis.scriptId) : 'nil') + ',',
    '  url = ' + luaString(analysis.url) + ',',
    '  payloadRequiresClient = true,',
    '}',
  ];
  return `${lines.join('\n')}\n`;
}

/** The bootstrap report: what it asks for, and what it needs the client for. */
function bootstrapReport(analysis) {
  const orNull = value => (value ? luaString(value) : 'nil');
  const list = values => values.map(value => `    ${luaString(value)},`).join('\n');
  const lines = [
    '-- Obscura bootstrap report — NOT the protected script.',
    '-- This is the loader a game client runs: it asks the host for a nonce and then',
    '-- for the payload, and it labels every request with data only the client has.',
    `-- Evidence: ${analysis.signals.join(', ')} (score ${analysis.score}, ${analysis.confidence} confidence)`,
    ...(analysis.decoy ? ['-- This is the decoy variant a detected client is handed: the banner is part of',
      '-- the file, and the endpoint below is not evidence of the real project.'] : []),
    '-- The payload is fetched at run time, so it is not in this file and cannot be',
    '-- recovered from it; what can be read is everything below.',
    '',
    'return {',
    '  format = "obscura-bootstrap-report",',
    '  kind = "bootstrap",',
    '  endpoint = ' + orNull(analysis.base) + ',',
    '  project = ' + orNull(analysis.project) + ',',
    '  download = ' + orNull(analysis.download) + ',',
    '  challenge = ' + orNull(analysis.challenge) + ',',
    '  request = {',
    list(analysis.request),
    '  },',
    '  clientChecks = {',
    list(analysis.clientChecks),
    '  },',
    '  protections = {',
    list(analysis.protections),
    '  },',
    '  handshake = ' + luaString(`${analysis.base || ''}/k/<project>?rx=1&op=hsnonce&c=<second key>&r=<challenge>&uid=<user>&pid=<place>`) + ',',
    '  downloadRequest = ' + luaString(`${analysis.download || ''}?n=<nonce>&uid=<user>&pid=<place>&plr=<name>&exec=<executor>&hwid=<hardware>#drt=<token>`) + ',',
    '  payloadRequiresClient = true,',
    '  nextStep = {',
    '    download = ' + (analysis.download ? luaString(analysis.download) : 'nil') + ',',
    '    -- What the entry answers, and to whom: a game client, or a capture of one.',
    '    reason = "the payload endpoint answers the game client that plays the script",',
    '    howToProceed = "read the bytes your own client received (.get <url> with a .har capture), or analyse a file you already have (.obs / .deobf)",',
    '  },',
    '}',
  ];
  return `${lines.join('\n')}\n`;
}

/** The report is Lua that returns a table: readable, and machine-checkable. */
function report(analysis) {
  if (analysis?.kind === 'loader') return loaderReport(analysis);
  if (analysis?.kind === 'bootstrap') return bootstrapReport(analysis);
  const lines = [];
  lines.push('-- Obscura VM static analysis — NOT a decompiled program.');
  lines.push('-- The protected body is byte literals interpreted by a generated dispatcher;');
  lines.push('-- this report reads that shape and the strings and constants it carries.');
  if (analysis.header) lines.push(`-- Format marker: Obscura VM ${analysis.header}`);
  lines.push(`-- Evidence: ${analysis.signals.join(', ') || 'none'} (score ${analysis.score}, ${analysis.confidence} confidence)`);
  lines.push(`-- Byte blobs: ${analysis.blobs.length} (${analysis.blobs.reduce((sum, blob) => sum + blob.length, 0)} bytes), ` +
    `strings: ${analysis.strings.length}, numeric literals: ${analysis.numbers.length}`);
  if (analysis.embedded) lines.push(`-- Recovered from inside a larger file at offset ${analysis.offset}: the rest is not part of the payload.`);
  lines.push(`-- Payload chunks: ${analysis.chunks} (${analysis.chunkBytes} bytes); decoded with their own key: ${analysis.keyed}` +
    (analysis.opcodes ? `, ${analysis.opcodeDistinct} distinct opcodes` : ''));
  lines.push('-- The opcodes are the dispatcher\'s inputs, not source: this does not lift the VM.');
  lines.push('');
  lines.push('return {');
  lines.push('  format = "obscura-vm-report",');
  lines.push('  decompiled = false,');
  lines.push(`  header = ${analysis.header ? luaString(analysis.header) : 'nil'},`);
  lines.push(`  confidence = ${luaString(analysis.confidence)},`);
  lines.push(`  embeddedAt = ${Number.isSafeInteger(analysis.offset) ? analysis.offset : 'nil'},`);
  lines.push('  signals = {');
  for (const signal of analysis.signals) lines.push(`    ${luaString(signal)},`);
  lines.push('  },');
  lines.push('  blobs = {');
  for (const blob of analysis.blobs) lines.push(`    { length = ${blob.length} },`);
  lines.push('  },');
  lines.push('  strings = {');
  for (const string of analysis.strings) lines.push(`    ${luaString(string)},`);
  lines.push('  },');
  lines.push('  chunks = {');
  lines.push(`    count = ${analysis.chunks},`);
  lines.push(`    bytes = ${analysis.chunkBytes},`);
  lines.push(`    decoded = ${analysis.keyed},`);
  lines.push(`    distinctOpcodes = ${analysis.opcodeDistinct},`);
  lines.push('  },');
  if (analysis.opcodes) {
    lines.push('  opcodes = {');
    lines.push(`    ${analysis.opcodes.slice(0, 512).join(', ')},`);
    lines.push('  },');
  }
  lines.push('  numbers = {');
  for (const number of analysis.numbers) lines.push(`    ${number},`);
  lines.push('  },');
  lines.push('}');
  return `${lines.join('\n')}\n`;
}

async function analyzeToFile(inputPath, outputPath, options = {}) {
  const stat = await fs.promises.stat(inputPath);
  const maxBytes = options.maxInputBytes || MAX_SOURCE_BYTES;
  if (!stat.isFile() || stat.size === 0 || stat.size > maxBytes) {
    throw Object.assign(new Error('The input is empty or exceeds the size limit.'), { code: 'OBSCURA_INPUT' });
  }
  const source = await fs.promises.readFile(inputPath, 'utf8');
  let analysis = analyze(source);
  // A payload inside a saved page or a log is still a payload.
  if (!analysis.detected) analysis = embedded(source, analyze) || analysis;
  if (!analysis.detected) {
    // Refusing is the honest answer: a partial report of an unrelated script
    // would look like an Obscura result without being one.
    throw Object.assign(new Error('This is neither an Obscura VM payload nor an Obscura bootstrap.'), { code: 'OBSCURA_NOT_DETECTED', analysis });
  }
  const body = report(analysis);
  await fs.promises.writeFile(outputPath, body, { encoding: 'utf8', mode: 0o600 });
  return {
    provider: 'local', size: Buffer.byteLength(body), syntax: 'lua',
    obscura: analysis.kind === 'bootstrap'
      ? { kind: 'bootstrap', endpoint: analysis.base, project: analysis.project, download: analysis.download || null,
        challenge: analysis.challenge || null, decoy: Boolean(analysis.decoy), confidence: analysis.confidence }
      : analysis.kind === 'loader'
        ? { kind: 'loader', endpoint: analysis.endpoint, scriptId: analysis.scriptId, confidence: analysis.confidence }
        : { kind: 'payload', header: analysis.header, confidence: analysis.confidence, strings: analysis.strings.length, blobs: analysis.blobs.length },
  };
}

module.exports = { analyze, embedded, report, loader, loaderReport, bootstrap, bootstrapReport, analyzeToFile, unescape, printableRuns, literals, challenge, SIGNALS, BOOTSTRAP_SIGNALS, MAX_SOURCE_BYTES };
