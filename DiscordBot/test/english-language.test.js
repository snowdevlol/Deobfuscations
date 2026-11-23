'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {handleMessage} = require('../src/index');

test('legacy language commands respond in English and cannot switch languages', async () => {
  for (const cmd of ['.leg ar', '.leg rs', '.leg xx', '.leg']) {
    const replies = [];
    await handleMessage({content:cmd, guildId:'1562196937506295928', author:{id:'language-test',bot:false},
      reply:async payload => {replies.push(payload); return {};}});
    assert.equal(replies.length, 1);
    const text = JSON.stringify(replies[0].components);
    assert.match(text, /English is the only supported language/);
    assert.doesNotMatch(text, /[\u0600-\u06ff]/);
  }
});
