'use strict';

// Where a wrapper would talk to, found without running it.
//
// A Fulcrum/Polsec loader reaches the network through strings it builds at run
// time, so grepping the file for `https://` finds only the banner. This pass
// looks at the same file the other way round: it decodes every numeric array and
// every `string.char(...)` list that can only be text — that is exactly what the
// wrapper itself does at run time — and then reads URLs, hosts, IP:port pairs,
// endpoint paths and the executor functions that would be used to call them out
// of the result. When a payload carries several links, all of them come back,
// each with the place in the file it came from, so one can be checked against
// another instead of trusting the first hit.
//
// Nothing here guesses: a candidate is reported only if the bytes are in the
// file, either as text or as a number the file itself would turn into that text.
// A file with no link reports none.
const MAX_ARRAYS = 20000;
const MAX_ARRAY_ITEMS = 8192;
const MAX_DECODED_TEXT = 4096;
const MAX_LINKS = 200;

// TLDs seen in payload host strings. A bare word with a dot is not enough: the
// list is what keeps `table.concat` and `string.char` out of the hosts.
const TLDS = [
  'net', 'com', 'org', 'io', 'dev', 'app', 'xyz', 'gg', 'ru', 'me', 'site', 'shop', 'store',
  'top', 'online', 'club', 'fun', 'lol', 'cc', 'tv', 'pro', 'vip', 'cloud', 'link', 'space',
  'live', 'host', 'tech', 'info', 'biz', 'ws', 'su', 'to', 'sh', 'ly', 'ai', 'so', 'pk',
];

const URL_RE = /\b(?:https?|wss?|ftp):\/\/[^\s'"`)\]}>\\]+/gi;
const HOST_RE = new RegExp(
  String.raw`\b(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:${TLDS.join('|')})\b(?:\/[^\s'"` + '`' + String.raw`)\]}>\\]*)?`,
  'gi',
);
const IP_RE = /\b\d{1,3}(?:\.\d{1,3}){3}(?::\d{2,5})?\b/g;
const ENDPOINT_RE = /['"](\/[A-Za-z0-9._~!$&'()*+,;=:@%/-]{2,120})['"]/g;
const CHAR_RE = /string\.char\s*\((\s*\d{1,3}\s*(?:,\s*\d{1,3}\s*){5,})\)/g;
const ARRAY_RE = /\{(\s*\d{1,3}\s*(?:,\s*\d{1,3}\s*){7,})\}/g;

// The executor and Roblox surfaces a fetch would have to go through. Their
// presence is the difference between "this file can build a URL" and "this file
// has a way to call one".
const CALL_SITES = [
  ['HttpGet', /\bHttpGet\b/],
  ['HttpGetAsync', /\bHttpGetAsync\b/],
  ['HttpPost', /\bHttpPost\b/],
  ['request', /\brequest\s*\(/],
  ['http_request', /\bhttp_request\s*\(/],
  ['syn.request', /\bsyn\.request\b/],
  ['HttpService', /HttpService/],
  ['GetAsync', /\bGetAsync\b/],
  ['PostAsync', /\bPostAsync\b/],
  ['RequestAsync', /\bRequestAsync\b/],
  ['Players:GetUserIdFromNameAsync', /GetUserIdFromNameAsync/],
  ['MessagingService', /MessagingService/],
  ['loadstring', /\bloadstring\s*\(/],
  ['require', /\brequire\s*\(/],
];

function lineOf(text, offset) {
  let line = 1;
  for (let index = 0; index < offset && index < text.length; index += 1) if (text.charCodeAt(index) === 10) line += 1;
  return line;
}

function clean(value) {
  return String(value).replace(/[.,;:]+$/, '');
}

// A number list is text only if every entry is a byte: a list that holds
// opcodes and constants mixed together is not a string, and decoding it would
// produce a line of noise that looks like a finding.
function bytesOf(items) {
  const bytes = [];
  for (const item of items) {
    const value = Number(item);
    if (!Number.isInteger(value) || value < 0 || value > 255) return null;
    bytes.push(value);
    if (bytes.length >= MAX_DECODED_TEXT) break;
  }
  if (bytes.length < 6) return null;
  const buffer = Buffer.from(bytes);
  const text = buffer.toString('utf8');
  // Printable text plus newlines and tabs; anything else means these numbers are
  // not a string.
  const printable = text.replace(/[^\x20-\x7e\r\n\t]/g, '');
  if (printable.length < text.length * 0.9) return null;
  return text;
}

function push(links, seen, entry) {
  const key = `${entry.kind}:${entry.value.toLowerCase()}`;
  if (seen.has(key) || links.length >= MAX_LINKS) return;
  seen.add(key);
  links.push(entry);
}

// `origin` is `literal` for text that is in the file as text, and the name of the
// construction plus its line for text that only exists after decoding — in that
// second case the line inside the decoded text means nothing, so it is dropped.
function scanText(text, origin, links, seen) {
  const where = origin === 'literal' ? index => lineOf(text, index) : () => null;
  for (const found of text.matchAll(URL_RE)) {
    push(links, seen, { kind: 'url', value: clean(found[0]), origin, line: where(found.index) });
  }
  for (const found of text.matchAll(HOST_RE)) {
    const value = clean(found[0]);
    // A host inside a URL is already reported as that URL.
    if (/:\/\//.test(value)) continue;
    push(links, seen, { kind: 'host', value, origin, line: where(found.index) });
  }
  for (const found of text.matchAll(IP_RE)) {
    push(links, seen, { kind: 'ip', value: found[0], origin, line: where(found.index) });
  }
}

function findLinks(source) {
  const text = String(source == null ? '' : source);
  const links = [];
  const seen = new Set();
  let arraysDecoded = 0;

  // 1. Text that is already text.
  scanText(text, 'literal', links, seen);

  // 2. `string.char(104, 116, …)` — the wrapper's own way of writing a string.
  for (const found of text.matchAll(CHAR_RE)) {
    const items = found[1].split(',').map(part => part.trim());
    const decoded = bytesOf(items);
    if (!decoded) continue;
    arraysDecoded += 1;
    scanText(decoded, `string.char at line ${lineOf(text, found.index)}`, links, seen);
  }

  // 3. Byte arrays in a table constructor, which is what the decoders consume.
  let counted = 0;
  for (const found of text.matchAll(ARRAY_RE)) {
    counted += 1;
    if (counted > MAX_ARRAYS) break;
    const items = found[1].split(',').map(part => part.trim());
    if (items.length > MAX_ARRAY_ITEMS) continue;
    const decoded = bytesOf(items);
    if (!decoded) continue;
    arraysDecoded += 1;
    scanText(decoded, `byte array at line ${lineOf(text, found.index)}`, links, seen);
  }

  // 4. Endpoint paths, which are what a link is followed by.
  let endpoints = 0;
  for (const found of text.matchAll(ENDPOINT_RE)) {
    const value = found[1];
    // `/abc` is a path; `/` and `/1` are separators and numbers.
    if (value.length < 3 || !/[a-z]/i.test(value)) continue;
    push(links, seen, { kind: 'endpoint', value, origin: 'literal', line: lineOf(text, found.index) });
    endpoints += 1;
    if (endpoints >= 40) break;
  }

  // 5. The calls that would carry a link out of the file.
  const calls = [];
  for (const [name, pattern] of CALL_SITES) {
    const found = pattern.exec(text);
    if (found) calls.push({ name, line: lineOf(text, found.index) });
  }

  // A host that a reported URL already contains is not a second finding.
  const urls = links.filter(entry => entry.kind === 'url').map(entry => entry.value.toLowerCase());
  const unique = links.filter(entry => entry.kind !== 'host'
    || !urls.some(url => url.includes(entry.value.toLowerCase())));

  return {
    links: unique,
    calls,
    arraysDecoded,
    counts: {
      url: unique.filter(entry => entry.kind === 'url').length,
      host: unique.filter(entry => entry.kind === 'host').length,
      ip: unique.filter(entry => entry.kind === 'ip').length,
      endpoint: unique.filter(entry => entry.kind === 'endpoint').length,
    },
  };
}

// One line per finding, so a report can carry them without becoming a link dump.
function renderLinks(result, options = {}) {
  const limit = Number(options.limit) || 40;
  const lines = [];
  if (!result.links.length) return ['-- links: none'];
  const counts = Object.entries(result.counts).filter(([, value]) => value > 0)
    .map(([kind, value]) => `${value} ${kind}`).join(', ');
  lines.push(`-- links: ${result.links.length} found (${counts}); ${result.arraysDecoded} numeric array(s) decoded as text`);
  for (const entry of result.links.slice(0, limit)) {
    const where = entry.line ? `${entry.origin}, line ${entry.line}` : entry.origin;
    lines.push(`-- link: ${entry.kind} ${entry.value}  (${where})`);
  }
  if (result.links.length > limit) lines.push(`-- link: ${result.links.length - limit} more not listed`);
  if (result.calls.length) {
    lines.push(`-- link calls: ${result.calls.map(entry => `${entry.name} at line ${entry.line}`).join(', ')}`);
  }
  return lines;
}

module.exports = { findLinks, renderLinks, bytesOf, TLDS };
