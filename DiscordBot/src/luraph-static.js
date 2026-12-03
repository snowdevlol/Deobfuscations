'use strict';
// Static anatomy for a Luraph wrapper. Nothing here executes the input: the
// payloads stay encoded, no archive engine runs, and no source is invented.
// The report is structural evidence, not a recovered program.
const crypto = require('node:crypto');
const Parser = require('tree-sitter');
const Luau = require('tree-sitter-luau');
const MAX_SOURCE = 4 * 1024 * 1024;
const MAX_PAYLOADS = 64;
const WATCHED_CALLS = ['loadstring', 'getfenv', 'setfenv', 'pcall', 'newproxy', 'getgenv', 'require'];

// Any version is reported; whether this pass *reads* that version is a separate
// line. A v15 file used to come back as "unrecognised banner", which reads as a
// parse failure when it is really a version the reader does not handle.
const BANNER = /^\s*--\s*This file was protected using Luraph Obfuscator v(\d+(?:\.\d+)+)/im;
const SUPPORTED_VERSION = /^14\.(?:3|7)(?:\.\d+)?$/;

function sha256(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

// Long-bracket blocks whose body starts with LPH. An unterminated opener ends
// the scan: a truncated wrapper must not be described as if it were complete.
function scanPayloads(source) {
  const blocks = [];
  let at = 0;
  while ((at = source.indexOf('[', at)) !== -1) {
    const opener = /\[(={0,8})\[(?:\r\n|\r|\n)?(LPH)/y;
    opener.lastIndex = at;
    const match = opener.exec(source);
    if (!match) { at++; continue; }
    const start = at;
    const bodyStart = opener.lastIndex;
    const close = ']' + match[1] + ']';
    const end = source.indexOf(close, bodyStart);
    if (end < 0) return {blocks, truncated: true};
    const body = source.slice(bodyStart - 3, end);
    blocks.push({
      marker: match[2],
      bytes: Buffer.byteLength(body, 'utf8'),
      lines: body.split(/\r\n|\r|\n/).length,
      alphabet: new Set(body.replace(/\s+/g, '')).size,
      body,
    });
    at = end + close.length;
    if (blocks.length > MAX_PAYLOADS) break;
  }
  return {blocks, truncated: false};
}

function emptyWrapper() {
  return {functions: 0, loops: 0, stringLiterals: 0, literalBytes: 0, calls: {}};
}

function readWrapper(source) {
  const parser = new Parser();
  parser.setLanguage(Luau);
  const tree = parser.parse(source);
  if (tree.rootNode.hasError) return {parsed: false, wrapper: emptyWrapper()};
  const wrapper = emptyWrapper();
  const counts = Object.fromEntries(WATCHED_CALLS.map(name => [name, 0]));
  let nodes = 0;
  const stack = [tree.rootNode];
  while (stack.length && nodes < 400000) {
    const node = stack.pop();
    nodes++;
    if (node.type === 'function_definition' || node.type === 'function_declaration') wrapper.functions++;
    if ((node.type === 'while_statement' && node.childForFieldName('condition')?.type === 'true') ||
        (node.type === 'repeat_statement' && node.childForFieldName('condition')?.type === 'false')) wrapper.loops++;
    if (node.type === 'string') {
      wrapper.stringLiterals++;
      wrapper.literalBytes += Buffer.byteLength(node.text, 'utf8');
    }
    if (node.type === 'identifier' && Object.hasOwn(counts, node.text)) counts[node.text]++;
    for (const child of node.namedChildren) stack.push(child);
  }
  for (const name of WATCHED_CALLS) if (counts[name]) wrapper.calls[name] = counts[name];
  return {parsed: true, wrapper};
}

function readDispatcher(source) {
  let locateDispatcher, specializeDispatcher, inferPrototypeLayout;
  try {
    ({locateDispatcher, specializeDispatcher, inferPrototypeLayout} = require('./luraph-dispatch-static'));
  } catch {
    return {dispatcher: {found: false, reason: 'static analysis module unavailable'}, layout: null, specialization: null};
  }
  let located;
  try { located = locateDispatcher(source); }
  catch (error) { return {dispatcher: {found: false, reason: error.message}, layout: null, specialization: null}; }
  const dispatcher = {found: true, opcode: located.name, opcodeArray: located.opcodeArray, pc: located.pc};
  let layout = null;
  try {
    const found = inferPrototypeLayout(source);
    layout = {
      prototype: found.prototype,
      opcodeField: found.opcodeField,
      mappings: found.mappings.map(item => ({array: item.array, field: item.field})),
    };
  } catch { /* A layout is optional evidence; its absence is reported as null. */ }
  let specialization = null;
  if (Buffer.byteLength(source) <= 512 * 1024) {
    try { specialization = {branches: 256, simplified: specializeDispatcher(source).simplified}; }
    catch { /* The dispatcher is real but too large or unstable to specialize here. */ }
  }
  return {dispatcher, layout, specialization};
}

function analyseLuraph(source, options = {}) {
  if (typeof source !== 'string' || !source.trim()) throw new Error('empty Luraph input');
  if (Buffer.byteLength(source) > MAX_SOURCE) throw new Error('Luraph input too large');
  const banner = BANNER.exec(source.slice(0, 8192));
  const version = banner ? banner[1] : null;
  const supported = version ? SUPPORTED_VERSION.test(version) : false;
  const scan = scanPayloads(source);
  const bodies = scan.blocks.map(block => block.body);
  const sizes = scan.blocks.map(block => block.bytes);
  const payloads = {
    blocks: scan.blocks.length,
    truncated: scan.truncated,
    bytes: sizes.reduce((total, size) => total + size, 0),
    lines: scan.blocks.reduce((total, block) => total + block.lines, 0),
    alphabet: scan.blocks.length ? Math.max(...scan.blocks.map(block => block.alphabet)) : 0,
    shortest: sizes.length ? Math.min(...sizes) : 0,
    longest: sizes.length ? Math.max(...sizes) : 0,
    unique: new Set(bodies).size,
  };
  const {parsed, wrapper} = readWrapper(source);
  const {dispatcher, layout, specialization} = readDispatcher(source);
  return {
    schema: 'luraph-static/1',
    sha256: sha256(Buffer.from(source, 'utf8')),
    bytes: Buffer.byteLength(source, 'utf8'),
    lines: source.split(/\r\n|\r|\n/).length,
    version,
    supported,
    banner: banner ? banner[0].trim() : null,
    payloads,
    wrapper,
    wrapperParsed: parsed,
    dispatcher,
    layout,
    specialization,
    ...(options.sampleName ? {sampleName: options.sampleName} : {}),
  };
}

function renderStaticReport(analysis) {
  if (!analysis || analysis.schema !== 'luraph-static/1') throw new Error('invalid static analysis');
  const lines = [];
  const list = (items, format) => items.map(format).join(', ');
  lines.push('-- Luraph static anatomy. No input bytes were executed and no source was recovered.');
  lines.push('-- Same sha256 means the uploaded wrapper was read, not run.');
  lines.push('');
  lines.push('file       : ' + (analysis.sampleName || '(attachment)'));
  lines.push('bytes      : ' + analysis.bytes);
  lines.push('lines      : ' + analysis.lines);
  lines.push('sha256     : ' + analysis.sha256);
  lines.push('version    : ' + (analysis.version || 'unrecognised banner'));
  lines.push('supported  : ' + (analysis.supported
    ? 'yes (14.3 / 14.7)'
    : 'no — this pass reads 14.3 and 14.7; the anatomy below is still the file itself'));
  if (analysis.banner) lines.push('banner     : ' + analysis.banner);
  lines.push('');
  const payloads = analysis.payloads;
  lines.push('payloads   : ' + (payloads.blocks ? payloads.blocks + ' LPH block(s)' : 'none found'));
  if (payloads.blocks) {
    lines.push('  encoded  : ' + payloads.bytes + ' bytes over ' + payloads.lines + ' line(s)');
    lines.push('  sizes    : ' + payloads.shortest + '..' + payloads.longest + ' bytes, ' + payloads.unique + ' unique');
    lines.push('  alphabet : ' + payloads.alphabet + ' distinct non-space characters');
  }
  if (payloads.truncated) lines.push('  note     : an opener is unterminated; the wrapper is truncated');
  lines.push('');
  const wrapper = analysis.wrapper;
  lines.push('wrapper    : ' + (analysis.wrapperParsed ? 'parsed as Luau' : 'not valid Luau; counts are zero'));
  lines.push('  functions: ' + wrapper.functions);
  lines.push('  loops    : ' + wrapper.loops + ' (while true / repeat until false)');
  lines.push('  literals : ' + wrapper.stringLiterals + ' string(s), ' + wrapper.literalBytes + ' bytes');
  const calls = Object.entries(wrapper.calls).sort((a, b) => a[0].localeCompare(b[0]));
  lines.push('  watched  : ' + (calls.length ? list(calls, ([name, count]) => name + ' x' + count) : 'none of ' + WATCHED_CALLS.join(', ')));
  lines.push('');
  const dispatcher = analysis.dispatcher;
  lines.push('dispatcher : ' + (dispatcher.found ? 'located' : 'not located (' + dispatcher.reason + ')'));
  if (dispatcher.found) {
    lines.push('  opcode   : ' + dispatcher.opcode + ' from ' + dispatcher.opcodeArray + '[' + dispatcher.pc + ']');
    lines.push('  proof    : the same branch is taken at ' + dispatcher.opcode + ' < 128 and ' + dispatcher.opcode + ' = ' + 240 + ', so it is the opcode tree, not a reader tag');
  }
  if (analysis.layout) {
    lines.push('layout     : prototype ' + analysis.layout.prototype + ', opcode cell ' + analysis.layout.opcodeField);
    lines.push('  cells    : ' + list(analysis.layout.mappings, item => item.array + '=proto[' + item.field + ']'));
  } else if (dispatcher.found) {
    lines.push('layout     : not inferred (needs one unambiguous proto unpack in the enclosing function)');
  }
  if (analysis.specialization) {
    lines.push('specialise : ' + analysis.specialization.simplified + '/' + analysis.specialization.branches + ' opcode branches resolved statically');
  }
  lines.push('');
  lines.push('limit      : this is a reading of the wrapper. The encoded payload is not');
  lines.push('             decoded, no opcode semantics are assigned, and no application');
  lines.push('             source is produced. Do not execute the input or this report.');
  return lines.join('\n') + '\n';
}

module.exports = {analyseLuraph, renderStaticReport, scanPayloads};
