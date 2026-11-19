'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { t } = require('../src/i18n');
const {
  IS_COMPONENTS_V2,
  buildProcessingContainer,
  buildResultContainer,
  buildErrorContainer,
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

test('buildProcessingContainer uses Arabic for ar language', () => {
  const containers = buildProcessingContainer('Clyde V2', 'سكربت.lua', 'ar', t);
  const json = containers[0].toJSON();
  // Find text display content
  let content = '';
  for (const comp of json.components) {
    if (comp.type === 10) content += comp.content || ''; // TextDisplay
  }
  assert.match(content, /[\u0600-\u06FF]/); // Arabic script
});

test('obfuscator selection renders ten supported engine buttons in two rows', () => {
  const json = buildObfuscatorSelectionContainer({ status: 'unknown', candidates: [] }, 'ar', t, 'token').at(0).toJSON();
  const rows = json.components.filter(component => component.type === 1);
  const buttons = rows.flatMap(row => row.components || []);
  assert.equal(rows.length, 2);
  assert.equal(buttons.length, 10);
  assert.ok(buttons.every(button => !/luraph15|ironbrew1/.test(button.custom_id)));
  assert.ok(buttons.every(button => button.custom_id.startsWith('deobf-select:token:')));
  assert.deepEqual(new Set(buttons.map(button => button.style)), new Set([1, 2, 3, 4]));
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
  assert.match(content, /[\u0600-\u06FF]/); // Arabic script
  assert.match(content, /اللغة/); // "Language" in Arabic
  assert.match(content, /إزالة التشويش/); // "Deobfuscation" in Arabic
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
  assert.match(content, /[\u0600-\u06FF]/);
  assert.match(content, /العربية/);
});

test('buildLanguageInvalidContainer shows invalid code message', () => {
  const containers = buildLanguageInvalidContainer('en', t);
  const json = containers[0].toJSON();
  assert.equal(json.type, 17);
  let content = '';
  for (const comp of json.components) {
    if (comp.type === 10) content += comp.content || '';
  }
  assert.match(content, /Invalid language/);
});
