'use strict';

// The vendored trees are an archive: the point of keeping them is that they are
// exactly what their authors published. A test is the only thing that keeps that
// true after somebody opens one to try a fix.

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const external = path.join(__dirname, '..', '..', 'MoonVeil', 'external');
const manifest = path.join(external, 'MANIFEST.sha256');

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

function digest(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

test('the vendored MoonVeil deobfuscators are byte for byte what upstream published', () => {
  assert.ok(fs.existsSync(manifest), 'the archive carries its manifest');
  const recorded = new Map(
    fs.readFileSync(manifest, 'utf8').trim().split('\n')
      .map(line => /^([0-9a-f]{64}) {2}(.+)$/.exec(line))
      .filter(Boolean)
      .map(match => [match[2], match[1]]),
  );
  assert.equal(recorded.size, 223, 'the manifest covers every vendored file');

  const present = walk(external)
    .map(file => path.relative(external, file).split(path.sep).join('/'))
    .filter(relative => relative !== 'MANIFEST.sha256' && relative !== 'README.md');

  for (const relative of present) {
    assert.ok(recorded.has(relative), `${relative} is in the manifest`);
    assert.equal(digest(path.join(external, relative)), recorded.get(relative), `${relative} is unchanged`);
  }
  for (const relative of recorded.keys()) {
    assert.ok(present.includes(relative), `${relative} still exists`);
  }
});

test('one adapter reaches the archive, and it loads nothing out of it', () => {
  // The archive is a reference, not a dependency. Exactly one module may name a
  // path into it — the fallback adapter, which runs the tools as processes — and
  // that module must not `require` anything from inside the tree.
  const bot = path.join(__dirname, '..', 'src');
  const mentioned = walk(bot)
    .filter(file => file.endsWith('.js'))
    .filter(file => /MoonVeil\/external|moonveil-2\.1\.0|axom-moonveil/.test(fs.readFileSync(file, 'utf8')))
    .map(file => path.relative(bot, file).split(path.sep).join('/'));
  // `i18n.js` names the folder inside a sentence a user reads. That is a
  // citation, not a path this code opens; the adapter below is the only loader.
  assert.deepEqual(mentioned, ['i18n.js', 'moonveil-v2/external-analysis.js']);
  const adapter = fs.readFileSync(path.join(bot, 'moonveil-v2', 'external-analysis.js'), 'utf8');
  for (const line of adapter.split('\n').filter(item => /require\(/.test(item))) {
    assert.doesNotMatch(line, /external|moonveil-2\.1\.0|axom-moonveil/, line);
  }
});

test('each vendored tree keeps its own licence', () => {
  for (const [dir, holder] of [
    ['moonveil-2.1.0', /Moonveil Profile Toolkit contributors/],
    ['axom-moonveil-deobfuscator', /Axom/],
  ]) {
    const licence = fs.readFileSync(path.join(external, dir, 'LICENSE'), 'utf8');
    assert.match(licence, /MIT License/, `${dir} is MIT`);
    assert.match(licence, holder, `${dir} keeps its copyright holder`);
  }
  // And the archive says who the MoonVeil work belongs to, as the owner asked.
  assert.match(fs.readFileSync(path.join(external, 'README.md'), 'utf8'), /MooNard/);
});
