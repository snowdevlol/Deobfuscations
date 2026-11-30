'use strict';

// The two-step picker: choose an engine, then choose what to do with it.
//
// Deobfuscation and a dumper are different promises — source versus a trace —
// so they are two buttons, and a dumper is only offered when one exists for the
// family. These tests drive the buttons the way a person does.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const download = require('../src/download');
const detector = require('../src/detect');
const tools = require('../src/tools');

let report = { status: 'identified', candidates: [{ family: 'MoonVeil', confidence: 'high', evidence: ['banner'] }] };
let executed = [];
detector.detectStatic = async () => report;
download.downloadFromUrl = async () => ({ buffer: Buffer.from('return 1'), name: 'input.lua' });
tools.runTool = async (tool, input, output) => {
  executed.push({ tool, source: fs.readFileSync(input, 'utf8') });
  fs.writeFileSync(output, 'return 1\n');
  return { size: 9, provider: 'local' };
};

const { handleMessage, handleObfuscatorSelection } = require('../src/index');

function makeMessage(id) {
  const edits = [];
  const sent = [];
  const channel = { send: async payload => { sent.push(payload); return { attachments: { size: payload.files?.length || 0 } }; } };
  const status = {
    id: `status-${id}`, channel, editable: true, delete: async () => {},
    edit: async payload => { edits.push(payload); return status; },
  };
  return {
    edits, sent, status,
    message: {
      content: '.deobf https://example.org/input.lua',
      attachments: { values: () => [] },
      author: { id, bot: false },
      guildId: '1562196937506295928', channelId: 'c', channel,
      reply: async () => status,
    },
  };
}

function buttons(payload) {
  return (payload?.components || [])
    .flatMap(component => component.components || [])
    .flatMap(component => component.components || [])
    .filter(component => component.type === 2);
}

function texts(payload) {
  const out = [];
  const walk = node => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 10) out.push(node.content || '');
    for (const child of node.components || []) walk(child);
  };
  for (const component of payload?.components || []) walk(component);
  return out.join('\n');
}

function click(userId, message, payload) {
  return {
    isButton: () => true,
    customId: payload.custom_id,
    guildId: '1562196937506295928',
    user: { id: userId },
    message,
    updates: [],
    replies: [],
    deferUpdate: async () => {},
    reply: async value => { this.replies.push(value); },
    update: async value => { this.updates.push(value); },
  };
}

/** Click the named engine, then return the method panel that follows. */
async function openPanel(userId, entry, engineSuffix) {
  const engine = buttons(entry.edits.at(-1)).find(button => button.custom_id.endsWith(`:${engineSuffix}`));
  assert.ok(engine, `engine button ${engineSuffix}`);
  const first = click(userId, entry.status, engine);
  first.update = async value => { first.updates.push(value); };
  first.reply = async value => { first.replies.push(value); };
  await handleObfuscatorSelection(first);
  return first;
}

async function press(userId, message, payload) {
  const interaction = click(userId, message, payload);
  interaction.update = async value => { interaction.updates.push(value); };
  interaction.reply = async value => { interaction.replies.push(value); };
  await handleObfuscatorSelection(interaction);
  return interaction;
}

test('choosing an engine opens the method panel and runs nothing', async () => {
  report = { status: 'identified', candidates: [{ family: 'MoonVeil', confidence: 'high', evidence: ['banner'] }] };
  executed = [];
  const entry = makeMessage('method-open');
  await handleMessage(entry.message);
  const panel = await openPanel('method-open', entry, 'mnv');
  assert.equal(executed.length, 0, 'choosing an engine must not start a job');
  const shown = panel.updates.at(-1);
  assert.ok(shown, 'the panel replaces the picker');
  const body = texts(shown);
  assert.match(body, /^## Select Method/m);
  assert.match(body, /• \*\*Engine\*\* MoonVeil/);
  assert.match(body, /• \*\*Family\*\* MoonVeil/);
  const labels = buttons(shown).map(button => button.label);
  assert.deepEqual(labels, ['Deobfuscation', 'Dumper', 'Back to engines']);
  const dumper = buttons(shown).find(button => button.label === 'Dumper');
  assert.equal(dumper.disabled, false, 'MoonVeil has a dumper');
  assert.equal(buttons(shown).find(button => button.label === 'Deobfuscation').style, 1, 'Deobfuscation is the primary choice');
});

test('Deobfuscation runs the engine that was chosen', async () => {
  report = { status: 'identified', candidates: [{ family: 'Hercules', confidence: 'low', evidence: ['banner'] }] };
  executed = [];
  const entry = makeMessage('method-deobf');
  await handleMessage(entry.message);
  const panel = await openPanel('method-deobf', entry, 'hercules');
  const choice = buttons(panel.updates.at(-1)).find(button => button.custom_id.endsWith(':deobf'));
  await press('method-deobf', entry.status, choice);
  assert.deepEqual(executed.map(item => item.tool), ['hercules']);
});

test('an engine without a family dumper still offers the environment logger', async () => {
  report = { status: 'unknown', candidates: [] };
  executed = [];
  const entry = makeMessage('method-nodumper');
  await handleMessage(entry.message);
  const panel = await openPanel('method-nodumper', entry, 'eat');
  const shown = panel.updates.at(-1);
  assert.match(texts(shown), /• \*\*Dumper\*\* Arena Env$/m, 'no family dumper is claimed');
  const dumper = buttons(shown).find(button => button.label === 'Dumper');
  assert.equal(dumper.disabled, false, 'the generic dumper is still reachable');
  const second = await press('method-nodumper', entry.status, dumper);
  const byLabel = Object.fromEntries(buttons(second.updates.at(-1)).map(button => [button.label, button]));
  assert.equal(byLabel['Arena Env'].disabled, false);
  for (const family of ['Luraph', 'SnowVeil']) assert.equal(byLabel[family].disabled, true, family);
  assert.equal(byLabel.MoonVeil, undefined, 'MoonVeil is a deobfuscator, not a dumper');
});

test('Dumper opens the dumper panel with only the matching family enabled', async () => {
  report = { status: 'identified', candidates: [{ family: 'Luraph v14.7', confidence: 'low', evidence: ['banner'] }] };
  executed = [];
  const entry = makeMessage('method-dumper');
  await handleMessage(entry.message);
  const panel = await openPanel('method-dumper', entry, 'luraph');
  const dumper = buttons(panel.updates.at(-1)).find(button => button.custom_id.endsWith(':dumper'));
  const second = await press('method-dumper', entry.status, dumper);
  const shown = second.updates.at(-1);
  assert.ok(shown, 'the dumper panel replaces the method panel');
  const body = texts(shown);
  assert.match(body, /^## Select Dumper/m);
  const byLabel = Object.fromEntries(buttons(shown).map(button => [button.label, button]));
  assert.equal(byLabel['Arena Env'].disabled, false, 'the generic environment logger is always available');
  assert.equal(byLabel.Luraph.disabled, false, 'Luraph matches this engine');
  assert.equal(byLabel.MoonVeil, undefined, 'MoonVeil is not offered as a dumper');
  assert.equal(byLabel.SnowVeil.disabled, true);
  assert.equal(executed.length, 0, 'opening the panel still runs nothing');
});

test('each dumper runs its own command on the detected bytes', async () => {
  const cases = [
    { engine: 'mnv', family: 'MoonVeil', button: 'Arena Env', tool: 'dump' },
    { engine: 'luraph', family: 'Luraph', button: 'Luraph', tool: 'luraph' },
    { engine: 'snowveil', family: 'SnowVeil', button: 'SnowVeil', tool: 'dump' },
    { engine: 'hercules', family: 'Hercules', button: 'Arena Env', tool: 'dump' },
  ];
  for (const item of cases) {
    report = { status: 'identified', candidates: [{ family: item.family, confidence: 'low', evidence: ['banner'] }] };
    executed = [];
    const entry = makeMessage(`dumper-${item.engine}`);
    await handleMessage(entry.message);
    const panel = await openPanel(`dumper-${item.engine}`, entry, item.engine);
    const dumper = buttons(panel.updates.at(-1)).find(button => button.custom_id.endsWith(':dumper'));
    const second = await press(`dumper-${item.engine}`, entry.status, dumper);
    const target = buttons(second.updates.at(-1)).find(button => button.label === item.button);
    assert.ok(target, `${item.engine}: ${item.button} is offered`);
    assert.equal(target.disabled, false, `${item.engine}: ${item.button} is enabled`);
    await press(`dumper-${item.engine}`, entry.status, target);
    assert.deepEqual(executed.map(entry => entry.tool), [item.tool], `${item.engine} runs ${item.tool}`);
    assert.equal(executed[0].source, 'return 1', `${item.engine} reuses the detected bytes`);
  }
});

test('MoonVeil points at Deobfuscation instead of pretending its CLI is a dumper', async () => {
  report = { status: 'identified', candidates: [{ family: 'MoonVeil', confidence: 'high', evidence: ['banner'] }] };
  executed = [];
  const entry = makeMessage('dumper-moonveil');
  await handleMessage(entry.message);
  const panel = await openPanel('dumper-moonveil', entry, 'mnv');
  const dumper = buttons(panel.updates.at(-1)).find(button => button.custom_id.endsWith(':dumper'));
  assert.equal(dumper.disabled, false, 'the environment logger is still reachable');
  const second = await press('dumper-moonveil', entry.status, dumper);
  const shown = second.updates.at(-1);
  const byLabel = Object.fromEntries(buttons(shown).map(button => [button.label, button]));
  assert.equal(byLabel.MoonVeil, undefined, 'the deobfuscator is not listed among dumpers');
  assert.equal(byLabel['Arena Env'].disabled, false);
  assert.match(texts(shown), /deobfuscator/, 'the panel says where MoonVeil lives');
  assert.equal(executed.length, 0);
  // A forged MoonVeil dumper id cannot start the deobfuscator either.
  const forged = { ...dumper, custom_id: `deobf-dumper:dumper-moonveil:mnv` };
  const third = await press('dumper-moonveil', entry.status, forged);
  assert.deepEqual(executed, [], 'a forged MoonVeil dumper runs nothing');
  assert.ok(third.replies.length > 0, 'the forged id is refused');
});

test('a dumper for another family cannot be forged into the run', async () => {
  report = { status: 'identified', candidates: [{ family: 'Hercules', confidence: 'low', evidence: ['banner'] }] };
  executed = [];
  const entry = makeMessage('dumper-forged');
  await handleMessage(entry.message);
  const panel = await openPanel('dumper-forged', entry, 'hercules');
  const dumper = buttons(panel.updates.at(-1)).find(button => button.custom_id.endsWith(':dumper'));
  const second = await press('dumper-forged', entry.status, dumper);
  const snowveil = buttons(second.updates.at(-1)).find(button => button.label === 'SnowVeil');
  const forged = await press('dumper-forged', entry.status, snowveil);
  assert.equal(executed.length, 0, 'a mismatched dumper never runs');
  assert.ok((forged.replies[0].flags & (1 << 6)), 'the refusal is ephemeral');
});

test('Back returns to the engine list without losing the selection', async () => {
  report = { status: 'unknown', candidates: [] };
  executed = [];
  const entry = makeMessage('method-back');
  await handleMessage(entry.message);
  const panel = await openPanel('method-back', entry, 'clyde');
  const back = buttons(panel.updates.at(-1)).find(button => button.custom_id.endsWith(':back'));
  const returned = await press('method-back', entry.status, back);
  const body = texts(returned.updates.at(-1));
  assert.match(body, /^## /m);
  assert.ok(buttons(returned.updates.at(-1)).some(button => button.custom_id.endsWith(':auto')), 'the picker is back');
  const again = buttons(returned.updates.at(-1)).find(button => button.custom_id.endsWith(':clyde'));
  const rerun = await press('method-back', entry.status, again);
  assert.ok(rerun.updates.length, 'the engine can be chosen again');
  assert.equal(executed.length, 0);
});

test('another account cannot press the panels', async () => {
  report = { status: 'unknown', candidates: [] };
  executed = [];
  const entry = makeMessage('method-owner');
  await handleMessage(entry.message);
  const engine = buttons(entry.edits.at(-1)).find(button => button.custom_id.endsWith(':hercules'));
  const stranger = await press('someone-else', entry.status, engine);
  assert.ok((stranger.replies[0].flags & (1 << 6)) && (stranger.replies[0].flags & (1 << 15)));
  assert.equal(executed.length, 0);
});
