'use strict';

// End-to-end through the message handler: `.ping`, `.status`, and the guard
// answering an account that keeps probing the bot.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'abuse-message-'));
process.env.ABUSE_STATE_PATH = path.join(dir, 'abuse-guard.json');

const test = require('node:test');
const assert = require('node:assert/strict');

const config = require('../src/config');
const { handleMessage } = require('../src/index');
const { createAbuseGuard } = require('../src/abuse-guard');

const OWNER = config.ownerId;
const MEMBER = '1568317536465069999';

test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

function guildWithStaffLog(sent) {
  const channel = {
    name: 'staff-log', isTextBased: () => true,
    send: async payload => { sent.push(payload); return {}; },
  };
  return { id: config.guildId, ownerId: OWNER, channels: { cache: new Map([['staff', channel]]) } };
}

async function run(content, { userId = MEMBER, administrator = false } = {}) {
  const replies = [];
  const staff = [];
  const guild = guildWithStaffLog(staff);
  const channel = {
    send: async payload => { replies.push(payload); return { attachments: { size: 0 } }; },
  };
  const message = {
    content,
    guildId: config.guildId,
    guild,
    author: { id: userId, bot: false },
    member: { guild, permissions: { has: permission => administrator && permission === 'Administrator' } },
    attachments: { values: () => [] },
    client: { ws: { ping: 37 }, uptime: 2 * 3600 * 1000, channels: {} },
    channelId: 'c',
    channel,
    reply: async payload => { replies.push(payload); return { channel, delete: async () => {}, edit: async () => ({}) }; },
  };
  await handleMessage(message);
  const text = replies.map(payload => JSON.stringify(payload)).join('\n');
  return { replies, staff, text };
}

function resetGuard(userId) {
  createAbuseGuard({ file: process.env.ABUSE_STATE_PATH }).reset(userId);
}

test('.ping answers with the measurements it can take', async () => {
  const { replies, text } = await run('.ping');
  assert.equal(replies.length, 1);
  assert.match(text, /Pong/);
  // The ping is a card now: the same numbers as labelled rows.
  assert.match(text, /\*\*Gateway\*\* 37 ms/);
  assert.match(text, /\*\*Round trip\*\* \d+ ms/);
  assert.match(text, /\*\*Uptime\*\* 2h 0m/);
});

test('.status lists the engines and their states', async () => {
  const { replies, text } = await run('.status');
  assert.equal(replies.length, 1);
  assert.match(text, /Engine status/);
  assert.match(text, /\.snv/);
  assert.match(text, /\.mnv/);
  assert.match(text, /working/);
  assert.match(text, /partial/);
  assert.match(text, /Deobfuscators/);
  assert.match(text, /Dumpers and runtime/);
});

test('repeated malformed commands warn, block for five minutes, and alert staff', async () => {
  resetGuard(MEMBER);
  // Six broken options: the first five are ordinary errors, the sixth is a strike.
  for (let index = 0; index < 5; index += 1) {
    const { text } = await run('.snv --legacy');
    assert.doesNotMatch(text, /Commands Blocked/);
  }
  const sixth = await run('.snv --legacy');
  assert.match(sixth.text, /Commands Blocked/);
  assert.match(sixth.text, /Strike 1 of 3/);
  assert.match(sixth.text, /blocked for 5m/);
  // The card carries the case facts, how to lift it, and no live mention.
  assert.match(sixth.text, /Case/);
  assert.match(sixth.text, /Reason/);
  assert.match(sixth.text, /Note/);
  assert.match(sixth.text, /malformed commands/);
  assert.ok(sixth.text.includes('.guard reset @member'), 'the card says how to lift the block');
  assert.match(sixth.text, /ID: /);
  assert.equal(sixth.staff.length, 1, 'staff see the account and the strike');
  assert.match(JSON.stringify(sixth.staff[0]), new RegExp(MEMBER));
  assert.deepEqual(sixth.staff[0].allowedMentions, { parse: [] });

  // While blocked, every command is refused without running.
  for (const command of ['.ping', '.status', '.snv --legacy', '.help']) {
    const blocked = await run(command);
    assert.match(blocked.text, /Commands Blocked/, command);
    assert.match(blocked.text, /blocked from bot commands/, command);
    assert.match(blocked.text, /5m|4m/, command);
    assert.ok(blocked.text.includes('.guard reset @member'), `${command}: the card says how to lift the block`);
  }

  const status = await run(`.guard status <@${MEMBER}>`, { userId: OWNER });
  assert.match(status.text, /strike 1 of 3/);
  assert.match(status.text, /blocked for/);
  assert.match(status.text, /malformed/);

  const lifted = await run(`.guard reset <@${MEMBER}>`, { userId: OWNER });
  assert.match(lifted.text, /cleared/);
  const after = await run('.ping');
  assert.match(after.text, /Pong/, 'the account can use commands again');
});

test('a command flood is stopped before the command runs', async () => {
  const flooded = '1568317536465077777';
  resetGuard(flooded);
  let warned = null;
  for (let index = 0; index < 12; index += 1) {
    const result = await run('.ping', { userId: flooded });
    if (/Commands Blocked/.test(result.text)) { warned = result; break; }
    assert.match(result.text, /Pong/);
  }
  assert.ok(warned, 'the flood produced a warning');
  assert.match(warned.text, /command flooding/);
  assert.match(warned.text, /Strike 1 of 3/);
  assert.doesNotMatch(warned.text, /Pong/, 'the warning replaced the answer');
  resetGuard(flooded);
});

test('the owner is never counted, blocked or limited', async () => {
  resetGuard(OWNER);
  for (let index = 0; index < 15; index += 1) {
    const result = await run('.ping', { userId: OWNER });
    assert.match(result.text, /Pong/);
  }
  const status = await run(`.guard status <@${OWNER}>`, { userId: OWNER });
  assert.match(status.text, /no strikes/);
});

test('-guard is administrator-only and validates its arguments', async () => {
  const denied = await run(`.guard reset <@${MEMBER}>`);
  assert.match(denied.text, /Only the bot owner or server administrators/);

  const admin = await run('.guard status', { administrator: true });
  assert.match(admin.text, /Abuse guard:/);
  assert.match(admin.text, /account\(s\) on record/);

  const usage = await run('.guard reset', { userId: OWNER });
  assert.match(usage.text, /Usage:/);
  assert.match(usage.text, /\.guard status \[@member\]/);

  const badAction = await run('.guard nonsense', { userId: OWNER });
  assert.match(badAction.text, /Usage:/);
});
