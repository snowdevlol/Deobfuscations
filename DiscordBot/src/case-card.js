'use strict';

// The case card: one enforcement message, laid out by the shared shell.
//
// `src/card.js` owns the order (heading, subject, facts, blocks, id, divider,
// brand); this module only supplies the content of a moderation record, the
// same way the result and detection builders supply theirs.

const crypto = require('node:crypto');

const {
  card, cardMessage, fact, block, subjectLine, bound,
} = require('./card');

/** A stable, short case id. The same action always produces the same id. */
function caseId({ userId = '', reason = '', at = 0, strike = 0, action = '' } = {}) {
  const digest = crypto.createHash('sha256')
    .update(`${userId}|${reason}|${Math.trunc(Number(at) || 0)}|${strike}|${action}`)
    .digest('hex');
  return `B-${digest.slice(0, 12)}`;
}

// Fixed to a readable English form because the rest of the bot's copy is
// English; the zone is explicit so a container does not drift with the host.
const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'UTC',
});

function formatCaseDate(at) {
  const value = Number(at);
  if (!Number.isFinite(value) || value <= 0) return '—';
  const parts = Object.fromEntries(DATE_FORMAT.formatToParts(new Date(value)).map((part) => [part.type, part.value]));
  const hour = String(Number(parts.hour) || 12);
  const period = String(parts.dayPeriod || '').toUpperCase();
  return `${parts.weekday}, ${parts.month} ${parts.day}, ${parts.year} ${hour}:${parts.minute}${period ? ` ${period}` : ''}`;
}

/** `• **Case** `B-1`` — re-exported so callers keep one vocabulary. */
const bullet = fact;

/**
 * Build a case card.
 *
 * @param {object} record
 * @param {string} record.title heading, without the icon
 * @param {'done'|'warn'|'fail'} [record.tone] which icon slot the pack should use
 * @param {{name:string,id:string}} record.user the account the case is about
 * @param {string} [record.avatarUrl] thumbnail for the user row
 * @param {string} [record.caseId] id shown in the Case row
 * @param {string} [record.moderator] who took the action, already display-ready
 * @param {number|string} [record.date] timestamp or preformatted date
 * @param {{title:string,body:string}} record.reason
 * @param {{title:string,body:string}} [record.note]
 * @param {{label:string,value:string}[]} [record.extraRows]
 * @param {string} [record.id] the id line at the bottom
 * @param {string} [record.footer] the brand line under the divider
 * @returns {object[]} components, ready for a Components V2 payload
 */
function buildCaseCard(record) {
  const {
    title, tone = 'warn', user = {}, avatarUrl, caseId: id, moderator,
    date, reason = {}, note, id: reference, footer, extraRows,
  } = record || {};

  const facts = [];
  if (id) facts.push(fact('Case', `\`${id}\``));
  if (moderator) facts.push(fact('Moderator', String(moderator)));
  if (date) facts.push(fact('Date', typeof date === 'number' ? formatCaseDate(date) : String(date)));
  // Extra facts (an expiry, a duration) come after the fixed rows so the three
  // every card carries keep their position.
  for (const row of Array.isArray(extraRows) ? extraRows : []) {
    if (row?.label && row?.value != null) facts.push(fact(String(row.label), String(row.value)));
  }

  const blocks = [];
  if (reason.title || reason.body) {
    blocks.push(block(reason.title || 'Reason', bound(reason.body || 'No reason provided')));
  }
  if (note) blocks.push(block(note.title || 'Note', bound(note.body || '—')));

  return [card({
    title: title || 'Case',
    tone,
    subject: subjectLine('User', user.name, user.id),
    avatarUrl,
    facts,
    blocks,
    id: reference,
    footer,
  })];
}

/** A Components V2 payload holding one case card. */
function caseMessage(record, options = {}) {
  return cardMessage(buildCaseCard(record), options);
}

module.exports = {
  buildCaseCard, caseMessage, caseId, formatCaseDate, bullet, block,
};
