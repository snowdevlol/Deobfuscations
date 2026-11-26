'use strict';
// Optional real-corpus regression. The bot may execute input only inside its fail-closed sandbox.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {runLuraph, breakStatements} = require('../src/luraph');
const manifest = require('../../Luraph/real-large-corpus.json');
const dir = process.env.LURAPH_REAL_SAMPLE_DIR;

test('pinned large real samples preserve original bytes apart from safe line breaks', {skip:!dir, timeout:180000}, async () => {
  const outDir = await fs.mkdtemp(path.join(os.tmpdir(), 'luraph-real-'));
  try {
    for (const item of manifest.samples) {
      const input = path.join(dir, item.file), output = path.join(outDir, item.file);
      const original = await fs.readFile(input);
      assert.equal(original.length,item.bytes);
      assert.equal(crypto.createHash('sha256').update(original).digest('hex'),item.sha256);
      const result = await runLuraph(input, output, {timeoutMs:5000});
      const resultBytes = await fs.readFile(output);
      if (result.luraphMode === 'formatted_wrapper') {
        assert.equal(resultBytes.toString('utf8'), breakStatements(original.toString('utf8')));
      } else {
        assert.equal(result.luraphMode,'unchanged');
        assert.deepEqual(resultBytes, original);
      }
    }
  } finally { await fs.rm(outDir,{recursive:true,force:true}); }
});
