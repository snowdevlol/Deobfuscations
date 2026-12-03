'use strict';

const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const { buildSource, luaQuote } = require('../src/polsec-source');
const { parseReport } = require('../scripts/polsec-source');
const { compileLuau } = require('../src/polsec-compile');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'polsec-source.js');

const REPORT = {
  strings: ['format', 'Wait', 'notice text', '_G', 'print', '1877729079e77f27:2110b36bd2979af9', '9c92e1fa3a0953b7662105606420732547aa7aa020f4d54c72d3c66ed56b4171'],
  notice: 'notice text',
  subscription: '1877729079e77f27:2110b36bd2979af9',
  digest: '9c92e1fa3a0953b7662105606420732547aa7aa020f4d54c72d3c66ed56b4171',
  globals: ['getfenv', 'print'],
  host: ['Players'],
  output: [],
  bodySeen: false,
};

test('the licence, the digest and the notice are quoted as the run decoded them', () => {
  const { text } = buildSource(REPORT);
  assert.match(text, /local licence = "1877729079e77f27:2110b36bd2979af9"/);
  assert.match(text, /local digest = "9c92e1fa/);
  assert.match(text, /local notice = "notice text"/);
});

test('the strings it built are listed in order, without the named ones', () => {
  const { text, literals, named } = buildSource(REPORT);
  assert.equal(named, 3);
  assert.equal(literals, 4);
  const order = [...text.matchAll(/^ {2}"([^"]*)",$/gm)].map(found => found[1]);
  assert.deepEqual(order, ['format', 'Wait', '_G', 'print']);
});

test('only the calls the run made are written as code', () => {
  const { text } = buildSource(REPORT);
  assert.match(text, /local env = getfenv\(\)/);
  assert.match(text, /local players = game:GetService\("Players"\)/);
  // `print` is a string the file built, not a call it made: no bare print(notice).
  assert.doesNotMatch(text, /^\s*print\(notice\)/m);
});

test('a report whose run decoded no body says so, and one that did is refused by the CLI', () => {
  const { text } = buildSource(REPORT);
  assert.match(text, /the protected program\n-- is not in this file/);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'polsec-source-'));
  const bodyReport = path.join(dir, 'body.lua');
  fs.writeFileSync(bodyReport, [
    '-- status: complete; body decoded: yes',
    '-- gate.subscription: aaaa:bbbb',
    '',
  ].join('\n'));
  assert.throws(() => execFileSync(process.execPath, [SCRIPT, bodyReport, '--out', path.join(dir, 'x.luau')], { stdio: 'pipe' }), /Command failed/);
  assert.equal(fs.existsSync(path.join(dir, 'x.luau')), false);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the reconstruction is Luau the compiler accepts', async () => {
  const { text } = buildSource(REPORT);
  const verdict = await compileLuau(text);
  assert.equal(verdict.ok, true);
});

test('parseReport reads the header back, literal by literal', () => {
  const report = [
    '-- status: budget; body decoded: no',
    '-- literals: 3 decoded by the wrapper',
    '-- literal (char): format',
    '-- literal (concat): notice text',
    '-- literal (char): _G',
    '-- gate.subscription: 1877729079e77f27:2110b36bd2979af9',
    '-- gate.digest: 9c92e1fa3a0953b7662105606420732547aa7aa020f4d54c72d3c66ed56b4171',
    '-- host calls: Players',
    '-- environment reads: getfenv, print',
  ].join('\n');
  const parsed = parseReport(report);
  assert.deepEqual(parsed.strings, ['format', 'notice text', '_G']);
  assert.equal(parsed.subscription, '1877729079e77f27:2110b36bd2979af9');
  assert.deepEqual(parsed.host, ['Players']);
  assert.deepEqual(parsed.globals, ['getfenv', 'print']);
  assert.equal(parsed.bodySeen, false);
});

test('luaQuote escapes what Lua needs, and the notice keeps its punctuation', () => {
  assert.equal(luaQuote('a"b'), '"a\\"b"');
  assert.equal(luaQuote("it's"), '"it\'s"');
  assert.equal(luaQuote('service’s'), '"service’s"');
});
