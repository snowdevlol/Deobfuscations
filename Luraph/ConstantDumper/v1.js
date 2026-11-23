'use strict';

// A deliberately narrow, static decoder for one observed v1 VM wrapper.
// Nothing in the input is evaluated. This is not a Lua source decompiler.
const crypto = require('node:crypto');
// Installed beside the bot in the repository; Docker resolves /app/node_modules.
let luaparse;
try { luaparse = require('luaparse'); }
catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
  luaparse = require('../../DiscordBot/node_modules/luaparse');
}

const WRAPPER_SHA256 = '0cea4edc4949271f79613e73531dcd7651686dbb3d59d331833af4b809b2e299';
const MAX_SOURCE = 2 * 1024 * 1024;
const MAX_PAYLOAD = 512 * 1024;
const MAX_ITEMS = 100000;
const MAX_DEPTH = 64;

function invalid(message) {
  return Object.assign(new Error(message), {code:'LURAPH_UNSUPPORTED'});
}

function extractPayload(source) {
  if (!Buffer.isBuffer(source) || source.length > MAX_SOURCE) throw invalid('Invalid or oversized input');
  const text = source.toString('latin1');
  let ast;
  try { ast = luaparse.parse(text, {luaVersion:'5.2', encodingMode:'pseudo-latin1', ranges:true}); }
  catch { throw invalid('Input does not match the supported wrapper'); }
  const call = ast.body.at(-1);
  const expr = call?.type === 'CallStatement' && call.expression;
  const literal = expr?.type === 'CallExpression' && expr.arguments.length === 1 && expr.arguments[0];
  if (!literal || literal.type !== 'StringLiteral' || expr.base.type !== 'Identifier' ||
      ast.body.length !== 3 || ast.body[1]?.variables?.[0]?.name !== expr.base.name) throw invalid('Input does not match the supported wrapper');
  const [start,end] = literal.range;
  const fingerprint = crypto.createHash('sha256').update(text.slice(0,start),'latin1')
    .update('<<PAYLOAD>>').update(text.slice(end).replace(/[\t\r\n ]*$/, '') + '\n','latin1').digest('hex');
  if (fingerprint !== WRAPPER_SHA256) {
    // The legacy dispatcher also has a pinned canonical AST for this same
    // observed v1 wrapper. Reuse it only as a v1-specific fallback: comments
    // and formatting can differ, but executable AST changes still fail.
    // Lazy loading avoids an initialization cycle with legacy.js.
    const normalized = require('./legacy').extract(source);
    if (normalized.version !== 'v1') throw invalid('Unsupported wrapper variant');
    return normalized.payload;
  }
  const payload = Buffer.from(literal.value, 'latin1');
  if (payload.length > MAX_PAYLOAD) throw invalid('Oversized payload');
  return payload;
}

function decodePayload(payload) {
  if (!Buffer.isBuffer(payload) || payload.length > MAX_PAYLOAD) throw invalid('Invalid or oversized payload');
  let pos = 0, items = 0;
  function take(n) {
    if (!Number.isSafeInteger(n) || n < 0 || n > payload.length - pos) throw invalid('Truncated payload');
    const b = payload.subarray(pos,pos+n); pos += n; return b;
  }
  function u32() { return take(4).readUInt32LE(); }
  function count(offset = 0) {
    const n = u32() - offset;
    if (n < 0 || n > MAX_ITEMS || (items += n) > MAX_ITEMS) throw invalid('Invalid item count');
    return n;
  }
  if (!take(4).equals(Buffer.from([27,76,80,72])) || u32() !== 1) throw invalid('Not a v1 payload');
  const scale = u32();
  if (!scale) throw invalid('Invalid string multiplier');
  function str() {
    const n = count();
    const b = Buffer.alloc(n);
    for (let i=0;i<n;i++) {
      const word = u32();
      if (word % scale || word / scale > 255) throw invalid('Invalid encoded string');
      b[i] = word / scale;
    }
    return b.subarray(0,Math.max(0,n-1)); // wrapper uses :sub(1, -2)
  }
  function number() {
    const low = u32(), high = u32();
    // Match the observed v1 reader, including its handling of exponent 0/2047.
    const sign = high >>> 31 ? -1 : 1;
    return sign * Math.pow(2, ((high >>> 20) & 2047) - 1023) *
      (1 + ((high & 0xfffff) * 4294967296 + low) / 4503599627370496);
  }
  const prototypes = [];
  function prototype(path, depth) {
    if (depth > MAX_DEPTH || prototypes.length >= MAX_ITEMS) throw invalid('Prototype limit exceeded');
    const p = {path, constants:[]}; prototypes.push(p);
    const instructionCount = count(133707);
    for (let i=0;i<instructionCount;i++) {
      u32(); const kind = str().toString('latin1'); u32();
      if (kind === 'Alsn1FH3vWXAurVzPTrL') { u32(); u32(); }
      else if (kind === 'AF5vfKMKquKDoMYQVcls' || kind === 'NOuRlXW6p6xYaYkNHULV') u32();
      else throw invalid('Unknown instruction layout');
    }
    const n = count(133783);
    for (let i=0;i<n;i++) {
      const tag = u32();
      if (tag === 1) p.constants.push({index:i, type:'boolean', value:u32() !== 0});
      else if (tag === 3) {
        const value = number();
        p.constants.push({index:i, type:'number', value:Number.isFinite(value) ? value : String(value)});
      } else if (tag === 4) {
        const b = str();
        const entry = {index:i, type:'string', base64:b.toString('base64'), hex:b.toString('hex')};
        try { entry.utf8 = new TextDecoder('utf-8', {fatal:true, ignoreBOM:true}).decode(b); } catch {}
        p.constants.push(entry);
      } else throw invalid('Unknown constant tag');
    }
    const children = count();
    for (let i=0;i<children;i++) prototype(`${path}.${i}`,depth+1);
    u32();
  }
  prototype('0',0);
  if (pos !== payload.length) throw invalid('Unexpected trailing data');
  return {format:'Luraph v1 constant pool', profile:'observed-wrapper-1', prototypes};
}

function dump(source) { return decodePayload(extractPayload(source)); }
module.exports = {dump, decodePayload, extractPayload};
