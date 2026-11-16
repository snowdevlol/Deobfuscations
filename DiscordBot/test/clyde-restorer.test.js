'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runTool } = require('../src/tools');
const { deobfuscateClyde } = require('../../Clyde/clyde_static_deob');
const { lex, WATERMARK, renameBindings, removeUnusedClydeHelpers } = require('../../Clyde/ClydeDecomplier');

// End-to-end bot path: static Clyde decoding, safe postprocessing, and the
// bot's normal Luau syntax check. This never executes the protected fixture.
test('Clyde bot invokes the attached restorer after deobfuscation', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-bot-restorer-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.lua'), output = path.join(dir, 'output.lua');
  const fixture = fs.readFileSync(path.join(__dirname, '../../Clyde/test/fixtures/stack-v2-site-maximum.lua'), 'utf8');
  fs.writeFileSync(input, fixture);
  const result = await runTool('clyde', input, output, {
    paths: { clydeCli: path.resolve(__dirname, '../../Clyde/cli.js') }, tmpDir: dir, timeoutMs: 30000,
  });
  const restored = fs.readFileSync(output, 'utf8');
  assert.ok(restored.startsWith(WATERMARK + '\n'));
  assert.match(result.stdout, /Clyde restorer: (formatted|restored|preserved|cleaned)/);
  const original = deobfuscateClyde(fixture);
  assert.equal(original.success, true, original.error);
  const tokens = s => lex(s).filter(x => x.type !== 'eof').map(x => [x.type, x.value]);
  const expected = removeUnusedClydeHelpers(renameBindings(original.output).output).output;
  assert.deepEqual(tokens(restored), tokens(expected));
});
