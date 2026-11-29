'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { t } = require('../src/i18n');
const { parseCommand, TOOLS } = require('../src/commands');
const { buildHelpContainer, buildSupportContainer } = require('../src/components');
const { handleMessage } = require('../src/index');

const content = container => container.toJSON().components.map(c => c.content || '').join('\n');
/** The help is paginated; every command is guaranteed to appear on some page. */
const helpText = (lang) => {
  const pages = [];
  for (let index = 0; index < 12; index += 1) {
    const page = buildHelpContainer(lang, t, index);
    const text = content(page[0]);
    if (pages.includes(text)) break;
    pages.push(text);
  }
  return pages.join('\n');
};

test('.help lists all tool commands and .support separates detection from deobfuscation', () => {
  assert.equal(parseCommand('.support').kind, 'support');
  assert.equal(parseCommand('.SUPPORT').kind, 'support');
  assert.equal(parseCommand('.supporting'), null);
  assert.equal(parseCommand('.ib1'), null);
  assert.equal(TOOLS['.ib1'], undefined);
  for (const lang of ['en', 'ar', 'rs']) {
    const help = helpText(lang);
    const support = content(buildSupportContainer(lang, t)[0]);
    for (const command of Object.keys(TOOLS)) assert.ok(help.includes(command), `${lang} ${command}`);
    assert.ok(help.includes('.support'));
    assert.ok(help.includes('.help'));
    for (const family of ['Hercules', 'MoonVeil', 'Clyde', 'MoonSec', 'PSU']) assert.ok(support.includes(family));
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
    // `.help` opens on its first page; `.format` lives further in, so the first
    // page is checked for a command it must carry.
    assert.match(JSON.stringify(replies[0].components), command === '.support' ? /MoonVeil/ : /\.deobf/);
  }
});

test('informational command does not downgrade if components are unavailable', async () => {
  let count = 0;
  await assert.rejects(handleMessage({ content: '.support', author: { id: 'support-fallback', bot: false }, guildId: '1562196937506295928',
    reply: async value => { count++; assert.ok(value.flags & (1 << 15)); assert.equal(value.content, undefined); throw new Error('components unsupported'); } }), /components unsupported/);
  assert.equal(count,1);
});
