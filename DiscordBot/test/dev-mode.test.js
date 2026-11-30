'use strict';

// `.dev on` is the switch that parks the bot: from that moment every command
// from anyone but the owner is answered with the maintenance notice and nothing
// else runs, and `.dev off` brings it back. Because it is the way back, the owner
// is exempt and the state is a file, so a restart during maintenance does not
// start serving again.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dev-mode-test-'));
process.env.DEV_STATE_PATH = path.join(dir, 'dev-mode.json');
process.env.ACCESS_STATE_PATH = path.join(dir, 'access.json');

const { parseCommand } = require('../src/commands');
const { createDevMode } = require('../src/dev-mode');
require('../src/download').downloadFromUrl = async () => ({ buffer: Buffer.from('print("ok")'), name: 'input.lua' });
const { handleMessage } = require('../src/index');

const store = createDevMode();
const owner = '1568317536465068124';
const member = '123456789012345678';
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('the command is parsed strictly', () => {
  assert.deepEqual(parseCommand('.dev on'), { kind: 'dev', action: 'on' });
  assert.deepEqual(parseCommand('.dev OFF'), { kind: 'dev', action: 'off' });
  assert.deepEqual(parseCommand('.dev'), { kind: 'dev', action: 'status' });
  assert.deepEqual(parseCommand('.dev status'), { kind: 'dev', action: 'status' });
  assert.equal(parseCommand('.dev maybe').error, true);
  // `.device` is not this command.
  assert.equal(parseCommand('.device on'), null);
});

test('the state survives a restart and records who switched it on', () => {
  assert.deepEqual(store.status(), { version: 1, enabled: false, since: 0, by: null });
  const now = 1700000000000;
  const on = store.set(true, owner, now);
  assert.deepEqual(on, { version: 1, enabled: true, since: now, by: owner });
  // A second instance reads what the first one wrote.
  assert.deepEqual(createDevMode().status(), on);
  assert.equal(store.pausedFor(member, owner).enabled, true);
  // The owner is never paused, and turning it off clears the record.
  assert.equal(store.pausedFor(owner, owner), null);
  const off = store.set(false, owner, now + 1);
  assert.deepEqual(off, { version: 1, enabled: false, since: 0, by: null });
  assert.equal(store.pausedFor(member, owner), null);
  assert.throws(() => store.set('yes'), TypeError);
  assert.throws(() => store.set(true, 'not-an-id'), /Invalid operator id/);
});

test('a corrupt state file refuses to be read rather than parking or serving silently', () => {
  const file = path.join(dir, 'broken.json');
  fs.writeFileSync(file, '{"version":1,"enabled":"maybe"}');
  const broken = createDevMode(file);
  assert.throws(() => broken.status(), /Invalid development-mode state/);
  // The gate treats an unreadable file as "serve", and the caller reports it.
  assert.throws(() => broken.pausedFor(member, owner), /Invalid development-mode state/);
});

async function message(id, content, isAdmin = false) {
  const sent = [];
  const msg = {
    content,
    author: { id, bot: false },
    guildId: '1562196937506295928',
    member: { permissions: { has: x => isAdmin && x === 'Administrator' } },
    attachments: { values: () => [] },
    reply: async payload => { sent.push(payload); return {}; },
  };
  await handleMessage(msg);
  return JSON.stringify(sent);
}

test('`.dev on` answers every other member with the notice and still serves the owner', async () => {
  // A member cannot flip it.
  let reply = await message(member, '.dev on');
  assert.match(reply, /Only the bot owner/);
  assert.equal(createDevMode().status().enabled, false);

  reply = await message(owner, '.dev on');
  assert.match(reply, /Development mode is \*\*on\*\*/);
  assert.equal(createDevMode().status().enabled, true);

  // Every command a member sends now gets the maintenance notice, in both
  // languages, and nothing else.
  for (const command of ['.help', '.ping', '.status', '.mnv2', '.dev off']) {
    reply = await message(member, command);
    assert.match(reply, /paused for maintenance/, command);
    assert.match(reply, /البوت متوقف للصيانة/, command);
    assert.doesNotMatch(reply, /Development mode/, command);
  }

  // The owner is exempt, so the way back is reachable.
  reply = await message(owner, '.dev status');
  assert.match(reply, /Development mode is \*\*on\*\*/);
  assert.match(reply, new RegExp(`switched on by \`${owner}\``));

  reply = await message(owner, '.dev off');
  assert.match(reply, /Development mode is \*\*off\*\*/);
  assert.equal(createDevMode().status().enabled, false);

  // And service resumes for the member.
  reply = await message(member, '.help');
  assert.doesNotMatch(reply, /paused for maintenance/);
});

test('`.dev` reports its usage instead of guessing', async () => {
  const reply = await message(owner, '.dev maybe');
  // The reply is a component card, so the backticks arrive escaped in the JSON.
  assert.match(reply, /Usage:/);
  assert.match(reply, /pause for everyone else/);
  assert.equal(createDevMode().status().enabled, false);
});
