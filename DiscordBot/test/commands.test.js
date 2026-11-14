'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { HELP, parseCommand, resolveInputChoice } = require('../src/commands');

test('parses all supported commands and optional engine labels', () => {
  const cases = [
    ['.rename', 'rename'],
    ['.format', 'format'],
    ['.reconstruct', 'reconstruct'],
    ['.msc MoonSec V3', 'moonsec'],
    ['.wrd WeAreDevs', 'wearedevs'],
    ['.rbx Rbx.lol', 'rbxlol'],
    ['.lob Lua Obfuscator', 'luaobfuscator'],
  ];
  for (const [input, expected] of cases) {
    const parsed = parseCommand(input);
    assert.equal(parsed.kind, 'tool');
    assert.equal(parsed.tool.key, expected);
    assert.equal(parsed.remainder, '');
  }
});

test('parses a direct HTTPS URL and help aliases', () => {
  assert.equal(parseCommand('.rbx https://example.org/script.lua').remainder, 'https://example.org/script.lua');
  assert.equal(parseCommand('.help').kind, 'help');
  assert.equal(parseCommand('.مساعدة').kind, 'help');
  assert.equal(parseCommand('.msc').tool.outputExtension, '.lua');
  assert.equal(parseCommand('.rename').tool.outputExtension, '.lua');
  assert.equal(parseCommand('.format').tool.outputExtension, '.lua');
  assert.match(HELP, /تنسيق Lua\/Luau فقط/);
  assert.match(HELP, /MoonSec V3؛ يفك bytecode ويعالج الناتج محليًا فقط/);
  assert.match(HELP, /لا يرسل المصدر إلى Gemini أو BetterDecompiler/);
  assert.match(HELP, /يرفضه البوت بدل إرسال ملف غير صالح/);
});

test('ignores non-commands and rejects missing or multiple input sources', () => {
  assert.equal(parseCommand('hello .msc'), null);
  const parsed = parseCommand('.msc');
  assert.throws(() => resolveInputChoice({ attachments: { values: () => [] } }, parsed), /أرفق ملفًا واحدًا/);
  const twoFiles = { attachments: { values: () => [{ name: 'a.lua' }, { name: 'b.lua' }] } };
  assert.throws(() => resolveInputChoice(twoFiles, parsed), /ملفًا واحدًا فقط/);
  assert.throws(
    () => resolveInputChoice({ attachments: { values: () => [] } }, parseCommand('.msc https://a.example/a.lua https://b.example/b.lua')),
    /أرفق ملفًا واحدًا/,
  );
});

test('accepts exactly one attachment or URL', () => {
  const parsed = parseCommand('.lob');
  const attachment = { name: 'payload.luau', size: 42, url: 'https://cdn.example/payload.luau' };
  assert.equal(resolveInputChoice({ attachments: { values: () => [attachment] } }, parsed).attachment, attachment);
  assert.equal(resolveInputChoice({ attachments: { values: () => [] }, }, parseCommand('.wrd https://example.org/raw.txt')).url, 'https://example.org/raw.txt');
});
