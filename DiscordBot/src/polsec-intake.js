'use strict';

// What a run needs before it can happen, checked before it happens.
//
// Two files decide whether a payload can be taken past its gate: the payload
// itself, and the answers a real client got for the requests it makes. Both are
// easy to get wrong in ways that only show up as a run that quietly does nothing —
// a payload that is really a copy of the report, an answer key that says
// `https://…` where the run asks for `http https://…`, a body saved as a number.
// This module says what is wrong instead of letting the run find out.
const fs = require('node:fs');
const path = require('node:path');

const MAX_PAYLOAD_BYTES = 4 * 1024 * 1024;
const MAX_ANSWER_BYTES = 256 * 1024;
const MAX_ANSWER_TOTAL = 2 * 1024 * 1024;

// The kinds the prelude asks about; a key that starts with one of these and a
// space is a key the run can match.
const KINDS = ['http', 'load', 'require', 'game', 'executor', 'mock'];

function checkPayload(file) {
  const problems = [];
  const notes = [];
  const target = path.resolve(file);
  const stat = fs.existsSync(target) ? fs.statSync(target) : null;
  if (!stat || !stat.isFile()) {
    return { ok: false, path: target, problems: ['the payload file does not exist'], notes };
  }
  if (!stat.size) problems.push('the payload file is empty');
  if (stat.size > MAX_PAYLOAD_BYTES) problems.push(`the payload is ${stat.size} bytes; the limit is ${MAX_PAYLOAD_BYTES}`);
  const buffer = fs.readFileSync(target);
  if (buffer.includes(0)) problems.push('the payload holds a zero byte: it is binary, not Luau text');
  let source = '';
  try { source = new TextDecoder('utf-8', { fatal: true }).decode(buffer); }
  catch { problems.push('the payload is not valid UTF-8 text'); }
  if (source) {
    if (/^-- Polsec \/ Fulcrum executed path/m.test(source)) {
      problems.push('this is a report this tool wrote (`-- Polsec / Fulcrum executed path`), not the payload it ran');
    }
    if (/^-- site \d+:/m.test(source) || /^-- \[s=\d+\]/m.test(source)) {
      problems.push('this is a lifted listing (`-- site …` / `-- [s=…]`), not the payload');
    }
    const lines = source.split('\n').filter(line => line.trim()).length;
    notes.push(`${stat.size} bytes, ${lines} non-empty line(s)`);
    if (lines < 50 && !problems.length) notes.push('a Fulcrum payload is usually one or two very long lines; a short file may be a wrapper around one');
  }
  return { ok: problems.length === 0, path: target, problems, notes, bytes: stat.size, source };
}

function checkAnswers(file) {
  const problems = [];
  const notes = [];
  const answers = {};
  if (!file) return { ok: true, answers, problems, notes: ['no answers file: every request will be reported unanswered'] };
  const target = path.resolve(file);
  if (!fs.existsSync(target)) return { ok: false, answers, problems: [`the answers file does not exist: ${file}`], notes };
  let text;
  try { text = fs.readFileSync(target, 'utf8'); }
  catch { return { ok: false, answers, problems: ['the answers file could not be read'], notes }; }
  let parsed;
  try { parsed = JSON.parse(text); }
  catch (error) { return { ok: false, answers, problems: [`the answers file is not JSON: ${String(error.message).slice(0, 120)}`], notes }; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, answers, problems: ['the answers file must be one JSON object, `{"kind key": "body"}`'], notes };
  }
  let total = 0;
  for (const [key, value] of Object.entries(parsed)) {
    if (typeof value === 'object' && value !== null) {
      problems.push(`"${key}": a body must be a string; an object here is skipped by the run (a captured binary body can be decoded to text first)`);
      continue;
    }
    if (value === null) { notes.push(`"${key}": still null — this is a placeholder, and the run will report the request unanswered`); continue; }
    if (typeof value !== 'string') {
      problems.push(`"${key}": the body is a ${typeof value}, not a string`);
      continue;
    }
    const space = key.indexOf(' ');
    if (space < 1) { problems.push(`"${key}": the key must be \`kind key\` — a kind, a space, then the request`); continue; }
    const kind = key.slice(0, space);
    if (!KINDS.includes(kind)) {
      problems.push(`"${key}": "${kind}" is not a kind this run asks about (${KINDS.join(', ')})`);
      continue;
    }
    const bytes = Buffer.byteLength(value, 'utf8');
    if (bytes > MAX_ANSWER_BYTES) { problems.push(`"${key}": ${bytes} bytes; one answer may be ${MAX_ANSWER_BYTES}`); continue; }
    total += bytes;
    if (total > MAX_ANSWER_TOTAL) { problems.push(`the answers total more than ${MAX_ANSWER_TOTAL} bytes`); break; }
    answers[key] = value;
  }
  notes.push(`${Object.keys(answers).length} answer(s), ${total} byte(s)`);
  return { ok: problems.length === 0, answers, problems, notes, path: target };
}

// The keys a run asked for and did not get, in the shape the file wants them.
function missingKeys(requests, answers) {
  return [...new Set(requests)].filter(key => !Object.prototype.hasOwnProperty.call(answers, key));
}

function skeleton(requests, answers) {
  const missing = missingKeys(requests, answers);
  if (!missing.length) return '';
  const lines = Object.entries(answers).map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)}`);
  for (const key of missing) lines.push(`  ${JSON.stringify(key)}: null`);
  return `{\n${lines.join(',\n')}\n}\n`;
}

module.exports = { checkPayload, checkAnswers, missingKeys, skeleton, KINDS };
