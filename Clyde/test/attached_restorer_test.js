'use strict';
// Test the supplied file is actually used, but unsafe substitutions are never
// silently accepted by the compatibility entry point or Clyde postprocessor.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const supplied = require('../vendor/ClydeDecomplier');
const entry = require('../ClydeDecomplier');
const { restoreClydeOutput } = require('../clyde/postprocess');
const attachment = fs.readFileSync(path.join(__dirname, '../vendor/ClydeDecomplier.js'));
assert.equal(crypto.createHash('sha256').update(attachment).digest('hex'),
  '96e70caf5c3f87974bfe01f63ef890a96dfbe1ada1a27720e864a6a6110bdf37');
const simple = 'return false';
assert.equal(entry.decompile(simple).engine, 'attached');
assert.equal(entry.decompile(simple).code, supplied.decompile(simple).code.replace(supplied.WATERMARK + '\n', entry.WATERMARK + '\n'));
const tricky = 'local x = false\nreturn x or nil';
assert.notEqual(supplied.decompile(tricky).code, entry.decompile(tricky).code);
assert.equal(entry.decompile(tricky).engine, 'hardened');
assert.match(entry.decompile(tricky).code, /x or nil/);
const automatic = restoreClydeOutput(tricky);
assert.equal(automatic.applied, true, automatic.reason);
assert.match(automatic.output, /x or nil/);
const variadic = 'local function f(...) return 1 end\nreturn debug.info(f, "a")';
assert.equal(entry.decompile(variadic).engine, 'hardened');
assert.match(entry.decompile(variadic).code, /function f\(\.\.\.\)/);
const example = `
local __clyde_vm_type, __clyde_vm_pcall, __clyde_vm_getmet
local data = { vm = "register", opcodes = 57, beta = true }
local function func(arg1, arg2)
  local index2
  local list = {}
  local index = 1
  local limit = arg2
  while index <= limit do
    index2 = index
    table.insert(list, "Hello, " .. arg1 .. " #" .. index2)
    index = index + 1
  end
  return table.concat(list, " ")
end
print(func("world", 3))
warn(data.vm)
`;
const out = entry.decompile(example);
assert.equal(out.valid, true, out.error);
assert.match(out.code, /^-- Arena Deobfuscation\n/);
assert.match(out.code, /Hello, /);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'attached-restorer-'));
try {
  const sourceFile = path.join(dir, 'input.luau'), resultFile = path.join(dir, 'output.luau');
  fs.writeFileSync(sourceFile, example);
  const cli = spawnSync(process.execPath, [path.join(__dirname, '../ClydeDecomplier.js'), sourceFile, '-o', resultFile], {encoding:'utf8', timeout:30000});
  assert.equal(cli.status, 0, cli.stderr);
  assert.equal(fs.readFileSync(resultFile, 'utf8'), out.code);
  if (process.env.LUAU_EXECUTABLE) {
    const script = `local function run(f)\n local events={}\n local function record(...) local a=table.pack(...); local b={} for i=1,a.n do table.insert(b,tostring(a[i])) end; table.insert(events,table.concat(b,':')) end\n f(record,record)\n return table.concat(events,'|')\nend\n` +
      `local function before(print,warn)\n${example}\nend\nlocal function after(print,warn)\n${out.code}\nend\n` +
      `local a,b=run(before),run(after); assert(a=='Hello, world #1 Hello, world #2 Hello, world #3|register',a); assert(a==b, a..' ~= '..b)\n` +
      `local function first()\n${tricky}\nend\nlocal function second()\n${entry.decompile(tricky).code}\nend\nassert(first()==nil and second()==nil)\n`;
    const file = path.join(dir, 'compare.luau'); fs.writeFileSync(file, script);
    const run = spawnSync(process.env.LUAU_EXECUTABLE, [file], {encoding:'utf8', timeout:15000});
    assert.equal(run.status, 0, run.stderr || run.stdout);
  }
} finally { fs.rmSync(dir, {recursive:true, force:true}); }
console.log('Attached restorer integration: OK' + (process.env.LUAU_EXECUTABLE ? ' (Luau comparisons)' : ' (runtime skipped)'));
