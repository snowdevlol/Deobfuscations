'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { t } = require('../src/i18n');
const { parseCommand, TOOLS } = require('../src/commands');
const { buildHelpContainer, buildSupportContainer } = require('../src/components');
const { handleMessage } = require('../src/index');

const content = container => container.toJSON().components.map(c => c.content || '').join('\n');

test('.help lists all tool commands and .support separates detection from deobfuscation', () => {
  assert.equal(parseCommand('.support').kind, 'support');
  assert.equal(parseCommand('.SUPPORT').kind, 'support');
  assert.equal(parseCommand('.supporting'), null);
  assert.equal(parseCommand('.lph').tool.key, 'luraph15');
  assert.equal(parseCommand('.ib1'), null);
  assert.equal(TOOLS['.lph'].key, 'luraph15');
  assert.equal(TOOLS['.ib1'], undefined);
  for (const lang of ['en', 'ar', 'rs']) {
    const help = content(buildHelpContainer(lang, t)[0]);
    const support = content(buildSupportContainer(lang, t)[0]);
    for (const command of Object.keys(TOOLS)) assert.ok(help.includes(command), `${lang} ${command}`);
    assert.ok(help.includes('.support'));
    assert.ok(help.includes('.help'));
    for (const family of ['Hercules', 'MoonVeil', 'Luraph', 'Clyde', 'MoonSec', 'PSU']) assert.ok(support.includes(family));
    assert.ok(support.includes(t('support_detect_title', lang)));
    assert.ok(support.includes(t('support_note', lang)));
  }
});

test('real message handler responds to .support and .help without input or engines', async () => {
  for (const command of ['.support', '.help']) {
    const replies = [];
    await handleMessage({ content: command, author: { id: `support-${command}`, bot: false }, guildId: '1562196937506295928',
      reply: async value => { replies.push(value); return {}; } });
    assert.equal(replies.length, 1);
    assert.ok(replies[0].components);
    assert.deepEqual(replies[0].allowedMentions, { parse: [] });
    assert.match(JSON.stringify(replies[0].components), command === '.support' ? /MoonVeil/ : /\.format/);
  }
});

test('informational command does not downgrade if components are unavailable', async () => {
  let count = 0;
  await assert.rejects(handleMessage({ content: '.support', author: { id: 'support-fallback', bot: false }, guildId: '1562196937506295928',
    reply: async value => { count++; assert.ok(value.flags & (1 << 15)); assert.equal(value.content, undefined); throw new Error('components unsupported'); } }), /components unsupported/);
  assert.equal(count,1);
});
