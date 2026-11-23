'use strict';
const {createHash} = require('node:crypto');
const {candidates: stringCandidates} = require('./string-hints');

// These maps describe two observed VM wrappers, not a claim that every BASIC
// GOOD or OBFUSCATE V1 generator uses the same randomized dispatch table.
const WRAPPERS = Object.freeze({
  d222a3f306b25a7d7d72746eca47528e73a3b3e3bbc25599972cc83f622d87dd: 'basic-good',
  a1106133d1e24ad58171bd08f27cc798e2b848ce7a8b083ef1108483714ac952: 'obfuscate-v1',
});
function identify(source) {
  if (Buffer.byteLength(source, 'utf8') > 1024 * 1024) return null;
  const matches = [...source.matchAll(/"LOL![0-9A-FQ]+"/g)];
  if (matches.length !== 1) return null;
  const match = matches[0];
  const wrapper = source.slice(0, match.index) + '"LOL!<payload>"' + source.slice(match.index + match[0].length);
  const family = WRAPPERS[createHash('sha256').update(wrapper).digest('hex')];
  return family ? {family, payload: match[0].slice(5, -1)} : null;
}
function payloadFor(source) { const found = identify(source); return found?.family === 'basic-good' ? found.payload : null; }
function decodePayload(hex, sentinel = 'Q') {
  if (!/^[G-Z]$/.test(sentinel) || hex.length > 524288 || hex.length % 2) throw Error('unsupported payload');
  const out = []; let count = null;
  for (let i = 0; i < hex.length; i += 2) {
    const pair = hex.slice(i, i + 2);
    if (/^[0-9]$/.test(pair[0]) && pair[1] === sentinel) {
      if (count !== null) throw Error('invalid run');
      count = Number(pair[0]);
    } else {
      if (!/^[0-9A-F]{2}$/.test(pair)) throw Error('invalid hex');
      const n = count === null ? 1 : count; count = null;
      for (let j = 0; j < n; j++) out.push(parseInt(pair, 16));
      if (out.length > 262144) throw Error('payload too large');
    }
  }
  if (count !== null) throw Error('truncated run');
  return Buffer.from(out);
}
function parsePayload(payload, options = {}) {
  const b = decodePayload(payload,options.sentinel || 'Q'); let p = 0, totalIns = 0, totalProto = 0;
  function read(n) { if (n < 0 || p + n > b.length) throw Error('truncated payload'); const start = p; p += n; return start; }
  function u8() { return b[read(1)]; }
  function u16() { return b.readUInt16LE(read(2)); }
  function u32() { return b.readUInt32LE(read(4)); }
  function proto(depth) {
    if (depth > 16 || ++totalProto > 64) throw Error('prototype limit');
    const constants = [undefined], n = u32();
    if (n > 4096) throw Error('constant limit');
    for (let i = 0; i < n; i++) {
      const t = u8();
      if (t === 1) constants.push(u8() !== 0);
      else if (t === 2) { const num = b.readDoubleLE(read(8)); if (!Number.isFinite(num)) throw Error('non-finite constant'); constants.push(num); }
      else if (t === 3) { const len = u32(); if (len > 65536) throw Error('string limit'); constants.push(b.subarray(read(len), p)); }
      else throw Error('unsupported constant type');
    }
    const params = u8(), count = u32(); totalIns += count;
    if (totalIns > 4000) throw Error('instruction limit');
    const instructions = [null];
    for (let i = 0; i < count; i++) {
      const flag = u8();
      if ((flag & 193) !== 0) throw Error('unsupported instruction flag');
      const mode = (flag >> 1) & 3, kFlags = (flag >> 3) & 7;
      const op = u16(), a = u16(); let x, y = null;
      if (mode === 0) { x = u16(); y = u16(); }
      else if (mode === 1) x = u32();
      else { x = u32() - 65536; if (mode === 3) y = u16(); }
      const resolve = (v, bit) => {
        if (!(kFlags & bit)) return v;
        if (!Number.isInteger(v) || v < 1 || v >= constants.length) throw Error('invalid constant index');
        return constants[v];
      };
      instructions.push({op, a:resolve(a, 1), b:resolve(x, 2), c:resolve(y, 4), rawA:a, rawB:x, rawC:y, kFlags, mode});
    }
    const children = u32(); if (children > 64) throw Error('prototype limit');
    const prototypes = []; for (let i = 0; i < children; i++) prototypes.push(proto(depth + 1));
    return {params, constants, instructions, prototypes};
  }
  const root = proto(0); if (p !== b.length) throw Error('trailing data'); return root;
}
const quote = value => '"' + [...value].map(c => c >= 32 && c <= 126 && c !== 34 && c !== 92 ? String.fromCharCode(c) : '\\' + String(c).padStart(3, '0')).join('') + '"';
function literal(v) {
  if (Buffer.isBuffer(v)) return quote(v);
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number' && Number.isFinite(v)) return Object.is(v, -0) ? '-0.0' : String(v);
  throw Error('unsupported literal');
}
function index(v) { if (!Number.isInteger(v) || v < 0 || v > 255) throw Error('invalid register'); return v; }
function val(v) { return Buffer.isBuffer(v) || typeof v === 'boolean' ? literal(v) : Number.isFinite(v) ? literal(v) : (() => { throw Error('invalid operand'); })(); }

// Fingerprint the complete prototype structure and all other constants, not
// the two variable cipher/key strings. Only this complete observed program
// permits an assumed-standard-library readable candidate.
function xorShape(root) {
  if (!Buffer.isBuffer(root.constants[12]) || !Buffer.isBuffer(root.constants[13])) return null;
  function shape(p, isRoot) {
    return {params:p.params, constants:p.constants.map((v,i) => isRoot && (i === 12 || i === 13) ? '<bytes>' : Buffer.isBuffer(v) ? v.toString('hex') : v),
      instructions:p.instructions.map(i => i && [i.op,i.rawA,i.rawB,i.rawC,i.kFlags,i.mode]),
      prototypes:p.prototypes.map(c => shape(c, false))};
  }
  return createHash('sha256').update(JSON.stringify(shape(root, true))).digest('hex');
}
function xorHint(root) {
  if (xorShape(root) !== '2fc25a8bc3b8eabeb4032f920b5842681c2fb3e67e58662a7321f72616c57250') return null;
  const cipher = root.constants[12], key = root.constants[13];
  if (!key.length) return null;
  return Buffer.from(cipher.map((byte, i) => byte ^ key[(i + 1) % key.length]));
}

// Each entry is one primitive executed by that handler. Superinstructions fetch
// subsequent instruction operands regardless of their opcode; they are NOT
// independent LOADKs. The list was transcribed from the fingerprinted VM.
const LARGE = {
  0:['load'], 1:['move','load','load','callFixedOne','settable','global','gettable','callOneNone','returnNone'],
  2:['callTopNone'], 3:['callFixedAll'], 4:['callTopOne'], 5:['callTopAll'], 6:['forPrep'],
  7:['move','up','up','up','up','move','move','addRK','callFixedAll','callTopOne','up','up','move','len','modRR','addKR','len','modRR','addKR','addRK','callFixedAll','callTopAll','callTopOne','modRK','callOneAll','callTopNone'],
  8:['test'], 9:['modRK'], 10:['table','load','len','load','forPrep'],
  11:['table','global','gettable','global','gettable','global','gettable','global','test'],
  12:['addKR'], 13:['returnNone'], 14:['jump'], 15:['up'], 16:['forLoop'], 17:['returnTop'], 18:['callOneAll'],
  19:['global'], 20:['closure'], 21:['table'], 22:['move'], 23:['addRK'],
  24:['settable'], 25:['callFixedOne'], 26:['tailFixed'], 27:['len'], 28:['callOneNone'], 29:['gettable'], 30:['modRR'],
};
const SMALL = {0:['returnNone'], 1:['load'], 2:['callOneNone'], 3:['global']};
const LUA_KEYWORDS = new Set('and break do else elseif end false for function goto if in local nil not or repeat return then true until while'.split(' '));
// Eliminate the VM scaffolding only for one whole, straight-line prototype:
// global lookup; literal argument; one-argument call; empty return. The lookup
// remains at the call site, with no intervening user code or side effects.
function readableBasic(root) {
  if (root.params || root.prototypes.length || root.instructions.length !== 5) return null;
  const [, get, load, call, ret] = root.instructions;
  if (get.op !== 3 || load.op !== 1 || call.op !== 2 || ret.op !== 0 ||
      get.kFlags & 1 || load.kFlags & 1 || call.kFlags & 1 || ret.kFlags & 1 ||
      !Buffer.isBuffer(get.b) || !Number.isInteger(get.a) || load.a !== get.a + 1 || call.a !== get.a) return null;
  const name = get.b.toString('ascii');
  if (!get.b.equals(Buffer.from(name, 'ascii')) || !/^[A-Za-z_][A-Za-z_0-9]*$/.test(name) || LUA_KEYWORDS.has(name)) return null;
  return `${name}(${val(load.b)})`;
}
// The basic VM has no branch or closure handlers in this wrapper. For a
// single prototype ending in return, retain one local per referenced register
// and the exact lookup/call order instead of carrying an interpreter loop.
function readableBasicLinear(root) {
  if (root.params || root.prototypes.length) return null;
  const ins = root.instructions.slice(1);
  if (!ins.length || ins.at(-1).op !== 0 || ins.slice(0, -1).some(i => i.op === 0)) return null;
  const registers = new Set(), lines = [];
  for (const i of ins) {
    if (i.op === 0) continue;
    const a = index(i.a); registers.add(a);
    if (i.op === 3) lines.push(`__lob_r${a} = __lob_env[${val(i.b)}]`);
    else if (i.op === 1) lines.push(`__lob_r${a} = ${val(i.b)}`);
    else if (i.op === 2) { registers.add(a+1); lines.push(`__lob_r${a}(__lob_r${a+1})`); }
    else return null;
  }
  if (registers.size > 180) return null; // Lua 5.1 limits active locals.
  const decl = [...registers].sort((a,b) => a-b).map(r => `__lob_r${r}`);
  return ['local __lob_env = (getfenv or function() return _ENV end)()',
    ...(decl.length ? [`local ${decl.join(', ')}`] : []), ...lines].join('\n');
}
// Try to linearize a single prototype by propagating only literals through
// registers. No user calls are performed: any potentially effectful operation
// invalidates all facts. Unknown branches are retained only for a small proven
// one-block diamond; otherwise the original VM-loop lift is kept.
function linearizeBlocks(blocks) {
  const byPc=new Map(blocks.map(b=>[b.start,b])), facts=new Map(), lines=[], seen=new Set();
  const known=i=>facts.has(i), value=i=>facts.get(i);
  const invalidate=()=>facts.clear();
  const literalKey=v=>Buffer.isBuffer(v) ? `s:${v.toString('hex')}` : `${typeof v}:${String(v)}`;
  function apply(action) {
    const {kind,inst,a}=action;
    if (kind==='load') facts.set(a,inst.b);
    else if (kind==='move') { if (known(inst.b)) facts.set(a,value(inst.b)); else facts.delete(a); }
    else if (kind==='clear') { for(let i=a;i<=inst.b;i++) facts.set(i,null); }
    else if (kind==='table') facts.delete(a);
    else if (!['jump','test','eq','returnNone'].includes(kind)) invalidate();
  }
  function truth(v) {return v!==false && v!==null;}
  function equal(a,b) {
    if (Buffer.isBuffer(a) || Buffer.isBuffer(b)) return Buffer.isBuffer(a) && Buffer.isBuffer(b) && a.equals(b);
    return typeof a===typeof b && a===b;
  }
  function nexts(action) {
    const nums=[...action.branch.matchAll(/pc = (\d+)/g)].map(x=>Number(x[1]));
    return nums;
  }
  let pc=1;
  for (let step=0;step<256;step++) {
    const block=byPc.get(pc);if(!block)return null;
    const state=pc+'|'+[...facts].sort((a,b)=>a[0]-b[0]).map(([k,v])=>`${k}=${literalKey(v)}`).join(';');
    if(seen.has(state))return null;seen.add(state);
    const end=block.actions.at(-1);
    for(const action of block.actions) {
      if(action.text)lines.push(action.text);
      apply(action);
      if(action.text?.startsWith('return')) return lines;
    }
    if(lines.length>1000)return null;
    if(!end.branch){pc=block.next;continue;}
    const nums=nexts(end);
    if(end.kind==='jump' && nums.length===1){pc=nums[0];continue;}
    if(!['test','eq'].includes(end.kind) || nums.length!==2)return null;
    if(known(end.a)) {
      const yes=end.kind==='test' ? !truth(value(end.a)) : equal(value(end.a),end.inst.c);
      pc=nums[yes?0:1];continue;
    }
    const arm=(at,join)=>{
      const b=byPc.get(at);
      if(!b || b.next!==join || b.actions.some(a=>a.branch || a.text?.startsWith('return')))return null;
      return b;
    };
    let b=arm(nums[0],nums[1]),condition=end.kind==='test' ? `not r[${end.a}]` : `r[${end.a}] == ${val(end.inst.c)}`, join=nums[1];
    if(!b){b=arm(nums[1],nums[0]);condition=`not (${condition})`;join=nums[0];}
    if(!b)return null;
    lines.push(`if ${condition} then`,...b.actions.map(a=>'  '+a.text).filter(x=>x.trim()),'end');
    invalidate();pc=join;
  }
  return null;
}
// Render an entirely linear, single-prototype lift as ordinary locals when all
// operations belong to a small side-effect-preserving subset. No expressions
// are evaluated and calls, lookups, arithmetic and concatenation stay ordered.
function readableLinearRegisters(lines) {
  const expanded=[];
  for (const line of lines) {
    let m=line.match(/^for i = (\d+), (\d+) do r\[i\] = nil end$/);
    if (m) {
      const first=+m[1], last=+m[2];
      if (first>255 || last>255) return null;
      for (let i=first;i<=last;i++) expanded.push(`r[${i}] = nil`);
      continue;
    }
    m=line.match(/^do local value = r\[(\d+)\]; for i = (\d+), (\d+) do value = value \.\. r\[i\] end; r\[(\d+)\] = value end$/);
    if (m) {
      const [b,start,end,a]=m.slice(1).map(Number);
      if (start!==b+1 || end!==start) return null;
      expanded.push(`r[${a}] = r[${b}] .. r[${end}]`);
      continue;
    }
    expanded.push(line);
  }
  const string='"(?:[^"\\\\]|\\\\[0-9]{3})*"';
  const number='-?(?:[0-9]+(?:\\.[0-9]*)?|\\.[0-9]+)(?:[eE][+-]?[0-9]+)?';
  const reg='r\\[[0-9]+\\]';
  const literal=new RegExp(`^(?:nil|true|false|${number}|${string})$`);
  const rhsOk=new RegExp(`^(?:nil|true|false|${number}|${string}|env\\[${string}\\]|${reg}(?: (?:\\+|\\.\\.) ${reg})?)$`);
  const callOk=new RegExp(`^${reg}\\(${reg}\\)$`);
  // Replace only actual register expressions outside quoted literal bytes.
  function registers(text, replace=false) {
    let output='', quoted=false; const used=[];
    for (let i=0;i<text.length;) {
      const c=text[i];
      if (quoted) {
        output+=c;i++;
        if (c==='\\\\' && i<text.length) output+=text[i++];
        else if (c==='"') quoted=false;
      } else if (c==='"') { quoted=true;output+=c;i++; }
      else {
        const match=text.slice(i).match(/^r\[(\d+)\]/);
        if (match) {const n=Number(match[1]);used.push(n);output+=replace?`__lob_r${n}`:match[0];i+=match[0].length;}
        else {output+=c;i++;}
      }
    }
    return {output,used};
  }
  const parsed=[];
  for (const line of expanded) {
    if (line==='return') {parsed.push({line});continue;}
    const assignment=line.match(/^r\[(\d+)\] = (.*)$/);
    if (assignment && rhsOk.test(assignment[2])) parsed.push({line,dest:+assignment[1],rhs:assignment[2],pure:literal.test(assignment[2]) || /^r\[\d+\]$/.test(assignment[2])});
    else if (callOk.test(line)) parsed.push({line});
    else return null;
  }
  const live=new Set(), retained=[];
  for (let i=parsed.length-1;i>=0;i--) {
    const item=parsed[i];
    if (item.dest!==undefined) {
      if (!live.has(item.dest) && item.pure) continue;
      live.delete(item.dest);
      registers(item.rhs).used.forEach(n=>live.add(n));
    } else registers(item.line).used.forEach(n=>live.add(n));
    retained.push(item.line);
  }
  retained.reverse();
  const all=new Set();for(const line of retained) registers(line).used.forEach(n=>all.add(n));
  if (all.size>180 || [...all].some(n=>n>255)) return null;
  const decl=[...all].sort((a,b)=>a-b).map(n=>`__lob_r${n}`);
  return ['-- Unverified static candidate; do not execute untrusted output.',
    '-- Bytecode serialization and bootstrap are assumed, not proven. Library behavior, bootstrap effects and errors may differ.',
    'local env = (getfenv or function() return _ENV end)()',
    ...(decl.length ? [`local ${decl.join(', ')}`] : []),
    ...retained.map(line=>registers(line,true).output), ''].join('\n');
}
function reconstruct(payload, family = 'basic-good', options = {}) {
  const root = parsePayload(payload,{sentinel:options.sentinel}), map = family === 'basic-good' ? SMALL : family === 'obfuscate-v1' ? LARGE : ['structural-plain-vm','structural-assumed-vm'].includes(family) ? options.opcodeMap : null;
  if (!map) throw Error('unsupported wrapper');
  const hint = family === 'obfuscate-v1' ? xorHint(root) : null;
  const prototypes = [], reachable = options.reachable instanceof Map ? options.reachable : null;
  function collect(pr,path='0') {
    if (reachable && !reachable.has(path)) return;
    pr.id = prototypes.length; pr.path=path; prototypes.push(pr);
    pr.prototypes.forEach((child,i)=>collect(child,`${path}.${i}`));
  }
  collect(root);
  const blocksByProto = [];
  for (const pr of prototypes) {
    const blocks = [], ins = pr.instructions, startsForProto=reachable?.get(pr.path);
    for (let pc = 1; pc < ins.length;) {
      if (startsForProto && !startsForProto.has(pc)) {pc++;continue;}
      const first = ins[pc]; const ops = map[first.op];
      if (!ops) throw Error(`unsupported opcode ${first.op}`);
      const start = pc, actions = [];
      for (let j = 0; j < ops.length; j++, pc++) {
        const inst = ins[pc];
        // The handler reads the operands of following instructions without
        // dispatching their opcodes. Only the entry instruction is dispatched.
        if (!inst) throw Error('truncated superinstruction');
        const a = ops[j] === 'eqKR' ? null : index(inst.a), k = inst.kFlags;
        const reg = v => `r[${index(v)}]`;
        const operand = v => val(v);
        const raw = (v, bit) => { if (k & bit) throw Error('register expected'); return index(v); };
        const target = v => { if ((k & 2) || !Number.isInteger(v) || v < 0 || v >= ins.length) throw Error('invalid jump'); return v + 1; };
        const A = a === null ? null : reg(a); let text = '', branch = null;
        switch (ops[j]) {
          case 'load': text = `${A} = ${operand(inst.b, 2)}`; break;
          case 'loadBool': text = `${A} = ${operand(inst.b, 2)} ~= 0`; break;
          case 'global': text = `${A} = env[${operand(inst.b, 2)}]`; break;
          case 'setglobal': text = `env[${operand(inst.b, 2)}] = ${A}`; break;
          case 'table': text = `${A} = {}`; break;
          case 'move': text = `${A} = ${reg(raw(inst.b, 2))}`; break;
          case 'up': text = `${A} = upget(up, ${raw(inst.b, 2)})`; break;
          case 'gettable': text = `${A} = ${reg(raw(inst.b, 2))}[${operand(inst.c, 4)}]`; break;
          case 'settable': text = `${A}[${operand(inst.b, 2)}] = ${reg(raw(inst.c, 4))}`; break;
          case 'settableKK': text = `${A}[${operand(inst.b, 2)}] = ${operand(inst.c, 4)}`; break;
          case 'settableRR': text = `${A}[${reg(raw(inst.b, 2))}] = ${reg(raw(inst.c, 4))}`; break;
          case 'settableRK': text = `${A}[${reg(raw(inst.b, 2))}] = ${operand(inst.c, 4)}`; break;
          case 'self': text = `do local object = ${reg(raw(inst.b, 2))}; r[${a+1}] = object; ${A} = object[${operand(inst.c, 4)}] end`; break;
          case 'setlist': text = `do local object, count = ${A}, ${operand(inst.b, 2)}; for i = 1, count do object[i] = r[${a} + i] end end`; break;
          case 'clear': text = `for i = ${a}, ${raw(inst.b, 2)} do r[i] = nil end`; break;
          case 'concat': text = `do local value = ${reg(raw(inst.b, 2))}; for i = ${raw(inst.b, 2)+1}, ${raw(inst.c, 4)} do value = value .. r[i] end; ${A} = value end`; break;
          case 'len': text = `${A} = #${reg(raw(inst.b, 2))}`; break;
          case 'addRR': text = `${A} = ${reg(raw(inst.b, 2))} + ${reg(raw(inst.c, 4))}`; break;
          case 'addRK': text = `${A} = ${reg(raw(inst.b, 2))} + ${operand(inst.c, 4)}`; break;
          case 'addKR': text = `${A} = ${operand(inst.b, 2)} + ${reg(raw(inst.c, 4))}`; break;
          case 'modRR': text = `${A} = ${reg(raw(inst.b, 2))} % ${reg(raw(inst.c, 4))}`; break;
          case 'modRK': text = `${A} = ${reg(raw(inst.b, 2))} % ${operand(inst.c, 4)}`; break;
          case 'callZeroNone': text = `${A}()`; break;
          case 'callZeroOne': text = `${A} = ${A}()`; break;
          case 'callFixedNone': text = `${A}(unpackValues(r, ${a+1}, ${raw(inst.b, 2)}))`; break;
          case 'callFixedOne': text = `${A} = ${A}(unpackValues(r, ${a+1}, ${raw(inst.b, 2)}))`; break;
          case 'callFixedAll': text = `top = store(r, ${a}, pack(${A}(unpackValues(r, ${a+1}, ${raw(inst.b, 2)}))))`; break;
          case 'callTopOne': text = `${A} = ${A}(unpackValues(r, ${a+1}, top))`; break;
          case 'callTopAll': text = `top = store(r, ${a}, pack(${A}(unpackValues(r, ${a+1}, top))))`; break;
          case 'callOneAll': text = `top = store(r, ${a}, pack(${A}(r[${a+1}])))`; break;
          case 'callOneNone': text = `${A}(r[${a+1}])`; break;
          case 'callOneOne': text = `${A} = ${A}(r[${a+1}])`; break;
          case 'callTopNone': text = `${A}(unpackValues(r, ${a+1}, top))`; break;
          case 'tailFixed': text = `return ${A}(unpackValues(r, ${a+1}, ${raw(inst.b, 2)}))`; break;
          case 'returnTop': text = `return unpackValues(r, ${a}, top)`; break;
          case 'returnNone': text = 'return'; break;
          case 'jump': branch = `pc = ${target(inst.b)}`; break;
          case 'test': branch = `if not ${A} then pc = ${pc+2} else pc = ${target(inst.b)} end`; break;
          case 'testTrue': branch = `if ${A} then pc = ${pc+2} else pc = ${target(inst.b)} end`; break;
          case 'testSet': branch = `do local value = ${reg(raw(inst.c, 4))}; if not value then pc = ${pc+2} else ${A} = value; pc = ${target(inst.b)} end end`; break;
          case 'eq': branch = `if ${A} == ${operand(inst.c, 4)} then pc = ${pc+2} else pc = ${target(inst.b)} end`; break;
          case 'eqKR': branch = `if ${operand(inst.a, 1)} == ${reg(raw(inst.c, 4))} then pc = ${pc+2} else pc = ${target(inst.b)} end`; break;
          case 'forPrep': branch = `do local current, step = ${A}, r[${a+2}]; if step > 0 then if current > r[${a+1}] then pc = ${target(inst.b)} else r[${a+3}] = current; pc = ${pc+1} end elseif current < r[${a+1}] then pc = ${target(inst.b)} else r[${a+3}] = current; pc = ${pc+1} end end`; break;
          case 'forLoop': branch = `do local step = r[${a+2}]; local current = ${A} + step; ${A} = current; if step > 0 then if current <= r[${a+1}] then pc = ${target(inst.b)}; r[${a+3}] = current else pc = ${pc+1} end elseif current >= r[${a+1}] then pc = ${target(inst.b)}; r[${a+3}] = current else pc = ${pc+1} end end`; break;
          case 'closure': {
            const child = pr.prototypes[raw(inst.b, 2)], count = raw(inst.c, 4), bindings = [];
            if (!child || count > 64) throw Error('invalid closure');
            for (let z = 0; z < count; z++) {
              const capture = ins[++pc]; if (!capture || capture.kFlags !== 0) throw Error('unsupported closure capture');
              if (family === 'structural-assumed-vm' && Number.isInteger(options.captureLocalOp)) {
                bindings.push(capture.op === options.captureLocalOp ? `{r, ${index(capture.b)}}` : `up[${index(capture.b)}]`);
              } else {
                if (capture.op !== 22) throw Error('unsupported closure capture');
                bindings.push(`{r, ${index(capture.b)}}`);
              }
            }
            text = `${A} = proto_${child.id}({${bindings.map((b,i)=>`[${i}]=${b}`).join(', ')}}, env)`;
            break;
          }
          default: throw Error('unsupported operation');
        }
        if ((k & 1) && ops[j] !== 'eqKR') throw Error('constant destination');
        if (branch && j !== ops.length - 1) throw Error('invalid branch');
        if (text.startsWith('return') && j !== ops.length - 1) throw Error('return inside superinstruction');
        actions.push({text, branch, kind:ops[j], inst, a});
      }
      blocks.push({start, next:pc, actions});
    }
    if (!blocks.length) throw Error('empty prototype');
    const starts = new Set(blocks.map(b => b.start));
    for (const block of blocks) {
      for (const action of block.actions) if (action.branch) {
        for (const match of action.branch.matchAll(/pc = (\d+)/g)) if (!starts.has(Number(match[1]))) throw Error('branch into unsupported instruction');
      }
      const end = block.actions.at(-1);
      if (!end.branch && !end.text.startsWith('return') && !starts.has(block.next)) throw Error('missing next instruction');
    }
    blocksByProto.push(blocks);
  }
  if (family === 'basic-good' && options.readable !== false) {
    const readable = readableBasic(root) || readableBasicLinear(root);
    if (readable) return `-- Unverified static candidate; do not execute untrusted output.\n${readable}\n`;
  }
  const candidates = ['obfuscate-v1', 'structural-plain-vm', 'structural-assumed-vm'].includes(family) ? stringCandidates(root, hint) : [];
  const candidateNotes = candidates.map(c => `-- Heuristic ${c.type} candidate from ${c.source} (unverified, may be unrelated data): ${quote(c.value)}`);
  if (family === 'obfuscate-v1' && hint && options.readable !== false) {
    // The entire instruction/prototype/constant shape, including print's
    // lookup, has matched xorShape. Removing the decoder is conditional on
    // normal library behavior and may remove errors or observable side effects.
    return ['-- Unverified readable candidate; do not execute untrusted output.',
      '-- Assumes standard string, table and bit libraries; decoder effects and errors are omitted.',
      ...candidateNotes, `print(${quote(hint)})`, ''].join('\n');
  }
  if (family === 'structural-assumed-vm' && options.readable !== false && prototypes.length === 1 && root.params === 0) {
    const linear=linearizeBlocks(blocksByProto[0]);
    if (linear) {
      const readable=readableLinearRegisters(linear);
      if (readable) return candidateNotes.length ? readable.replace('\nlocal env =', `\n${candidateNotes.join('\n')}\nlocal env =`) : readable;
    }
  }
  if (family === 'structural-plain-vm' && options.readable !== false && prototypes.length === 1 && root.params === 0) {
    const actions = blocksByProto[0].flatMap(block => block.actions);
    const validLinear = actions.length && actions.every((a,i) => !a.branch && a.text &&
      !a.text.includes('upget(') && (i === actions.length - 1 || !a.text.startsWith('return'))) &&
      actions.at(-1).text.startsWith('return');
    if (validLinear) {
      const code = actions.map(a => a.text).join('\n');
      const needStore = code.includes('store('), needPack = needStore || code.includes('pack(');
      return ['-- Unverified static candidate; do not execute untrusted output.',
        '-- Assumes standard library functions; bootstrap effects or errors may be omitted.', ...candidateNotes,
        'local env = (getfenv or function() return _ENV end)()',
        ...(code.includes('unpackValues(') ? ['local unpackValues = unpack or table.unpack'] : []),
        ...(needPack ? ['local function pack(...) return {n = select("#", ...), ...} end'] : []),
        ...(needStore ? ['local function store(r, a, values) for i = 1, values.n do r[a+i-1] = values[i] end return a+values.n-1 end'] : []),
        'local r, top = {}, -1', code, ''].join('\n');
    }
  }
  const out = ['-- Unverified static candidate; do not execute untrusted output.',
    ...(family === 'structural-assumed-vm' ? ['-- Bytecode serialization and bootstrap are assumed, not proven. Library behavior, bootstrap effects and errors may differ.'] : []),
    ...(hint ? [`-- Static XOR-decoded literal (unverified; assumes standard library functions): ${quote(hint)}`] : []),
    ...candidateNotes,
    'local env = (getfenv or function() return _ENV end)()',
    'local unpackValues = unpack or table.unpack',
    'local function pack(...) return {n = select("#", ...), ...} end',
    'local function store(r, a, values) for i = 1, values.n do r[a+i-1] = values[i] end return a+values.n-1 end',
    'local function upget(up, i) local ref = up[i] return ref[1][ref[2]] end',
    `local ${prototypes.map(pr => `proto_${pr.id}`).join(', ')}`];
  for (const pr of prototypes) {
    out.push(`proto_${pr.id} = function(up, env)`, '  return function(...)', '    local r, args, top, pc = {}, pack(...), -1, 1',
      `    for i = 0, ${pr.params-1} do r[i] = args[i+1] end`, '    while true do');
    const blocks = blocksByProto[pr.id];
    const linear = family === 'structural-assumed-vm' && options.readable !== false ? linearizeBlocks(blocks) : null;
    if (linear) {
      out.pop(); // Remove the interpreter loop opener only when the full path is proven.
      out.push(...linear.map(line=>`    ${line}`), '  end', 'end');
      continue;
    }
    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i]; out.push(`      ${i ? 'elseif' : 'if'} pc == ${block.start} then`);
      for (const action of block.actions) if (action.text) out.push(`        ${action.text}`);
      const end = block.actions.at(-1); if (end.branch) out.push(`        ${end.branch}`);
      else if (!end.text.startsWith('return')) out.push(`        pc = ${block.next}`);
    }
    out.push('      else error("invalid instruction pointer") end', '    end', '  end', 'end');
  }
  out.push('return proto_0({}, env)(...)', '');
  return out.join('\n');
}
module.exports = {identify, payloadFor, decodePayload, parsePayload, reconstruct};
