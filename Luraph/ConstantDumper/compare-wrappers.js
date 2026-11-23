'use strict';
// Compare Lua wrapper syntax, not payloads or execution. Differences are
// diagnostics, not proof that a variant uses the same decoder or semantics.
const fs = require('node:fs');
let parser;
try { parser = require('luaparse'); }
catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
  parser = require('../../DiscordBot/node_modules/luaparse');
}
const MAX_SOURCE = 2 * 1024 * 1024;
const MAX_NODES = 400000;
const MAX_DIFFS = 32;
const invalid = message => Object.assign(new Error(message), {code: 'UNSUPPORTED'});

function normalized(input) {
  if (!Buffer.isBuffer(input) || !input.length || input.length > MAX_SOURCE) throw invalid('Invalid or oversized input');
  let ast;
  try { ast = parser.parse(input.toString('latin1'), {luaVersion:'5.2', encodingMode:'pseudo-latin1', comments:false}); }
  catch { throw invalid('Input is not supported Lua 5.2 syntax'); }
  const last = ast.body.at(-1);
  const expression = last?.type === 'CallStatement' && last.expression;
  const payload = expression?.type === 'CallExpression' && expression.arguments.length === 1 && expression.arguments[0];
  if (expression?.base?.type !== 'Identifier' || payload?.type !== 'StringLiteral')
    throw invalid('Expected a final identifier call with one string literal payload');
  payload.value = null;
  return ast;
}
function compare(left, right) {
  const a = normalized(left), b = normalized(right);
  const pending = [['$', a, b]];
  const differences = [];
  let seen = 0;
  while (pending.length && differences.length < MAX_DIFFS) {
    if (++seen > MAX_NODES) throw invalid('Wrapper comparison exceeded work limit');
    const [path, x, y] = pending.pop();
    if (x === y) continue;
    const xtype = x === null ? 'null' : Array.isArray(x) ? 'array' : typeof x;
    const ytype = y === null ? 'null' : Array.isArray(y) ? 'array' : typeof y;
    if (xtype !== ytype || (xtype !== 'array' && xtype !== 'object')) {
      differences.push({path, kind: xtype === ytype ? 'value' : 'type', leftType:xtype, rightType:ytype});
      continue;
    }
    // `raw` stores source spelling and payload text: never compare or expose it.
    const keys = [...new Set([...Object.keys(x), ...Object.keys(y)])]
      .filter(key => !['raw', 'range', 'loc', 'comments'].includes(key)).sort();
    for (let i = keys.length - 1; i >= 0; i--) {
      const key = keys[i];
      pending.push([xtype === 'array' ? `${path}[${key}]` : `${path}.${key}`, x[key], y[key]]);
    }
  }
  return {schema:'luraph-wrapper-diff-1', equal:differences.length === 0,
    truncated:pending.length > 0, differences,
    notice:'Syntax comparison only; payload and raw spelling excluded. No version support, authenticity, or runtime equivalence is established.'};
}
function readBounded(filename) {
  const fd = fs.openSync(filename, 'r');
  try {
    if (!fs.fstatSync(fd).isFile()) throw invalid('Input must be a regular file');
    const buffer = Buffer.alloc(MAX_SOURCE + 1); let size = 0, n;
    while (size < buffer.length && (n = fs.readSync(fd, buffer, size, buffer.length - size, null)) > 0) size += n;
    if (size > MAX_SOURCE) throw invalid('Invalid or oversized input');
    return buffer.subarray(0, size);
  } finally { fs.closeSync(fd); }
}
if (require.main === module) {
  try {
    if (process.argv.length !== 4) throw invalid('Usage: node compare-wrappers.js <reference.lua> <variant.lua>');
    process.stdout.write(JSON.stringify(compare(readBounded(process.argv[2]), readBounded(process.argv[3])), null, 2) + '\n');
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = {compare, MAX_SOURCE, MAX_NODES, MAX_DIFFS};
