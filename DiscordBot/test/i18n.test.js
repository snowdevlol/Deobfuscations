'use strict';

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const { t, isSupportedLanguage, DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES } = require('../src/i18n');

test('supports English only', () => { assert.deepEqual([...SUPPORTED_LANGUAGES], ['en']); });

test('default language is en', () => {
  assert.equal(DEFAULT_LANGUAGE, 'en');
});

test('isSupportedLanguage returns true for supported codes', () => {
  assert.equal(isSupportedLanguage('en'), true);
  assert.equal(isSupportedLanguage('ar'), false);
  assert.equal(isSupportedLanguage('rs'), false);
  assert.equal(isSupportedLanguage('xx'), false);
  assert.equal(isSupportedLanguage(''), false);
});

test('t returns English by default', () => {
  assert.equal(t('lang_set'), 'Language set to English.');
});

test('legacy language codes fall back to English', () => {
  for (const lang of ['ar', 'rs']) assert.equal(t('lang_set', lang), 'Language set to English.');
});

test('t falls back to English for unknown language', () => {
  assert.equal(t('lang_set', 'xx'), 'Language set to English.');
});

test('t replaces {param} placeholders', () => {
  const msg = t('err_file_too_large', 'en', { max: 4194304 });
  assert.match(msg, /4194304/);
});

test('all three languages have all required keys', () => {
  const requiredKeys = [
    'lang_set', 'lang_invalid',
    'help_title', 'help_description', 'help_category_language', 'help_category_deobfuscation',
    'help_cmd_leg', 'help_cmd_deobf', 'help_cmd_clyd', 'help_cmd_ms2', 'help_cmd_msc',
    'help_cmd_ms3', 'help_cmd_rbx', 'help_cmd_dump', 'status_dump_note', 'status_dump_note_runtime',
    'help_file_input', 'help_supported_languages', 'help_default_language',
    'status_received', 'status_processing', 'status_complete', 'status_failed',
    'status_engine', 'status_filename', 'status_duration', 'status_output',
    'err_missing_attachment', 'err_unsupported_extension', 'err_empty_file',
    'err_file_too_large', 'err_invalid_utf8', 'err_download_failed',
    'err_engine_unavailable', 'err_unsupported_format', 'err_deobfuscation_failed',
    'err_timeout', 'err_internal_error', 'err_dumper_unavailable', 'err_dumper_empty',
    'err_clayde_unrecognized', 'err_clayde_failed', 'err_clayde_detail', 'err_no_output',
    'err_moonsec_decompile_failed',
    'err_moonsec_v2_failed', 'err_engine_exit',
    'cooldown', 'not_allowed_guild', 'not_allowed_user',
  ];
  for (const lang of ['en', 'ar', 'rs']) {
    for (const key of requiredKeys) {
      assert.ok(
        t(key, lang) !== key,
        `Missing translation key "${key}" in language "${lang}"`
      );
    }
  }
});

test('Clyde detail template keeps its {detail} placeholder in every language', () => {
  for (const lang of ['en', 'ar', 'rs']) {
    assert.match(t('err_clayde_detail', lang), /\{detail\}/, `placeholder lost in ${lang}`);
  }
});

test('command names and technical terms are preserved (not translated)', () => {
  // Command names should appear as-is in all languages
  for (const lang of ['en', 'ar', 'rs']) {
    const legCmd = t('help_cmd_leg', lang);
    assert.match(legCmd, /\.leg/);
    const deobfCmd = t('help_cmd_deobf', lang);
    assert.match(deobfCmd, /\.deobf/);
    const clydCmd = t('help_cmd_clyd', lang);
    assert.match(clydCmd, /\.clyd/);
  }
});

test('every get_ error key the router can ask for exists', () => {
  // The catch block builds `get_<code>` dynamically, so a missing key would be
  // shown to the user as a raw __key__ placeholder instead of a message.
  for (const code of ['GET_UNSAFE_URL', 'GET_TOO_LARGE', 'GET_TIMEOUT', 'GET_REDIRECTS', 'GET_REFUSED', 'GET_NO_SCRIPT', 'GET_BLOCKED', 'GET_DECOY']) {
    const text = t(`get_${code.toLowerCase()}`, 'en');
    assert.doesNotMatch(text, /^__/, code);
    assert.ok(text.length > 10, code);
  }
  for (const key of ['get_profile', 'get_profile_json']) {
    const text = t(key, 'en', { profile: 'roblox-session' });
    assert.match(text, /roblox-session/, key);
    assert.doesNotMatch(text, /^__/, key);
  }
});

test('a message key is defined once, so an edit cannot be shadowed by a stale copy', () => {
  const text = fs.readFileSync(path.join(__dirname, '..', 'src', 'i18n.js'), 'utf8');
  const keys = [...text.matchAll(/^ {4}([a-z0-9_]+): /gm)].map(match => match[1]);
  const seen = new Map();
  for (const key of keys) seen.set(key, (seen.get(key) || 0) + 1);
  assert.deepEqual([...seen].filter(([, count]) => count > 1), []);
});
