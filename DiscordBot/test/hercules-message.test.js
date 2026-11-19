'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const download = require('../src/download');
const { t } = require('../src/i18n');
const sample = fs.readFileSync(path.join(__dirname, '../../Hercules/Samples/sample_calculator_maximum.lua'));
let inputBuffer = sample;
download.downloadFromUrl = async () => ({ buffer: inputBuffer, name: 'input.lua' });
const { handleMessage } = require('../src/index');

test('Hercules commands attach only a clearly labeled constants list', async () => {
  for (const command of ['.hec', '.deobf']) {
    const sends = [];
    const channel = { send: async payload => {
      if (payload.files) payload.fileContents = fs.readFileSync(payload.files[0].attachment, 'utf8');
      sends.push(payload);
      return {};
    } };
    await handleMessage({ content: `${command} https://example.org/input.lua`, attachments: { values: () => [] },
      author: { id: `hercules-partial-${command}`, bot: false }, guildId: null, channelId: 'c', channel,
      reply: async () => ({ channel, delete: async () => {} }) });
    assert.equal(sends.length, 1);
    assert.ok(JSON.stringify(sends[0]).includes(t('status_hercules_partial', 'en')));
    assert.ok(JSON.stringify(sends[0]).includes(t('status_hercules_partial_note', 'en')));
    assert.ok(JSON.stringify(sends[0]).includes('PARTIAL_SUCCESS'));
    assert.match(sends[0].files[0].name, /\.constants\.txt$/);
    assert.match(sends[0].fileContents, /^HERCULES CONSTANTS ONLY — NOT A DECOMPILED PROGRAM\nStatus: PARTIAL_SUCCESS/);
    assert.match(sends[0].fileContents, /"print"/);
    assert.doesNotMatch(sends[0].fileContents, /-- \||LOADK|Prototype/);
    assert.deepEqual(sends[0].allowedMentions, { parse: [] });
  }
});


test('uploaded static reports are rejected by both commands with no attachment', async () => {
  try {
    for (const header of ['STATIC ANALYSIS ONLY — NOT A DECOMPILED PROGRAM', 'HERCULES CONSTANTS ONLY — NOT A DECOMPILED PROGRAM', '-- PARTIAL, UNVERIFIED CODE CANDIDATE; NOT THE ORIGINAL PROGRAM.']) {
      inputBuffer = Buffer.from(header + '\nStatus: PARTIAL_SUCCESS\n\n-- not an original payload');
      for (const command of ['.hec', '.deobf']) {
        const sends = [];
        const channel = { send: async payload => { sends.push(payload); return {}; } };
        await handleMessage({ content: `${command} https://example.org/input.txt`, attachments: { values: () => [] },
          author: { id: `hercules-report-${command}-${header.slice(0, 12)}`, bot: false }, guildId: null, channelId: 'c', channel,
          reply: async () => ({ channel, delete: async () => {}, edit: async payload => { sends.push(payload); return {}; } }) });
        assert.equal(sends.length, 1);
        assert.ok(JSON.stringify(sends[0]).includes(t('err_hercules_analysis_report', 'en')));
        assert.ok(sends.every(item => !item.files));
      }
    }
  } finally { inputBuffer = sample; }
});

test('uploaded file returns constants, not Lua', async () => {
  inputBuffer = sample;
  const sends = [];
  const channel = { send: async payload => {
    if (payload.files) payload.fileContents = fs.readFileSync(payload.files[0].attachment, 'utf8');
    sends.push(payload); return {};
  } };
  const attachment = { name: 'original.lua', size: sample.length, url: 'https://example.org/original.lua' };
  await handleMessage({ content: '.hec', attachments: { values: () => [attachment].values() },
    author: { id: 'hercules-upload-fixture', bot: false }, guildId: null, channelId: 'c', channel,
    reply: async () => ({ channel, delete: async () => {} }) });
  assert.equal(sends.length, 1);
  assert.ok(JSON.stringify(sends[0]).includes('PARTIAL_SUCCESS'));
  assert.equal(sends[0].files[0].name, 'original.constants.txt');
  assert.match(sends[0].fileContents, /^HERCULES CONSTANTS ONLY — NOT A DECOMPILED PROGRAM\nStatus: PARTIAL_SUCCESS/);
});


test('pinned 2142 bot sends clearly labeled candidate text without executing it', { skip: !process.env.HERCULES_2142_SAMPLE }, async () => {
  inputBuffer = fs.readFileSync(process.env.HERCULES_2142_SAMPLE);
  try {
    for (const command of ['.hec', '.deobf']) {
      const sends = [];
      const channel = { send: async payload => {
        if (payload.files) { payload.fileContents = fs.readFileSync(payload.files[0].attachment, 'utf8'); payload.readableContents = fs.readFileSync(payload.files[1].attachment, 'utf8'); }
        sends.push(payload); return {};
      } };
      await handleMessage({ content: `${command} https://example.org/input.lua`, attachments: { values: () => [] },
        author: { id: `hercules-candidate-${command}`, bot: false }, guildId: null, channelId: 'c', channel,
        reply: async () => ({ channel, delete: async () => {} }) });
      assert.equal(sends.length, 1);
      assert.ok(JSON.stringify(sends[0]).includes(t('status_hercules_candidate', 'en')));
      assert.ok(JSON.stringify(sends[0]).includes(t('status_hercules_candidate_note', 'en')));
      assert.match(sends[0].files[0].name, /\.candidate\.txt$/);
      assert.match(sends[0].fileContents, /^-- PARTIAL, UNVERIFIED CODE CANDIDATE; NOT THE ORIGINAL PROGRAM/);
      assert.match(sends[0].fileContents, /ZENX HUB KEY SYSTEM/);
      assert.equal(sends[0].files.length, 2);
      assert.match(sends[0].files[1].name, /\.readable-candidate\.txt$/);
      assert.match(sends[0].readableContents, /^-- UNVERIFIED HERCULES CANDIDATE/);
      assert.match(sends[0].readableContents, /candidate_entry\(__herc_ambiguous_empty/);
      assert.ok(JSON.stringify(sends[0]).includes(t('status_hercules_readable_candidate', 'en')));
      assert.deepEqual(sends[0].allowedMentions, { parse: [] });
    }
  } finally { inputBuffer = sample; }
});
