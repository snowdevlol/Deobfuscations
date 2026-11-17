'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { renameLuauRegisters } = require('../src/luau-semantic-renamer');
const { formatLuau, validateLuau } = require('../src/lua-formatter');

async function compareLuau(source, result) {
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try {
    const code = `local function before()\n${source}\nend\nlocal function after()\n${result}\nend\nlocal a,b=table.pack(before()),table.pack(after())\nassert(a.n==b.n)\nfor i=1,a.n do assert(a[i]==b[i], tostring(i)..':'..tostring(a[i])..'~='..tostring(b[i])) end`;
    await state.loadstring(code, '=trusted-renamer-regression', true)();
    if (process.env.LUAU_EXECUTABLE) {
      const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
      const {spawnSync} = require('node:child_process');
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arena-luau-rename-'));
      try {
        const file = path.join(dir, 'compare.luau'); fs.writeFileSync(file, code);
        if (process.env.LUAU_COMPILE_EXECUTABLE) {
          const compiled = spawnSync(process.env.LUAU_COMPILE_EXECUTABLE, ['--null', file], {encoding:'utf8',timeout:15000});
          assert.equal(compiled.status, 0, compiled.stderr || compiled.stdout);
        }
        const executed = spawnSync(process.env.LUAU_EXECUTABLE, [file], {encoding:'utf8',timeout:15000});
        assert.equal(executed.status, 0, executed.stderr || executed.stdout);
      } finally { fs.rmSync(dir, {recursive:true,force:true}); }
    }
  } finally { state.destroy(); }
}

test('Luau computed table keys follow their local binding; named fields do not', async () => {
  const source = `local v1: string = 'key'\nlocal v2 = {[v1] = 4, v1 = 7}\nreturn v2[v1], v2.v1`;
  const result = renameLuauRegisters(source);
  assert.notEqual(result, source);
  assert.match(result, /\[Variable\d+\] = 4, v1 = 7/);
  await compareLuau(source, result);
});

test('typeof type expressions never lose their referenced local binding', () => {
  const source = `local v1: number = 12\ntype TValue = typeof(v1)\nreturn v1`;
  const result = renameLuauRegisters(source);
  assert.match(result, /local v1: number/);
  assert.match(result, /typeof\(v1\)/);
  assert.match(result, /return v1/);
});

test('Unicode comments and strings do not corrupt identifier edits', async () => {
  const source = `-- مرحبا 💚\nlocal v1: string = 'é 🎯'\nreturn v1`;
  const result = renameLuauRegisters(source);
  assert.notEqual(result, source);
  assert.match(result, /-- مرحبا 💚/);
  assert.match(result, /'é 🎯'/);
  await compareLuau(source, result);
});

test('function calls, nil holes, closures, shadowing and side effects survive renaming', async () => {
  const source = `local v1: number = 0\nlocal function v2(v1: number, ...)\n local t = table.pack(...)\n v1 += 1\n return v1, t.n, t[1], t[2], t[3]\nend\nlocal v3 = function() v1 += 1; return v1 end\nlocal a,b,c,d,e = v2(v3(), false, nil, 9)\nreturn a,b,c,d,e,v1`;
  const result = renameLuauRegisters(source);
  assert.notEqual(result, source);
  await compareLuau(source, result);
});

test('semantic names require a structural call, not text inside a string', () => {
  const source = `local v1: string = "game:GetService('Players')"\nreturn v1`;
  const result = renameLuauRegisters(source);
  assert.doesNotMatch(result, /local Players/);
  assert.match(result, /game:GetService\('Players'\)/);
});

test('the formatter is independent and preserves Luau method calls', async () => {
  const source = `--!strict\nlocal v1: number=1\nlocal function f(self:any,x:number):number return x+self.offset end\nreturn f({offset=2},v1)\n`;
  const formatted = await formatLuau(source);
  assert.match(formatted, /local v1: number = 1/);
  assert.match(formatted, /f\(\{ offset = 2 \}, v1\)/);
  assert.equal((await validateLuau(formatted)).valid, true);
  await compareLuau(source, formatted);
});

test('semantic inference uses the actual service call rather than nested decoys', () => {
  const source = `local v1: any = game:GetService('Players')\nlocal v2: string = "WaitForChild('Trap')"\nreturn v1, v2`;
  const result = renameLuauRegisters(source);
  assert.match(result, /local Players: any = game:GetService\('Players'\)/);
  assert.doesNotMatch(result, /local Trap/);
  assert.match(result, /return Players,/);
});

test('Discord rename and format are separate flows for typed Luau', async () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const {runTool} = require('../src/tools');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arena-rename-flow-'));
  try {
    const input = path.join(dir,'input.luau'), renamedPath = path.join(dir,'renamed.luau'), formattedPath = path.join(dir,'formatted.luau');
    const source = `local v1: string='💚'\nlocal v2 = {[v1]=4, v1=7}\nreturn v2[v1], v2.v1\n`;
    fs.writeFileSync(input, source);
    await runTool('rename', input, renamedPath, {tmpDir:dir});
    await runTool('format', input, formattedPath, {tmpDir:dir});
    const renamed = fs.readFileSync(renamedPath,'utf8'), formatted = fs.readFileSync(formattedPath,'utf8');
    assert.match(renamed, /\[Variable1\]/);
    assert.match(formatted, /local v1: string/);
    assert.match(formatted, /\[v1\]/);
    await compareLuau(source, renamed);
    await compareLuau(source, formatted);
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
});

test('a single call is not guessed to return the same role in every result slot', () => {
  const source = `local v1: any, v2: any = game:GetService('Players')\nreturn v1, v2`;
  const result = renameLuauRegisters(source);
  assert.match(result, /local Players: any, Variable\d+: any/);
  assert.doesNotMatch(result, /Players2/);
});

test('metatable lookups and method receiver evaluation order remain unchanged', async () => {
  const source = `local v1: number = 0
local v2 = setmetatable({}, {__index = function(_, k) v1 += 1; return function(self, x, ...) return k, x, select('#', ...), ... end end})
local v3: string = 'Call'
local a,b,c,d,e = v2[v3](v2, v1, false, nil)
return a,b,c,d,e,v1`;
  const result = renameLuauRegisters(source);
  assert.notEqual(result, source);
  await compareLuau(source, result);
});
