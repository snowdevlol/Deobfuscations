'use strict';

// The log channel is what a human watches, so it uses the same card shell as every
// reply: a heading, the actor, the ids, the content quoted, and the brand line. No
// colour, no embed, and only the server's own emojis.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { eventCard, messageEvent } = require('../src/event-log');
const { measureV2 } = require('../src/card');
const icons = require('../src/icons');

function textsOf(payload) {
  const out = [];
  const walk = node => {
    if (!node) return;
    if (node.type === 10) out.push(String(node.content ?? ''));
    (node.components || []).forEach(walk);
  };
  walk(payload.components[0]);
  return out;
}

function withIconMap(map) {
  const file = path.join(os.tmpdir(), `logicons-${process.pid}-${Math.random().toString(16).slice(2)}.json`);
  fs.writeFileSync(file, JSON.stringify(map));
  const saved = process.env.EMOJI_MAP;
  process.env.EMOJI_MAP = file;
  icons.resetCache();
  return () => {
    if (saved === undefined) delete process.env.EMOJI_MAP; else process.env.EMOJI_MAP = saved;
    icons.resetCache();
    fs.rmSync(file, { force: true });
  };
}

const deletion = () => messageEvent('message_delete', {
  id: 'm3', guildId: 'g', channelId: 'c', content: 'deleted file',
  author: { id: 'u3', username: 'actor' },
  attachments: [{ name: 'out.lua', size: 10, contentType: 'text/plain', url: 'https://cdn/y' }],
});

test('a logged deletion is a Components V2 card, not a code block and not an embed', () => {
  const payload = eventCard(deletion());
  assert.equal(payload.flags, 1 << 15);
  assert.equal(payload.content, undefined);
  assert.equal(payload.embeds, undefined);
  assert.deepEqual(payload.allowedMentions, { parse: [] });
  const container = payload.components[0];
  assert.equal(container.type, 17);
  assert.equal(container.accent_color, undefined, 'the log carries no colour');

  const texts = textsOf(payload);
  assert.equal(texts[0].split('\n')[0], '## Message deleted');
  assert.match(texts[0], /\*\*Author:\*\* actor \(`u3`\)/);
  const body = texts.find(text => text.includes('• **Channel**'));
  assert.match(body, /• \*\*Channel\*\* `c`/);
  assert.match(body, /• \*\*Message\*\* `m3`/);
  assert.match(body, /• \*\*Files\*\* 1/);
  assert.ok(texts.some(text => text.includes('**Content**') && text.includes('> deleted file')),
    'the content is quoted as a block');
  assert.ok(texts.some(text => text.includes('> out.lua (10 bytes) text/plain')));
  assert.match(texts.at(-1), /^-# Deobfuscations · \d{4}-\d{2}-\d{2}T/);
  assert.doesNotMatch(texts.join('\n'), /```/, 'no code fence wrapper');
});

test('the log heading uses the server emoji for its tone, and nothing when the pack lacks it', () => {
  const restore = withIconMap({ script: '111111111111111111', no: '222222222222222222', info: '333333333333333333' });
  try {
    const deleted = textsOf(eventCard(deletion()));
    assert.equal(deleted[0].split('\n')[0], '## <:script:111111111111111111> Message deleted');
    const bulk = textsOf(eventCard({ type: 'message_delete_bulk', messageId: 'm9', files: 0 }));
    assert.equal(bulk[0].split('\n')[0], '## <:no:222222222222222222> Messages deleted in bulk');
    const created = textsOf(eventCard({ type: 'message_create', messageId: 'm8', content: 'hello' }));
    assert.equal(created[0].split('\n')[0], '## <:info:333333333333333333> Message sent');
    assert.doesNotMatch(textsOf(eventCard(deletion())).join('\n'), /\p{Extended_Pictographic}/u);
  } finally { restore(); }
});

test('an edit shows both sides, and a create respects content logging being off', () => {
  const edit = messageEvent('message_update', { id: 'm1', author: { id: 'u' }, content: 'after' },
    { content: 'after', fields: { contentChanged: true, before: 'before' } });
  const texts = textsOf(eventCard(edit));
  assert.ok(texts.some(text => text.includes('**Content**') && text.includes('> after')));
  assert.ok(texts.some(text => text.includes('**Before**') && text.includes('> before')));

  const silent = eventCard({ type: 'message_create', messageId: 'm2', authorId: 'u', content: null });
  const silentText = textsOf(silent).join('\n');
  assert.doesNotMatch(silentText, /\*\*Content\*\*/);
  assert.match(silentText, /• \*\*Message\*\* `m2`/);
});

test('a bulk-truncation notice still fits the V2 limits and names the counts', () => {
  const payload = eventCard({ type: 'message_delete_bulk_truncated', logged: 40, total: 97 });
  const { nodes, text } = measureV2(payload.components);
  assert.ok(nodes <= 40 && text <= 4000);
  const joined = textsOf(payload).join('\n');
  assert.match(joined, /• \*\*Logged\*\* 40 of 97/);
  assert.match(joined, /Bulk delete truncated/);
});
