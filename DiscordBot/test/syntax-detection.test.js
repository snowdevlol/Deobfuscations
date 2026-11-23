'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { detectSyntax, formatSource, validateSource } = require('../src/lua-formatter');
const { runTool } = require('../src/tools');
const { buildResultContainer } = require('../src/components');
const { t } = require('../src/i18n');

test('syntax detection uses Lua 5.1 for shared syntax and Luau for Luau syntax or mode directives', () => {
  assert.equal(detectSyntax('local x = 1\nreturn x'), 'lua51');
  assert.equal(detectSyntax('local x: number = 1\nx += 1\nreturn x'), 'luau');
  assert.equal(detectSyntax('--!strict\nreturn 1'), 'luau');
  assert.equal(detectSyntax('local x = [=[\n--!strict\n]=]\nreturn x'), 'lua51');
  assert.equal(detectSyntax('-- not a directive: --!strict\nreturn 1'), 'lua51');
});

test('formatter selects the detected syntax and validates in the same dialect', async () => {
  for (const [source, syntax, styluaSyntax, validator] of [
    ['local x=1\nreturn x', 'lua51', 'Lua51', 'luaparse-lua51'],
    ['goto done\n::done::\nreturn 1', 'lua52', 'Lua52', 'luaparse-lua52'],
    ['--!strict\nlocal x: number=1\nreturn x', 'luau', 'Luau', 'luau-compile'],
  ]) {
    let formatterCalls = 0, compilerCalls = 0;
    const result = await formatSource(source, {
      runFormatterProcess: async (_, args, opts) => {
        formatterCalls++;
        assert.equal(args[args.indexOf('--syntax') + 1], styluaSyntax);
        assert.ok(args.includes('--verify'));
        return { stdout: opts.input };
      },
      luauCompileExecutable: 'fake-compiler',
      runValidationProcess: async (cmd, args) => {
        compilerCalls++;
        assert.equal(cmd, 'fake-compiler');
        assert.equal(args[0], '--null');
        return { stdout: '' };
      },
    });
    assert.equal(result.syntax, syntax);
    assert.equal(result.validator, validator);
    assert.equal(formatterCalls, 1);
    assert.equal(compilerCalls, syntax === 'luau' ? 1 : 0);
  }
  await assert.rejects(validateSource('local x: number = 1', {}, 'lua51'), { code: 'SYNTAX_INVALID' });
});

test('real format route detects output syntax and does not treat Lua 5.2 labels as Lua 5.1 or Luau', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'syntax-auto-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.lua'), output = path.join(dir, 'output.lua');
  fs.writeFileSync(input, 'local x=1\nreturn x\n');
  let result = await runTool('format', input, output);
  assert.equal(result.syntax, 'lua51');
  assert.equal(result.validator, 'luaparse-lua51');
  fs.writeFileSync(input, '--!strict\nlocal x: number=1\nreturn x\n');
  result = await runTool('format', input, output);
  assert.equal(result.syntax, 'luau');
  assert.ok(['luau-compile', 'stylua-parser'].includes(result.validator));
  fs.writeFileSync(input, 'goto done\n::done::\nreturn 1\n');
  result = await runTool('format', input, output);
  assert.equal(result.syntax, 'lua52');
  assert.equal(result.validator, 'luaparse-lua52');
  assert.match(fs.readFileSync(output, 'utf8'), /goto done/);
});

test('result card describes the selected output syntax in each language', () => {
  for (const lang of ['en', 'ar', 'rs']) for (const syntax of ['lua51', 'luau', 'lua52']) {
    const json = JSON.stringify(buildResultContainer({ success: true, engine: 'format', originalFilename: 'input.lua', durationMs: 1, syntax }, lang, t)[0].toJSON());
    assert.ok(json.includes(t(`status_syntax_${syntax}`, lang)));
  }
});
