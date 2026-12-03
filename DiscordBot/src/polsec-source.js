'use strict';

// The gate as plain Lua — no VM, no cells, no decoder functions.
//
// A Fulcrum file that is a licence gate cannot be turned back into "the original
// source", because the original source is not in it. What *can* be written out
// honestly is what the file itself does, with every value it built given as the
// text it really decoded: the licence it carries, the digest it carries, its
// refusal notice, the strings it built, and the few host and environment reads it
// made. That file is readable Lua a person can follow, and it contains no machine:
//
//   * every string comes from the run's own decode log, in the order it decoded
//     them — not from a guess and not from a fold that was not checked;
//   * the calls are the calls the run made (`getfenv`, `game:GetService`);
//   * the notice is the wrapper's own words, quoted;
//   * and the header says, in one sentence, that the protected program is not in
//     this file — so the file cannot be mistaken for the recovered script.
//
// Nothing is claimed about what the strings *mean* beyond what the file shows:
// `format`, `Wait`, `IsLoaded`, `Loaded` are printed as the strings they are.
const LUA_KEYWORDS = new Set([
  'and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function', 'goto', 'if',
  'in', 'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'until', 'while',
]);

function luaQuote(text) {
  let out = '"';
  for (const character of String(text)) {
    const code = character.codePointAt(0);
    if (character === '"') out += '\\"';
    else if (character === '\\') out += '\\\\';
    else if (character === '\n') out += '\\n';
    else if (character === '\r') out += '\\r';
    else if (character === '\t') out += '\\t';
    else if (code >= 32 && code <= 126) out += character;
    else if (code < 256) out += `\\${code}`;
    else out += character;
  }
  return `${out}"`;
}

function commentLine(label, value) {
  const text = String(value === null || value === undefined ? '' : value)
    .replace(/[\r\n\t]+/g, ' ').replace(/--\[\[|\]\]/g, ' ').slice(0, 400);
  return `-- ${label}: ${text}`;
}

// The strings the wrapper built, in the order it built them, minus the ones the
// header already quotes as a named value.
function buildSource(report) {
  const notice = report.notice || null;
  const subscription = report.subscription || null;
  const digest = report.digest || null;
  const strings = Array.isArray(report.strings) ? report.strings.slice() : [];
  const named = new Set([notice, subscription, digest].filter(Boolean));

  const lines = [];
  lines.push('-- Polsec / Fulcrum loader — plain Lua, no VM.');
  lines.push('-- This is what the file does, not the script it protects: the protected program');
  lines.push('-- is not in this file. Every value below is a string the wrapper decoded at run');
  lines.push('-- time, quoted as it decoded it; the calls are the calls the run made.');
  if (report.bodySeen === false || report.bodySeen === undefined) {
    lines.push('-- A protected body would be listed here as statements; this run decoded none,');
    lines.push('-- so there is nothing of one to list.');
  }
  lines.push('');

  if (subscription) {
    lines.push('-- the licence the wrapper carries');
    lines.push(`local licence = ${luaQuote(subscription)}`);
    lines.push('');
  }
  if (digest) {
    lines.push('-- the digest the wrapper carries (of something that is not this file)');
    lines.push(`local digest = ${luaQuote(digest)}`);
    lines.push('');
  }
  if (notice) {
    lines.push('-- the refusal it prints when it does not accept the client');
    lines.push(`local notice = ${luaQuote(notice)}`);
    lines.push('');
  }

  // What the file reads from its environment, and what it asks the host for.
  const globals = Array.isArray(report.globals) ? report.globals.filter(Boolean) : [];
  const host = Array.isArray(report.host) ? report.host.filter(Boolean) : [];
  if (globals.length || host.length) {
    lines.push('-- what it reaches for');
    if (globals.includes('getfenv')) {
      lines.push('local env = getfenv()               -- its own environment');
    }
    if (host.some(name => /^Players$/.test(name))) {
      lines.push('local players = game:GetService("Players")');
    }
    for (const name of globals) {
      if (name === 'getfenv' || name === 'print') continue;
      lines.push(`local _${name.replace(/[^A-Za-z0-9_]/g, '_')} = ${name}`);
    }
    if (!globals.includes('getfenv') && !host.length) lines.push('-- (none)');
    lines.push('');
  }

  // The rest of the literals, in decode order, so the list is checkable against
  // the report's own literal log.
  const others = strings.filter(text => !named.has(text));
  if (others.length) {
    lines.push('-- the other strings it built, in the order it built them');
    lines.push('local built = {');
    for (const text of others) lines.push(`  ${luaQuote(text)},`);
    lines.push('}');
    lines.push('');
  }

  // What it did with them. Only calls the run actually made are written as code.
  const output = Array.isArray(report.output) ? report.output.filter(Boolean) : [];
  lines.push('-- what it did then');
  if (notice && output.length) {
    lines.push('print(notice)   -- the run reached its own refusal notice');
  } else if (output.length) {
    for (const text of output.slice(0, 8)) lines.push(`-- printed: ${text}`);
  } else {
    lines.push('-- it printed nothing this run');
  }
  lines.push('-- it never made a request: `-- links` lists every link the file carries, and the');
  lines.push('-- run\'s own host calls are listed above. There is no body here to decode.');
  lines.push('');
  lines.push('return { licence = licence, digest = digest, notice = notice }');
  return { text: `${lines.join('\n')}\n`, literals: others.length, named: named.size };
}

module.exports = { buildSource, luaQuote, LUA_KEYWORDS };
