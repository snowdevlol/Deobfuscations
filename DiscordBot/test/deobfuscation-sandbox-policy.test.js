'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

test('deobfuscation process runner does not invoke Bubblewrap by default', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'no-engine-bwrap-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const fake = path.join(dir, 'bwrap'), marker = path.join(dir, 'used');
  fs.writeFileSync(fake, `#!/bin/sh\necho used > '${marker}'\nexit 1\n`, {mode:0o755});
  const old = {mode:process.env.SANDBOX, binary:process.env.SANDBOX_BWRAP};
  process.env.SANDBOX='bwrap'; process.env.SANDBOX_BWRAP=fake;
  delete require.cache[require.resolve('../src/sandbox')];
  delete require.cache[require.resolve('../src/process-runner')];
  try {
    const {runProcess} = require('../src/process-runner');
    const result = await runProcess(process.execPath, ['-e', 'process.stdout.write("ok")']);
    assert.equal(result.stdout, 'ok');
    assert.equal(result.sandbox, 'none');
    assert.equal(fs.existsSync(marker), false);
  } finally {
    if (old.mode === undefined) delete process.env.SANDBOX; else process.env.SANDBOX=old.mode;
    if (old.binary === undefined) delete process.env.SANDBOX_BWRAP; else process.env.SANDBOX_BWRAP=old.binary;
    delete require.cache[require.resolve('../src/sandbox')];
    delete require.cache[require.resolve('../src/process-runner')];
  }
});
