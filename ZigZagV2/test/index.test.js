'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { MessageFlags } = require('discord.js');
const config = require('../src/config');
const { createBot } = require('../src/index');
const { SUCCESS_EMOJI_URL } = require('../src/ui');

function assertV2Payload(payload, { ephemeral = false } = {}) {
  assert.ok(payload.flags & MessageFlags.IsComponentsV2);
  assert.equal(payload.content, undefined);
  assert.equal(payload.embeds, undefined);
  assert.equal(payload.components.length, 1);
  assert.equal(payload.components[0].type, 17);
  if (ephemeral) assert.ok(payload.flags & MessageFlags.Ephemeral);
  return payload.components[0];
}

function v2Nodes(payload) {
  const nodes = [];
  const visit = node => {
    nodes.push(node);
    for (const child of node.components || []) visit(child);
    if (node.accessory) visit(node.accessory);
  };
  for (const component of payload.components || []) visit(component);
  return nodes;
}

function v2Text(payload) {
  return v2Nodes(payload).filter(component => component.type === 10).map(component => component.content).join('\n');
}

function assertSuccessIcon(payload) {
  assert.ok(v2Nodes(payload).some(component => component.type === 9
    && component.accessory?.type === 11
    && component.accessory.media?.url === SUCCESS_EMOJI_URL));
}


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

test('help and engine-list replies are Components V2 cards', async t => {
  const bot = createBot({ client: new FakeClient(), config: testConfig() });
  t.after(() => bot.stop());
  const help = fakeMessage('.help');
  await bot.handleMessage(help);
  assertV2Payload(help.status.payload);
  assert.match(v2Text(help.status.payload), /ZigZag v2 · Commands/);
  const engines = fakeMessage('.engines');
  await bot.handleMessage(engines);
  assertV2Payload(engines.status.payload);
  assert.match(v2Text(engines.status.payload), /Available deobfuscators/);
});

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
  const picker = assertV2Payload(message.status.payload);
  assert.match(v2Text(message.status.payload), /Choose a deobfuscator/);
  const buttonRow = picker.components.find(component => component.type === 1);
  const firstButton = buttonRow.components[0];
  const interaction = fakeInteraction(firstButton.custom_id);
  await bot.handleInteraction(interaction);

  assert.equal(selectedEngine, 'prometheus');
  const resultCard = assertV2Payload(interaction.payload);
  assertSuccessIcon(interaction.payload);
  assert.equal(interaction.payload.files[0].name, 'input.zigzag-prometheus.lua');
  assert.equal(resultCard.components.filter(component => component.type === 1).length, 0, 'completed card has no picker buttons');
  assert.equal(picker.components.filter(component => component.type === 1).length, 2, 'picker rows are inside its container');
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
  const picker = assertV2Payload(message.status.payload);
  const firstButton = picker.components.find(component => component.type === 1).components[0];
  const unauthorized = fakeInteraction(firstButton.custom_id, 'user-2');
  await bot.handleInteraction(unauthorized);
  assert.equal(unauthorized.replied, true);
  assertV2Payload(unauthorized.payload, { ephemeral: true });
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
  assertV2Payload(message.status.payload);
  assertSuccessIcon(message.status.payload);
  assert.equal(message.status.payload.files[0].name, 'remote.lua');
  assert.ok(v2Text(message.status.payload).includes('Fetch complete'));
  assert.ok(message.status.payload.components[0].components.some(component => component.type === 13));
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
  assertV2Payload(message.status.payload);
  const text = v2Text(message.status.payload);
  assertSuccessIcon(message.status.payload);
  assert.match(text, /Detection results/);
  assert.match(text, /Prometheus/);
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
  assertV2Payload(message.status.payload);
  assertSuccessIcon(message.status.payload);
  assert.equal(message.status.payload.files[0].name, 'sample.zigzag-dump.luau');
  assert.match(v2Text(message.status.payload), /Arena Env dump complete/);
});
