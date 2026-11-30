'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { t } = require('../src/i18n');
const {
  IS_COMPONENTS_V2,
  buildProcessingContainer,
  buildResultContainer,
  buildErrorContainer,
  buildDetectionContainer,
  buildObfuscatorSelectionContainer,
  buildHelpContainer,
  buildLanguageConfirmationContainer,
  buildLanguageInvalidContainer,
} = require('../src/components');

test('IS_COMPONENTS_V2 flag is true', () => {
  assert.equal(IS_COMPONENTS_V2, true);
});

test('buildProcessingContainer returns Container type 17', () => {
  const containers = buildProcessingContainer('Clyde V2', 'script.lua', 'en', t);
  assert.equal(containers.length, 1);
  const json = containers[0].toJSON();
  assert.equal(json.type, 17); // Container
  assert.ok(Array.isArray(json.components));
  assert.ok(json.components.length > 0);
});

test('buildProcessingContainer falls back to English for legacy language', () => {
  const containers = buildProcessingContainer('Clyde V2', 'script.lua', 'ar', t);
  const json = containers[0].toJSON();
  // Find text display content
  let content = '';
  for (const comp of json.components) {
    if (comp.type === 10) content += comp.content || ''; // TextDisplay
  }
  assert.doesNotMatch(content, /[\u0600-\u06FF]/);
});

test('selection groups the engines, keeps one style, and disables the suggestion when unknown', () => {
  const json = buildObfuscatorSelectionContainer({ status: 'unknown', candidates: [] }, 'ar', t, 'token', 'hercules').at(0).toJSON();
  const noSuggestion = buildObfuscatorSelectionContainer({ status: 'unknown', candidates: [] }, 'ar', t, 'token', null).at(0).toJSON();
  const engines = (require('node:fs').readFileSync(
    require('node:path').join(__dirname, '..', 'src', 'components.js'), 'utf8')
    .match(/\['[a-z0-9]+', '[^']*'\]/g) || []).length;
  const rows = json.components.filter(component => component.type === 1);
  const list = rows.flatMap(row => row.components || []);
  assert.equal(list.length, engines + 1, 'every engine gets a button, plus the auto row');
  assert.ok(rows.every(row => row.components.length <= 5), 'no row exceeds five buttons');
  assert.ok(list.every(button => !button.custom_id.endsWith(':luraph15')));
  assert.ok(list.every(button => !/ironbrew1/.test(button.custom_id)));
  assert.ok(list.every(button => button.custom_id.startsWith('deobf-select:token:')));
  const auto = payload => payload.components.filter(component => component.type === 1)
    .flatMap(row => row.components || []).find(button => button.custom_id.endsWith(':auto'));
  assert.equal(auto(noSuggestion).disabled, true, 'nothing is suggested for unknown input');
  assert.equal(auto(json).disabled, false, 'the named engine fills the suggestion');
  for (const key of ['ironbrew2', 'azt', 'phs1xo', 'psu', 'goofy', 'exfuscator', 'eat', 'xhider', 'luraph', '25ms', 'snowveil', 'mnv', 'mnv2']) {
    assert.ok(list.some(button => button.custom_id.endsWith(`:${key}`)), key);
  }
  // One style for a choice and one for the suggestion: colour is a signal, and
  // only the engine the detection names is highlighted.
  assert.equal(list.find(button => button.custom_id.endsWith(':hercules')).style, 1);
  for (const button of list.filter(button => !button.custom_id.endsWith(':hercules') && !button.custom_id.endsWith(':auto'))) {
    assert.equal(button.style, 2, button.label);
  }
  assert.equal(list.find(button => button.custom_id.endsWith(':auto')).style, 1, 'the suggestion row is primary');
  // The groups are labelled in the card body instead of inside the buttons.
  const body = json.components.filter(component => component.type === 10).map(component => component.content).join('\n');
  for (const group of ['Lua VMs', 'Bytecode and payloads', 'Modern families']) assert.ok(body.includes(group), group);
});

test('detector presentation keeps candidate, confidence and warning compact', () => {
  const report = { status: 'identified', candidates: [{family: 'Hercules', confidence: 'medium', evidence: ['banner']}] };
  const json = buildDetectionContainer(report, 'en', t)[0].toJSON();
  const text = json.components.map(c => c.content || '').join('\n');
  assert.match(text, /^## /);
  // Icons come from the server's pack only: without a pack there is no glyph at
  // all, never a Unicode stand-in.
  assert.doesNotMatch(text, /\p{Extended_Pictographic}/u);
  assert.match(text, /Hercules/);
  assert.match(text, /confidence: medium/);
  assert.match(text, /does not mean/);
  const selection = buildObfuscatorSelectionContainer(report, 'en', t, 'token', 'hercules')[0].toJSON();
  assert.equal(selection.components.find(c => c.type === 1).components[0].disabled, false);
});

test('buildResultContainer includes engine, filename, duration', () => {
  const containers = buildResultContainer({
    success: true,
    engine: 'clyde',
    originalFilename: 'input.lua',
    outputFilename: 'input.deobfuscated.lua',
    durationMs: 1234,
  }, 'en', t);
  const json = containers[0].toJSON();
  assert.equal(json.type, 17);
  let content = '';
  for (const comp of json.components) {
    if (comp.type === 10) content += comp.content || '';
  }
  assert.match(content, /clyde/);
  assert.match(content, /input\.lua/);
  assert.match(content, /1234/);
});

test('buildResultContainer does not add a useless download button', () => {
  const containers = buildResultContainer({
    success: true,
    engine: 'clyde',
    originalFilename: 'input.lua',
    outputFilename: 'input.deobfuscated.lua',
    outputFilePath: '/tmp/output.lua',
    outputFileId: 'output.lua',
    durationMs: 500,
  }, 'en', t);
  const json = containers[0].toJSON();
  // The output is attached by sendResult; the container is informational.
  let hasActionRow = false;
  let hasButton = false;
  for (const comp of json.components) {
    if (comp.type === 1) hasActionRow = true; // ActionRow directly in Container
    if (comp.components) {
      for (const inner of comp.components) {
        if (inner.type === 2) hasButton = true; // Button inside ActionRow
      }
    }
  }
  assert.equal(hasActionRow, false);
  assert.equal(hasButton, false);
});

function errorContainerText(message, lang) {
  const containers = buildErrorContainer(message, lang, t);
  const json = containers[0].toJSON();
  assert.equal(json.type, 17);
  let content = '';
  for (const comp of json.components) {
    if (comp.type === 10) content += comp.content || '';
  }
  return content;
}

test('buildErrorContainer surfaces the real failure, not a generic internal error', () => {
  const content = errorContainerText('فشل فك تمويه Clyde: maxcore: alias discovery incomplete', 'en');
  assert.match(content, /فشل فك تمويه Clyde/);
  assert.match(content, /maxcore: alias discovery incomplete/);
  // The generic internal-error heading must not override an already localized,
  // user-safe engine failure.
  assert.equal(/internal error/i.test(content), false);
});

test('buildErrorContainer falls back to the localized generic message when empty', () => {
  const content = errorContainerText('', 'en');
  assert.match(content, /internal error/i);
});

test('buildHelpContainer has language and deobfuscation categories', () => {
  const containers = buildHelpContainer('en', t);
  const json = containers[0].toJSON();
  assert.equal(json.type, 17);
  let content = '';
  for (const comp of json.components) {
    if (comp.type === 10) content += comp.content || '';
  }
  assert.match(content, /Language/);
  assert.match(content, /Deobfuscation/);
  assert.match(content, /\.leg/);
  assert.match(content, /\.deobf/);
});

test('buildHelpContainer Arabic version', () => {
  const containers = buildHelpContainer('ar', t);
  const json = containers[0].toJSON();
  let content = '';
  for (const comp of json.components) {
    if (comp.type === 10) content += comp.content || '';
  }
  assert.doesNotMatch(content, /[\u0600-\u06FF]/);
  assert.match(content, /Language/);
  assert.match(content, /Deobfuscation/);
});

test('buildLanguageConfirmationContainer confirms in selected language', () => {
  const en = buildLanguageConfirmationContainer('en', t, 'en');
  let content = '';
  for (const comp of en[0].toJSON().components) {
    if (comp.type === 10) content += comp.content || '';
  }
  assert.match(content, /Language set to English/);

  const ar = buildLanguageConfirmationContainer('ar', t, 'ar');
  content = '';
  for (const comp of ar[0].toJSON().components) {
    if (comp.type === 10) content += comp.content || '';
  }
  assert.doesNotMatch(content, /[\u0600-\u06FF]/);
  assert.match(content, /English/);
});

test('buildLanguageInvalidContainer shows invalid code message', () => {
  const containers = buildLanguageInvalidContainer('en', t);
  const json = containers[0].toJSON();
  assert.equal(json.type, 17);
  let content = '';
  for (const comp of json.components) {
    if (comp.type === 10) content += comp.content || '';
  }
  assert.match(content, /only supported language/);
});

test('detection retains all evidence and conflict candidates in bounded text displays', () => {
  const candidates = Array.from({length: 12}, (_, i) => ({family:`Family${i}`, confidence:'low', evidence:['banner', 'wrapper', 'shape']}));
  const json = buildDetectionContainer({status:'conflict', candidates}, 'en', t)[0].toJSON();
  const text = json.components.map(c => c.content || '').join('\n');
  assert.match(text, /conflict/i);
  assert.match(text, /Family11/);
  // Every piece of evidence survives: the verdict is one fact row, then three
  // bullets per candidate.
  assert.equal((text.match(/• /g) || []).length, 37);
  for (let index = 0; index < 12; index += 1) assert.match(text, new RegExp(`Family${index}`));
  assert.ok(json.components.every(c => (c.content || '').length <= 4000));
});
test('result cards bound long notes and reference their attachments',()=>{
  const {buildResultContainer}=require('../src/components');const {t}=require('../src/i18n');
  const card=buildResultContainer({success:true,engine:'format',originalFilename:'x.lua',durationMs:1,note:'x'.repeat(5000)},'en',t,['result.lua'])[0].toJSON();
  // A long note is split across displays at line boundaries instead of being
  // cut: every display stays under the limit and nothing is dropped.
  const texts=card.components.filter(c=>c.type===10).map(c=>c.content);
  assert.ok(texts.every(text=>text.length<=3900));
  assert.ok(texts.join('').length>=5000);
  assert.ok(card.components.some(c=>c.type===13&&c.file.url==='attachment://result.lua'));
});

test('LuaObfuscator partial analysis uses a Components V2 warning, not a source success',()=>{
  const json=buildResultContainer({success:false,partialAnalysis:true,partialKind:'luaobfuscator-analysis',engine:'luaobfuscator',originalFilename:'x.lua',durationMs:1,note:'No program recovered.'},'en',t,['x.analysis.txt'])[0].toJSON();
  assert.equal(json.type,17);
  const content=json.components.map(c=>c.content||'').join('\n');
  assert.match(content,/Static analysis only — no decompiled program/);
  assert.match(content,/No program recovered/);
  assert.ok(json.components.some(c=>c.type===13));
});

test('untrusted filenames cannot add lines or bidi controls to bot status', () => {
  const filename = 'file.lua\n# Larp skid\u202e' + 'x'.repeat(300);
  const processing = buildProcessingContainer('dump', filename, 'en', t)[0].toJSON();
  const result = buildResultContainer({success:true, engine:'dump', originalFilename:filename, durationMs:1}, 'en', t)[0].toJSON();
  for (const card of [processing,result]) {
    const text = JSON.stringify(card);
    assert.doesNotMatch(text, /\\n# Larp/);
    assert.doesNotMatch(text, /\u202e/);
    assert.ok(text.length < 1500);
  }
});

test('help is paginated instead of truncated, and every page fits', () => {
  const pages = [];
  for (let index = 0; index < 12; index += 1) {
    const json = buildHelpContainer('en', t, index).at(0).toJSON();
    const text = json.components.filter((component) => component.type === 10)
      .map((component) => component.content || '').join('\n');
    if (pages.some((seen) => seen.text === text)) break;
    pages.push({ text, json });
  }
  assert.ok(pages.length > 1, 'the command list does not fit one message');
  for (const page of pages) {
    assert.ok(page.text.length <= 4000, `page is ${page.text.length} characters`);
    assert.doesNotMatch(page.text, /help_category_|help_cmd_/, 'no raw translation key is shown');
  }
  // Navigation is present and bounded on both ends.
  const first = pages[0].json.components.find((component) => component.type === 1).components;
  assert.equal(first.find((button) => button.label === '‹ Prev').disabled, true);
  assert.equal(first.find((button) => button.label === 'Next ›').disabled, false);
  const last = pages.at(-1).json.components.find((component) => component.type === 1).components;
  assert.equal(last.find((button) => button.label === 'Next ›').disabled, true);
  // Every command still appears somewhere.
  const { TOOLS } = require('../src/commands');
  const joined = pages.map((page) => page.text).join('\n');
  for (const command of Object.keys(TOOLS)) assert.ok(joined.includes(command), command);
});

test('no container carries an accent colour', () => {
  const containers = [
    ...buildResultContainer({ success: true, engine: 'clyde', originalFilename: 'a.lua', durationMs: 5 }, 'en', t),
    ...buildProcessingContainer('Clyde V2', 'a.lua', 'en', t),
    ...buildErrorContainer('boom', 'en', t),
    ...buildDetectionContainer({ status: 'unknown', candidates: [] }, 'en', t),
    ...buildHelpContainer('en', t, 0),
  ];
  for (const container of containers) {
    assert.equal(container.toJSON().accent_color, undefined);
  }
});

test('the source carries no Unicode icons: a pack is the only icon source', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '../src');
  const pattern = /\p{Extended_Pictographic}/u;
  const offenders = [];
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.js')) continue;
    const lines = fs.readFileSync(path.join(dir, name), 'utf8').split('\n');
    lines.forEach((line, index) => {
      // Arrows and box drawing are typography, not icons, and the ampersand-free
      // check below only fires on real pictographs.
      if (pattern.test(line)) offenders.push(`${name}:${index + 1}: ${line.trim().slice(0, 80)}`);
    });
  }
  assert.deepEqual(offenders, []);
});

test('a confidence of "high" is worded, not printed as an i18n key', () => {
  const report = { status: 'identified', candidates: [{ family: 'Luraph', confidence: 'high', evidence: ['banner'] }] };
  const text = buildDetectionContainer(report, 'en', t)[0].toJSON().components.map((c) => c.content || '').join('\n');
  assert.match(text, /confidence: high/);
  assert.doesNotMatch(text, /detect_high/);
});
