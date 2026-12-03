'use strict';

const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const { stripComments, leadingCommentsEnd } = require('../src/lua-comments');
const { compileLuau } = require('../src/polsec-compile');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'lua-comments.js');

test('a trailing comment goes and the code stays', () => {
  const result = stripComments('local a = 1 -- why\nreturn a -- done\n');
  assert.equal(result.text, 'local a = 1\nreturn a\n');
  assert.equal(result.stats.lineComments, 2);
});

test('a -- inside a quoted string is not a comment', () => {
  const source = 'local s = "-- not a comment" -- real\nlocal t = \'a\\\'--b\'\n';
  const result = stripComments(source);
  assert.equal(result.text, 'local s = "-- not a comment"\nlocal t = \'a\\\'--b\'\n');
  assert.equal(result.stats.lineComments, 1);
});

test('a -- inside a long string is not a comment, at any level', () => {
  const source = 'local a = [[ -- inside ]]\nlocal b = [==[ -- also ]==]\n';
  const result = stripComments(source);
  assert.equal(result.text, source);
  assert.equal(result.stats.comments, 0);
});

test('a long comment goes whole, newlines included', () => {
  const result = stripComments('x = 1\n--[[ a\nb\nc ]]y = 2\n');
  assert.equal(result.text, 'x = 1\ny = 2\n');
  assert.equal(result.stats.blockComments, 1);
});

test('the banner is kept only when asked for', () => {
  const source = '-- This file was protected using Luraph Obfuscator v15.0 [https://lura.ph/]\n\nreturn 1\n';
  assert.equal(stripComments(source).text, 'return 1\n');
  const kept = stripComments(source, { keepBanner: true });
  assert.equal(kept.text, source);
  assert.equal(kept.stats.bannerKept, true);
});

test('leadingCommentsEnd stops at the first code byte', () => {
  const source = '-- one\n-- two\nlocal a = 1\n-- three\n';
  assert.equal(leadingCommentsEnd(source), '-- one\n-- two\n'.length);
});

test('CRLF on a code line survives, and the file does not end in blank lines', () => {
  const result = stripComments('a = 1\r\n-- c\r\nb = 2\r\n\r\n');
  assert.match(result.text, /^a = 1\r\n/);
  assert.match(result.text, /b = 2\n$/);
});

test('running it twice changes nothing the second time', () => {
  const once = stripComments('-- a\nx = 1 -- b\n--[[ c ]]\ny = 2\n').text;
  assert.equal(stripComments(once).text, once);
});

test('the result of stripping a real shaped file still compiles', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lua-comments-'));
  const input = path.join(dir, 'in.lua');
  const out = path.join(dir, 'out.lua');
  fs.writeFileSync(input, [
    '-- This file was obfuscated by Fulcrum [ https://polsec.net ]',
    '-- another banner line',
    'local a = 1 -- trailing',
    '--[[ block\ncomment ]]',
    'return setmetatable({}, { __index = function() return 0 end })',
  ].join('\n'));
  const printed = execFileSync(process.execPath, [SCRIPT, input, '--out', out, '--keep-banner'], { encoding: 'utf8' });
  assert.match(printed, /2 comment\(s\) removed/);
  const text = fs.readFileSync(out, 'utf8');
  assert.match(text, /^-- This file was obfuscated by Fulcrum/);
  const verdict = await compileLuau(text);
  assert.equal(verdict.ok, true);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('a file with no comment comes back unchanged', () => {
  const source = 'local a = 1\nreturn a\n';
  assert.equal(stripComments(source).text, source);
});
