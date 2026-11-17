'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runTool } = require('../src/tools');
const { formatLuau } = require('../src/lua-formatter');

test('Clyde, MoonSec V2, and WeAreDevs independent outputs are formatted and checked without renaming', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'format-engines-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.luau'), output = path.join(dir, 'out.luau');
  fs.writeFileSync(input, 'return 1');
  const source = '-- comment\nlocal v1: number=1\nlocal v2={key=false}\nreturn v1,v2.key,nil\n';
  for (const tool of ['clyde', 'moonsecv2', 'wearedevs']) {
    const result = await runTool(tool, input, output, {
      paths: { toolsRoot: dir, clydeCli: path.join(dir, 'cli.js'), moonsecV2Adapter: path.join(dir, 'adapter.py'), weAreDevsDir: dir }, tmpDir: dir,
      runProcess: async () => { fs.writeFileSync(output, source); return { stdout: 'CLYDE_REVIEW_V1:ok\n', stderr: '' }; },
    });
    const formatted = fs.readFileSync(output, 'utf8');
    assert.match(formatted, /local v1: number = 1/);
    assert.match(formatted, /local v2 =/);
    assert.match(formatted, /-- comment/);
    assert.equal(result.size, Buffer.byteLength(formatted));
    assert.ok(result.validator);
  }
});

test('invalid Clyde output is rejected; other engine output is preserved with an explicit warning', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'format-invalid-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const tool of ['clyde', 'moonsecv2', 'wearedevs']) {
    const output = path.join(dir, 'out.lua'), input = path.join(dir, 'in.lua'); fs.writeFileSync(input, 'return 1');
    const invoke = () => runTool(tool, input, output, {
      paths: { toolsRoot: dir, clydeCli: path.join(dir, 'cli.js'), moonsecV2Adapter: path.join(dir, 'adapter.py'), weAreDevsDir: dir }, tmpDir: dir,
      runProcess: async () => { fs.writeFileSync(output, 'local = ('); return { stdout: '', stderr: '' }; },
    });
    if (tool === 'clyde') { await assert.rejects(invoke()); assert.equal(fs.existsSync(output), false); }
    else { const result = await invoke(); assert.equal(result.formattingWarning, true); assert.equal(fs.readFileSync(output, 'utf8'), 'local = ('); }
  }
});

test('verified Luau formatting preserves values, nil holes, methods, closures and side effects on trusted code', async () => {
  const source = `local counter: number=0\nlocal object={value=3}\nfunction object:add(n:number) counter+=1;return self.value+n end\nlocal function wrap(...) return table.pack(...) end\nlocal function f() return object:add(4),false,nil,counter end\nlocal r=wrap(f());return r.n,r[1],r[2],r[3],r[4]`;
  const formatted = await formatLuau(source);
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try {
    const comparison = `local function a() ${source} end\nlocal function b() ${formatted} end\nlocal x,y=table.pack(a()),table.pack(b());assert(x.n==y.n);for i=1,x.n do assert(x[i]==y[i]) end`;
    await state.loadstring(comparison, '=trusted-test', true)();
    if (process.env.LUAU_EXECUTABLE) {
      const { spawnSync } = require('node:child_process');
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'luau-format-official-'));
      try {
        const file = path.join(dir, 'compare.luau'); fs.writeFileSync(file, comparison);
        const run = spawnSync(process.env.LUAU_EXECUTABLE, [file], { encoding: 'utf8', timeout: 15000 });
        assert.equal(run.status, 0, run.stderr || run.stdout);
      } finally { fs.rmSync(dir, { recursive: true, force: true }); }
    }
  } finally { state.destroy(); }
});

test('non-UTF-8 engine bytes are preserved with a warning rather than silently replaced', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'format-bytes-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua'); fs.writeFileSync(input, 'return 1');
  const result = await runTool('wearedevs', input, output, {
    paths: { toolsRoot: dir, weAreDevsDir: dir }, tmpDir: dir,
    runProcess: async () => { fs.writeFileSync(output, Buffer.from([0xff])); return { stdout: '', stderr: '' }; },
  });
  assert.equal(result.formattingWarning, true);
  assert.deepEqual(fs.readFileSync(output), Buffer.from([0xff]));
});


test('format warning is visibly distinguished from successful validation', () => {
  const { buildResultContainer } = require('../src/components');
  const { t } = require('../src/i18n');
  for (const lang of ['en', 'ar', 'rs']) {
    const json = JSON.stringify(buildResultContainer({ success: true, formattingWarning: true, engine: 'wearedevs', originalFilename: 'in.lua', durationMs: 1, note: t('status_format_warning', lang) }, lang, t)[0].toJSON());
    assert.ok(json.includes(t('status_format_partial', lang)));
    assert.ok(json.includes(t('status_format_warning', lang)));
  }
});
