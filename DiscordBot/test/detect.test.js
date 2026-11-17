'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { analyze, detectStatic } = require('../src/detect');
const { parseCommand, resolveInputChoice } = require('../src/commands');
const { isToolCommand } = require('../src/index');
const { t } = require('../src/i18n');

const family = source => analyze(source).candidates.map(c => c.family);
test('signature-only findings are tentative; normal code, embedded strings, and unrelated mentions are unknown', () => {
  assert.deepEqual(family('return loadstring("hi")'), []);
  assert.deepEqual(family('local s="Luraph Obfuscator"; return s'), []);
  assert.deepEqual(family('-- Luraph Obfuscator v1\nreturn 42'), ['Luraph']);
  assert.equal(analyze('-- Luraph Obfuscator v1\nreturn 42').candidates[0].confidence, 'low');
  assert.equal(analyze('-- Luraph Obfuscator v1\n-- LuaObfuscator.com\nreturn 42').status, 'conflict');
});

test('distinguishes MoonSec wrappers and recognizes Clyde without running samples', () => {
  assert.deepEqual(family("_, Protected_by_MoonSecV2, Discord = 'x', nil, nil; return 1"), ['MoonSec V2']);
  assert.deepEqual(family('([[This file was protected with MoonSec V3]]):gsub(".+", function(a) end); return 1'), ['MoonSec V3']);
  const clyde = fs.readFileSync(path.join(__dirname, '../../Clyde/test/fixtures/stack-v2-site-normal.lua'), 'utf8');
  assert.ok(family(clyde).includes('Clyde'));
});

test('IronBrew-like shape is structural and low-confidence, not a claim of version or support', () => {
  const prefix = 'local a=string.byte;local b=string.char;local c=string.sub;local d=table.concat;local e=table.insert;local f=math.ldexp;';
  const sample = `${prefix}\n-- ${'x'.repeat(4100)}\nreturn 1`;
  assert.deepEqual(family(sample), ['IronBrew-like']);
  assert.deepEqual(family(sample.replace('local f=math.ldexp', 'local f=other.ldexp') + '\n-- math.ldexp'), []);
});

test('detector subprocess analyzes source without executing it', async () => {
  const marker = path.join(require('node:os').tmpdir(), 'arena-detection-never-run-' + process.pid);
  fs.rmSync(marker, { force: true });
  const input = `-- Luraph Obfuscator\nos.execute("touch ${marker}")`;
  const result = await detectStatic(input);
  assert.equal(result.candidates[0].family, 'Luraph');
  assert.equal(fs.existsSync(marker), false);
});

test('.detect accepts all current source forms and has localized explanations', () => {
  assert.ok(isToolCommand('.detect'));
  const attachment = { name: 'source.lua', url: 'https://example.com/a.lua', size: 10 };
  const empty = { attachments: { values: () => [] } };
  const parsed = parseCommand('.detect https://example.com/a.lua');
  assert.equal(resolveInputChoice(empty, parsed).kind, 'url');
  const command = parseCommand('.detect');
  assert.equal(resolveInputChoice({ attachments: { values: () => [attachment] } }, command).kind, 'attachment');
  assert.equal(resolveInputChoice(empty, command, { ...empty, content: 'https://example.com/a.lua' }).kind, 'url');
  assert.equal(resolveInputChoice(empty, command, { attachments: { values: () => [attachment] }, content: '' }).kind, 'attachment');
  for (const lang of ['en', 'ar', 'rs']) for (const key of ['help_cmd_detect', 'detect_unknown', 'detect_conflict', 'detect_banner', 'detect_disclaimer']) assert.notEqual(t(key, lang), key);
});

test('related WeAreDevs and Prometheus banners do not create a false conflict', () => {
  assert.deepEqual(family('-- Prometheus https://wearedevs.net/obfuscator\nreturn 1'), ['Prometheus / WeAreDevs']);
});

test('optional external sample corpus remains static and identifies families conservatively', { skip: !process.env.DETECT_SAMPLE_DIR }, () => {
  const root = process.env.DETECT_SAMPLE_DIR;
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  assert.equal(manifest.commit, '6fe426e556401fe204e704f3d424f0cdc90232dc');
  assert.equal(manifest.files.length, 27);
  let recognized = 0, unknown = 0;
  for (const item of manifest.files) {
    const bytes = fs.readFileSync(path.join(root, item.path));
    const hash = require('node:crypto').createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
    assert.equal(hash, item.sha);
    const result = analyze(bytes.toString('utf8'));
    const expected = item.path.startsWith('MoonSec/V2') ? 'MoonSec V2'
      : item.path.startsWith('MoonSec/V3') ? 'MoonSec V3'
      : item.path.startsWith('LuaObfuscator/') ? 'LuaObfuscator'
      : item.path.startsWith('Prometheus/WeAreDevs') ? 'Prometheus / WeAreDevs'
      : item.path.startsWith('Prometheus/') ? 'Prometheus'
      : item.path.startsWith('Luraph/') ? 'Luraph'
      : 'IronBrew-like';
    if (result.status === 'unknown') { unknown++; continue; }
    assert.equal(result.status, 'identified', item.path);
    assert.equal(result.candidates[0].family, expected, item.path);
    recognized++;
  }
  assert.equal(recognized, 26);
  assert.equal(unknown, 1);
});

test('static detector recognizes stripped Clyde wrappers without executing their contents', async () => {
  const engine = require('../../Clyde/clyde_static_deob');
  for (const name of ['stack-v2-nested.lua', 'stack-v2-site-normal.lua', 'stack-v2-site-maximum.lua', 'stack-v2-attached-maximum.lua', 'stack-v2-protecth.lua']) {
    const source = fs.readFileSync(path.join(__dirname, '../../Clyde/test/fixtures', name), 'utf8').replace(/^\s*--\[\[[\s\S]*?\]\]\s*/, '');
    assert.equal(source.includes('clydeprotectionde.cloud'), false, name);
    const report = await detectStatic(source);
    assert.equal(report.status, 'identified', name);
    assert.equal(report.candidates[0].family, 'Clyde', name);
    assert.ok(report.candidates[0].evidence.includes('clydeShape'), name);
    assert.equal(engine.detectClyde(source).structural, true, name);
    assert.equal(engine.deobfuscateClyde(source).success, true, name);
  }
});

test('Clyde structural checks reject incomplete wrappers and prose with fake markers', () => {
  const source = fs.readFileSync(path.join(__dirname, '../../Clyde/test/fixtures/stack-v2-site-normal.lua'), 'utf8')
    .replace(/^\s*--\[\[[\s\S]*?\]\]\s*/, '');
  assert.deepEqual(family(source.slice(0, 3000)), []);
  assert.deepEqual(family(`local example = [====[${source}]====]; return example`), []);
  assert.deepEqual(family(`--[====[${source}]====]\nreturn 1`), []);
  assert.deepEqual(family(`local text = [=[${'Clyde clydeprotectionde.cloud '.repeat(150)}]=]; return text`), []);
});
