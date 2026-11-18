'use strict';
// Pin and parse only: never evaluate or execute the supplied sample.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const luaparse = require('luaparse');

test('pinned 2142 wrapper shows zero-string and SETTABLE A-field behavior', { skip: !process.env.HERCULES_2142_SAMPLE }, () => {
  const bytes = fs.readFileSync(process.env.HERCULES_2142_SAMPLE);
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), 'e931ad2b9f3c390c1b71c5852c79ecf3791ee16966622f6bb33b9a3e0a55193f');
  const source = bytes.toString('utf8');
  const tree = luaparse.parse(source, { luaVersion: '5.1', ranges: true });
  const nodes = [];
  function walk(n) {
    if (!n || typeof n !== 'object') return;
    if (n.type) nodes.push(n);
    for (const [key, value] of Object.entries(n)) if (key !== 'range' && typeof value === 'object') {
      if (Array.isArray(value)) value.forEach(walk); else walk(value);
    }
  }
  walk(tree);
  assert.ok(nodes.some(n => n.type === 'AssignmentStatement' && n.variables.some((v, i) => v.name === 'nLBHvtBU' && n.init[i]?.type === 'NumericLiteral' && n.init[i].value === 0)));
  const rendered = nodes.filter(n => n.type === 'IfStatement').map(n => source.slice(...n.range));
  assert.ok(rendered.includes('if(LXsfkhfT==nLBHvtBU)then return end'));
  assert.ok(rendered.some(s => s === 'if LgihWaOBqz.s then LgihWaOBqz.A=HtTMUpKdcn.D[LgihWaOBqz.aFfdMnFHKoD-256]end'));
  assert.ok(rendered.some(s => s.startsWith('if(S==1)then') && s.includes('elseif(S==9)then local BxAaJhPjK,m if sFoGDyQftSL.s then BxAaJhPjK=sFoGDyQftSL.A') && s.includes('LDOhyxXf[sFoGDyQftSL.A][BxAaJhPjK]=m')));
});
