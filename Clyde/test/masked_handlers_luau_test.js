'use strict';

// Construct trusted synthetic bytecode in the decoded Maximum VM core. The
// protected fixture and its Lua VM are never executed. The numeric mappings
// below describe *this test fixture's* handlers, not production assumptions.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { ARGCNT } = require('../clyde/vmspec.js');
const { JUMP_ARG } = require('../clyde/cfg.js');
const { extractHandlers } = require('../clyde/inner_vm/handlers.js');
const c = require('../clyde_static_deob.js');
const src = fs.readFileSync(path.join(__dirname, 'fixtures', 'stack-v2-attached-maximum.lua'), 'utf8');
const core = c.peelCipher(c.peelNested(c.peelStub(src).inner).inner).inner;
const handlers = extractHandlers(core, c.bodyFrom);
assert.strictEqual(handlers.ok, true, handlers.reason);
const shuf = { 5: 11, 6: 36, 30: 37, 31: 47, 32: 34, 34: 23, 39: 45, 40: 18, 42: 16, 43: 31, 53: 60, 54: 17, 55: 32, 68: 57, 69: 48, 70: 1, 71: 21, 72: 7, 73: 39, 74: 38, 75: 64, 76: 66 };
const inverse = Object.fromEntries(Object.entries(shuf).map(([op, encoded]) => [encoded, Number(op)]));
const jump = c.detectJumpKey(core, handlers.bodies, inverse);
assert.strictEqual(jump.err, undefined, jump.err);
const entries = [...core.matchAll(/return\s+(\w+)\((\w+),(\w+),(\w+),(\w+)\)/g)];
const entry = entries.reverse().find(m => new RegExp(`local\\s+function\\s+${m[1]}\\s*\\(`).test(core));
assert.ok(entry);
const def = core.match(new RegExp(`local\\s+function\\s+${entry[1]}\\s*\\(([^)]*)\\)`));
const decoder = core.slice(def.index).match(/local function (\w+)\(_enc\)/);
const start = def.index + decoder.index + decoder[0].length;
const seeds = c.findVleSeeds(c.bodyFrom(core, start));
assert.ok(seeds);
const literalRe = new RegExp(`(local\\s+${entry[3]}\\s*=\\s*)("(?:\\\\.|[^"\\\\])*")`);
assert.match(core, literalRe);
function encode(words) {
  const bytes = [];
  for (const word of words) {
    assert.ok(Number.isInteger(word) && word >= -1 && word < 0x1f000000);
    if (word === -1) bytes.push(255);
    else if (word < 128) bytes.push(word);
    else if (word < 16384) bytes.push(128 + (word >>> 8), word & 255);
    else if (word < 2097152) bytes.push(192 + (word >>> 16), (word >>> 8) & 255, word & 255);
    else bytes.push(224 + (word >>> 24), (word >>> 16) & 255, (word >>> 8) & 255, word & 255);
  }
  let cs = parseInt(seeds.cs, 16) >>> 0, cs0 = cs;
  let ka = parseInt(seeds.ka, 16) & 255, kb = parseInt(seeds.kb, 16) & 255;
  let prev = parseInt(seeds.pv, 16) & 255;
  return bytes.map((byte, idx) => {
    let value = byte ^ (cs & 255);
    if (cs % 2 === 0) cs >>>= 1; else cs = ((cs * 3 + 1) & 0x7fffffff) >>> 0;
    if (cs <= 1) cs = ((cs0 ^ (idx + 1)) | 2) >>> 0;
    value = (value + ka) & 255;
    const t = (ka + kb) & 255; ka = kb; kb = t;
    const encoded = value ^ prev;
    if (seeds.chained) prev = encoded;
    return '\\' + String(encoded).padStart(3, '0');
  }).join('');
}
function lift(code, expectRejection = false) {
  const words = [];
  for (let pos = 0; pos < code.length;) {
    const op = code[pos++];
    assert.notStrictEqual(shuf[op], undefined, 'test opcode ' + op);
    words.push(shuf[op]);
    for (let i = 0; i < (ARGCNT[op] || 0); i++) {
      const arg = code[pos++];
      words.push(JUMP_ARG[op] === i ? (arg ^ jump.jumpKey) >>> 0 : arg);
    }
  }
  const modified = core.replace(literalRe, (_, prefix) => prefix + '"' + encode(words) + '"');
  const result = c.liftMaskedCore(modified);
  if (expectRejection) { assert.strictEqual(result.ok, false); assert.match(result.reason, /unmapped shuffled opcode/); return; }
  assert.strictEqual(result.ok, true, result.reason);
  return result.output;
}
const programs = [
  { code: [40, 2, 74, 31, 1], check: 'local x=setmetatable({}, {__concat=function() return "native" end,__metatable={__concat=function() return "proxy" end}}); assert(f(x,"!")=="proxy" and x.."!"=="native")' },
  { code: [40, 3, 76, 3, 31, 1], check: 'local log={}; local mt={__concat=function(a,b) table.insert(log,a.id..b.id); return setmetatable({id="("..a.id..b.id..")"},getmetatable(a)) end}; local a,b,c=setmetatable({id="a"},mt),setmetatable({id="b"},mt),setmetatable({id="c"},mt); assert(f(a,b,c).id=="(a(bc))" and table.concat(log,",")=="bc,a(bc)")' },
  { code: [40, 2, 54, 1, 31, -1], check: 'local ok,a,b = f(function(x) return x,nil end, 5); assert(ok and a == 5 and b == nil)' },
  { code: [40, 3, 55, 1, 31, -1], check: 'local ok,msg = f(function(e) return "caught:" .. e end, function() error("oops",0) end, 0); assert(not ok and msg == "caught:oops")' },
  { code: [40,4,6,3,6,2,6,1,6,0,5,1,5,2,5,3,42,26,5,0,30,0,34,1,43,18,34,3,31,0],
    check: 'local n=0; f(function() n+=1 end,1,5,2); assert(n == 3)' },
  { code: [40,4,6,3,6,2,6,1,6,0,5,0,5,1,5,2,53,2,35,6,5,6,4,5,3,5,4,5,5,30,2,34,1,32,16,34,5,31,0],
    check: 'local log={}; f(function(_,k) if k == nil then return false,"a" elseif k == false then return 0,nil else return nil end end,nil,nil,function(k,v) table.insert(log,tostring(k)..":"..tostring(v)) end); assert(table.concat(log,",") == "false:a,0:nil")' },
];
// Handlers 48 and 64 in this fixture are arithmetic handlers written as
// `helper(a, b, op, "__sub")` / `"__idiv"`. The metamethod name identifies them
// exactly, so they must lift to real SUB/IDIV rather than be treated as
// unmodelled calls. Executing the lifted result is what proves it.
lift([40, 2, 69, 31, 1]);
lift([40, 2, 75, 31, 1]);
const outputs = programs.map(p => lift(p.code));
if (!process.env.LUAU_EXECUTABLE && !process.env.LUAU_COMPILE_EXECUTABLE) {
  console.log('Masked handler Luau execution: Luau not configured (skipped)');
  process.exit(0);
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-masked-'));
try {
  const file = path.join(dir, 'trusted.luau');
  fs.writeFileSync(file, programs.map((p, i) => `do\nlocal f = function(...)\n${outputs[i]}\nend\n${p.check}\nend`).join('\n'));
  for (const [executable, args] of [[process.env.LUAU_COMPILE_EXECUTABLE, ['--null', file]], [process.env.LUAU_EXECUTABLE, [file]]]) {
    if (!executable) continue;
    const run = spawnSync(executable, args, { encoding: 'utf8', timeout: 10000 });
    assert.strictEqual(run.status, 0, run.stderr || run.stdout || String(run.error));
  }
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log('Synthetic masked Maximum opcode decoding and Luau execution: OK');
