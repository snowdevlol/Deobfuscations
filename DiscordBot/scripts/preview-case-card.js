'use strict';

// Print the case card the way Discord lays it out, without contacting Discord.
//
// The card itself is built by src/case-card.js; this script only walks the
// produced payload and renders the lines in reading order, so what is checked
// here is what the bot sends. Run it after changing the layout:
//
//   node scripts/preview-case-card.js

const { caseMessage, caseId } = require('../src/case-card');

const AT = Date.UTC(2026, 10, 29, 1, 45); // Sunday, November 29, 2026 1:45 AM

function render(payload) {
  const lines = [];
  const walk = node => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 9) {
      const url = node.accessory?.media?.url;
      for (const child of node.components || []) walk(child);
      if (url) lines.push(`   [avatar] ${url}`);
      return;
    }
    if (node.type === 10) { lines.push(node.content); return; }
    if (node.type === 14) { lines.push('─'.repeat(54)); return; }
    for (const child of node.components || []) walk(child);
  };
  for (const component of payload.components) walk(component);
  return lines.join('\n');
}

const blocked = caseMessage({
  title: 'Commands Blocked',
  tone: 'warn',
  user: { name: 'bozinga.', id: '1193246278507839592' },
  avatarUrl: 'https://cdn.discordapp.com/avatars/1193246278507839592/…png',
  caseId: caseId({ userId: '1193246278507839592', reason: 'flood', at: AT, strike: 1, action: 'blocked' }),
  date: AT,
  reason: { title: 'Reason', body: 'command flooding' },
  note: {
    title: 'Note',
    body: 'Strike 1 of 3.\nCommand access blocked for 5m.\nAn administrator can lift this with `.guard reset @member`.',
  },
  id: '1193246278507839592',
  footer: 'Lunaris',
});

const staff = caseMessage({
  title: 'User Banned',
  tone: 'fail',
  user: { name: 'bozinga.', id: '1193246278507839592' },
  avatarUrl: 'https://cdn.discordapp.com/avatars/1193246278507839592/…png',
  caseId: caseId({ userId: '1193246278507839592', reason: 'flood', at: AT, strike: 3, action: 'permanent' }),
  moderator: 'Lunaris',
  date: AT,
  reason: { title: 'Reason', body: 'command flooding' },
  note: { title: 'Note', body: 'Strike 3 of 3.\nCommand access blocked permanently until `.guard reset`.' },
  id: '1193246278507839592',
  footer: 'Lunaris',
});

const ban = caseMessage({
  title: 'User Banned',
  tone: 'fail',
  user: { name: 'bozinga.', id: '1193246278507839592' },
  avatarUrl: 'https://cdn.discordapp.com/avatars/1193246278507839592/…png',
  caseId: caseId({ userId: '1193246278507839592', reason: 'ban', at: AT, strike: 0, action: 'apply' }),
  moderator: 'Lunaris',
  date: AT,
  extraRows: [{ label: 'Expires', value: '<t:17960000000:F>' }],
  reason: { title: 'Reason', body: 'Bot ban issued with `.ban`.' },
  note: {
    title: 'Note',
    body: 'Bot ban granted to user 1193246278507839592 until <t:17960000000:F>.\nLift it with `.unban @member`.',
  },
  id: '1193246278507839592',
  footer: 'Lunaris',
});

console.log('.ban reply (same card, expiry row):\n');
console.log(render(ban));
console.log('\nblocked account sees:\n');
console.log(render(blocked));
console.log('\nstaff-log sees:\n');
console.log(render(staff));
