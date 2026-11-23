'use strict';
// Opt-in integration test: provide the two independently downloaded corpus
// files in LPH_TEST_SAMPLES_DIR. Only download/Discord transport is mocked;
// the handler, tool adapter, isolated engine and result delivery are real.
// Never run samples without the required sandbox.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const samplesDir = process.env.LPH_TEST_SAMPLES_DIR;

for (const [id, runtimeComplete, sha256] of [
  ['5ae248d6527b5c01', true, '91c6950ae3f0220abc35fc6a03b267359ff28fba0050baf6523ab5a227016d65'],
  ['4945198ca1e91312', false, 'f057a69b2c3b08e4e111225cd3ab98247fe0a50425a0f18eff13220be4af455d'],
]) {
  test(`.lph end-to-end with corpus sample ${id}`, {skip: !samplesDir || process.platform !== 'linux', timeout: 180000}, async () => {
    const root = path.resolve(__dirname, '../..');
    for (const binary of ['luau', 'luau-ast', 'luau-compile']) {
      await fs.access(path.join(root, 'Luraph v15/deobf/bin', binary));
    }
    const namespace = spawnSync('/usr/bin/unshare', ['--user', '--map-root-user', '--mount', '--net', '--pid', '--fork', '/bin/true'], {timeout: 5000});
    assert.equal(namespace.status, 0, 'Linux namespace setup is required; refusing unsandboxed execution');
    const sample = await fs.readFile(path.join(samplesDir, `${id}.lua`));
    assert.equal(createHash('sha256').update(sample).digest('hex'), sha256, 'unexpected sample bytes');
    const expectedUrl = `https://raw.githubusercontent.com/terrorlua/obfuscator-samples/6fe426e556401fe204e704f3d424f0cdc90232dc/Luraph/v15.0/${id}.lua`;
    const download = require('../src/download');
    download.downloadFromUrl = async url => {
      assert.equal(url, expectedUrl);
      return {buffer: sample, name: `${id}.lua`};
    };
    // Reload so index captures the current transport stub, not a previous one.
    delete require.cache[require.resolve('../src/index')];
    const {handleMessage} = require('../src/index');
    const edits = [], sent = [];
    const channel = {send: async payload => {
      const files = await Promise.all((payload.files || []).map(async f => ({name: f.name, data: await fs.readFile(f.attachment, 'utf8')})));
      sent.push({payload, files});
      return {};
    }};
    const status = {channel, editable:true, edit:async payload => {edits.push(payload); return status;}, delete:async()=>{}};
    await handleMessage({content:`.lph ${expectedUrl}`, attachments:{values:()=>[]},
      author:{id:`corpus-e2e-${id}`,bot:false}, guildId:'1562196937506295928',channelId:'c',channel,
      reply:async()=>status});
    assert.equal(sent.length, 1, `no result attachment; errors: ${JSON.stringify(edits)}`);
    assert.equal(sent[0].files.length, 1);
    assert.match(sent[0].files[0].name, /\.luau$/);
    const text = JSON.stringify(sent[0].payload.components);
    assert.match(text, /BETA.*under maintenance/i);
    if (runtimeComplete) assert.match(sent[0].files[0].data, /print\(["']hello["']\)/);
    else assert.match(text, /simulated run did not finish normally/i);
  });
}
