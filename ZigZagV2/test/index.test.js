'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const config = require('../src/config');
const { createBot } = require('../src/index');
const { SUCCESS_EMOJI } = require('../src/ui');

class FakeClient extends EventEmitter {
  destroy() {}
}

function testConfig() {
  return {
    ...config,
    token: 'test-token',
    prefix: '.',
    allowedGuildIds: new Set(),
    maxInputBytes: 4096,
    maxOutputBytes: 4096,
    processTimeoutMs: 1000,
    maxConcurrentJobs: 1,
    maxQueuedJobs: 2,
    maxPendingSelections: 4,
    maxPendingBytes: 8192,
    selectionTtlMs: 60_000,
  };
}

function fakeMessage(content, authorId = 'user-1') {
  const status = {
    id: 'picker-message',
    payload: null,
    async edit(payload) { this.payload = payload; return this; },
  };
  return {
    content,
    author: { id: authorId, bot: false },
    guildId: 'test-guild',
    attachments: [],
    status,
    async reply(payload) { status.payload = payload; return status; },
  };
}

function fakeInteraction(customId, userId = 'user-1', messageId = 'picker-message') {
  return {
    customId,
    user: { id: userId },
    message: { id: messageId },
    replied: false,
    deferred: false,
    payload: null,
    isButton: () => true,
    async deferUpdate() { this.deferred = true; },
    async editReply(payload) { this.payload = payload; return payload; },
    async reply(payload) { this.replied = true; this.payload = payload; return payload; },
    async followUp(payload) { this.payload = payload; return payload; },
  };
}

test('`.deobf` shows the picker and a valid click runs exactly the selected engine', async t => {
  let selectedEngine = null;
  const bot = createBot({
    client: new FakeClient(),
    config: testConfig(),
    obtainSource: async () => ({ name: 'input.lua', buffer: Buffer.from('print(1)'), source: 'pasted' }),
    detectStatic: async () => ({ status: 'unknown', candidates: [] }),
    runEngine: async (engineId, input) => {
      selectedEngine = engineId;
      return {
        engine: { id: engineId, label: 'WeAreDevs / Prometheus', note: 'Static test result.' },
        inputName: input.name,
        outputName: 'input.zigzag-prometheus.lua',
        buffer: Buffer.from('print(1)\n'),
        durationMs: 100,
      };
    },
  });
  t.after(() => bot.stop());

  const message = fakeMessage('.deobf print(1)');
  await bot.handleMessage(message);
  assert.equal(message.status.payload.embeds[0].data.title, 'Choose a deobfuscator');
  const firstButton = message.status.payload.components[0].components[0].toJSON();
  const interaction = fakeInteraction(firstButton.custom_id);
  await bot.handleInteraction(interaction);

  assert.equal(selectedEngine, 'prometheus');
  assert.equal(interaction.payload.content, SUCCESS_EMOJI);
  assert.equal(interaction.payload.files[0].name, 'input.zigzag-prometheus.lua');
  assert.equal(message.status.payload.components.length, 2, 'picker was sent with two button rows');
  assert.equal(bot.pendingSelections.size, 0, 'selection is one-use');
});

test('picker clicks are limited to the author and wrong users do not consume the choice', async t => {
  let engineCalls = 0;
  const bot = createBot({
    client: new FakeClient(),
    config: testConfig(),
    obtainSource: async () => ({ name: 'input.lua', buffer: Buffer.from('print(1)') }),
    detectStatic: async () => ({ status: 'unknown', candidates: [] }),
    runEngine: async () => { engineCalls += 1; throw new Error('must not run'); },
  });
  t.after(() => bot.stop());

  const message = fakeMessage('.deobf');
  await bot.handleMessage(message);
  const firstButton = message.status.payload.components[0].components[0].toJSON();
  const unauthorized = fakeInteraction(firstButton.custom_id, 'user-2');
  await bot.handleInteraction(unauthorized);
  assert.equal(unauthorized.replied, true);
  assert.equal(engineCalls, 0);
  assert.equal(bot.pendingSelections.size, 1);
});

test('`.get` sends the fetched bytes as an attachment with the success marker', async t => {
  const bot = createBot({
    client: new FakeClient(),
    config: testConfig(),
    obtainFetch: async () => ({ name: 'remote.lua', buffer: Buffer.from('return 5') }),
  });
  t.after(() => bot.stop());

  const message = fakeMessage('.get https://files.example/remote.lua');
  await bot.handleMessage(message);
  assert.equal(message.status.payload.content, SUCCESS_EMOJI);
  assert.equal(message.status.payload.files[0].name, 'remote.lua');
  assert.equal(message.status.payload.embeds[0].data.title, 'Fetch complete');
});

test('`.detect` runs the bounded static classifier and renders its heuristic result', async t => {
  let detectedSource = null;
  let engineCalls = 0;
  const bot = createBot({
    client: new FakeClient(),
    config: testConfig(),
    obtainSource: async () => ({ name: 'sample.lua', buffer: Buffer.from('-- source\nprint(1)') }),
    detectStatic: async source => {
      detectedSource = source;
      return { status: 'identified', candidates: [{ family: 'Prometheus', confidence: 'medium', evidence: ['prometheusShape'] }] };
    },
    runEngine: async () => { engineCalls += 1; throw new Error('detection must not invoke a deobfuscator'); },
  });
  t.after(() => bot.stop());

  const message = fakeMessage('.detect');
  await bot.handleMessage(message);
  assert.equal(detectedSource, '-- source\nprint(1)');
  assert.equal(engineCalls, 0);
  assert.equal(message.status.payload.content, SUCCESS_EMOJI);
  assert.equal(message.status.payload.embeds[0].data.title, 'Detection results');
  assert.match(message.status.payload.embeds[0].data.fields[0].name, /Prometheus/);
});

test('`.dump` routes the source through the separate simulated-trace command', async t => {
  let selectedEngine = null;
  const bot = createBot({
    client: new FakeClient(),
    config: testConfig(),
    obtainSource: async () => ({ name: 'sample.lua', buffer: Buffer.from('print(1)') }),
    runEngine: async (engineId, input) => {
      selectedEngine = engineId;
      return {
        engine: { id: 'dump', label: 'Arena Env dump', note: 'Partial behavior trace, not original source.' },
        inputName: input.name,
        outputName: 'sample.zigzag-dump.luau',
        buffer: Buffer.from('-- trace\\nprint(1)\\n'),
        durationMs: 100,
      };
    },
  });
  t.after(() => bot.stop());

  const message = fakeMessage('.dump');
  await bot.handleMessage(message);
  assert.equal(selectedEngine, 'dump');
  assert.equal(message.status.payload.content, SUCCESS_EMOJI);
  assert.equal(message.status.payload.files[0].name, 'sample.zigzag-dump.luau');
  assert.equal(message.status.payload.embeds[0].data.title, 'Arena Env dump complete');
});
