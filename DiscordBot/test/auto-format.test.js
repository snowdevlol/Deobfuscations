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

test('Clyde keeps verified original Luau when StyLua rejects its own formatting', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-verify-regression-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua'); fs.writeFileSync(input, 'return 1');
  const source = 'local a = 1\nlocal b = 2\nreturn ((a + b))\n';
  await assert.rejects(formatLuau(source), error => error.code === 'ENGINE_EXIT' && /Output AST may be different/.test(error.stderr));
  const result = await runTool('clyde', input, output, {
    paths: { clydeCli: path.join(dir, 'cli.js') }, tmpDir: dir,
    runProcess: async () => { fs.writeFileSync(output, source); return { stdout: 'CLYDE_REVIEW_V1:callmeta\n', stderr: '' }; },
  });
  assert.equal(fs.readFileSync(output, 'utf8'), source);
  assert.equal(result.formattingWarning, true);
  assert.equal(result.formatted, false);
  assert.equal(result.validator, 'luaparse-lua51');
  assert.equal(result.syntax, 'lua51');
  assert.deepEqual(result.clydeReview, ['callmeta']);
});

test('a verification warning cannot bypass Luau validation', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-invalid-verify-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua'); fs.writeFileSync(input, 'return 1');
  const { runProcess } = require('../src/process-runner');
  await assert.rejects(runTool('clyde', input, output, {
    paths: { clydeCli: path.join(dir, 'cli.js') }, tmpDir: dir,
    runProcess: async () => { fs.writeFileSync(output, 'local = broken'); return { stdout: '', stderr: '' }; },
    runFormatterProcess: async (cmd, args, opts) => {
      if (args.includes('--verify')) throw Object.assign(new Error('failed'), { code: 'ENGINE_EXIT', stderr: 'INTERNAL WARNING: Output AST may be different' });
      return runProcess(cmd, args, opts);
    },
  }), { code: 'CLYDE_FAILED' });
  assert.equal(fs.existsSync(output), false);
});

test('real Clyde bot route handles previously rejected nested and bannerless outputs', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-real-format-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const name of ['stack-v2-nested.lua', 'stack-v2-attached-maximum.lua']) {
    const source = fs.readFileSync(path.join(__dirname, '../../Clyde/test/fixtures', name), 'utf8')
      .replace(/^\s*--\[\[[\s\S]*?\]\]\s*/, '');
    const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.luau');
    fs.writeFileSync(input, source);
    const result = await runTool('clyde', input, output, { tmpDir: dir, timeoutMs: 30000 });
    const text = fs.readFileSync(output, 'utf8');
    assert.match(text, /__clyde_vm_op\d+/);
    assert.ok(result.validator);
    assert.ok(!result.clydeReview.includes('native'));
  }
});
