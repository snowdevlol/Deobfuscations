'use strict';

// The case card.
//
// One layout for every enforcement action the bot takes or reports: a heading,
// who it is about, the case facts as bullet rows, the reason and the note as
// quoted blocks, the id, a divider and the bot's name. It is the same shape the
// moderation tools people already read use, so a strike notice looks like a
// case rather than like a sentence that fell out of the code.
//
// Everything here is a pure function of its arguments: the id is derived from
// the action, and the date is formatted from an explicit timestamp, so a card
// can be rebuilt and compared in a test.

const crypto = require('node:crypto');
const {
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  SectionBuilder,
  ThumbnailBuilder,
  MessageFlags,
  escapeMarkdown,
} = require('discord.js');

const { icon } = require('./icons');

const MAX_TEXT = 3900;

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

/** `• **Case** `B-1`` — the bullet rows in the card. */
function bullet(labelText, value) {
  return `• **${labelText}** ${value}`;
}

/** A titled quoted block: the bar on the left is the quote marker. */
function block(titleText, body) {
  const lines = String(body || '').split('\n');
  return [`**${titleText}**`, ...lines.map((line) => (line ? `> ${line}` : '>'))].join('\n');
}

function bound(text) {
  const value = String(text || '');
  return value.length > MAX_TEXT ? `${value.slice(0, MAX_TEXT - 1)}…` : value;
}

/**
 * Build a case card.
 *
 * @param {object} card
 * @param {string} card.title heading, without the icon
 * @param {'done'|'warn'|'fail'} [card.tone] which icon slot the pack should use
 * @param {{name:string,id:string}} card.user the account the case is about
 * @param {string} [card.avatarUrl] thumbnail for the user row
 * @param {string} [card.caseId] id shown in the Case row
 * @param {string} [card.moderator] who took the action, already display-ready
 * @param {number|string} [card.date] timestamp or preformatted date
 * @param {{title:string,body:string}} card.reason
 * @param {{title:string,body:string}} [card.note]
 * @param {string} [card.id] the id line at the bottom
 * @param {string} [card.footer] the small brand line under the divider
 * @returns {object[]} components, ready for a Components V2 payload
 */
function buildCaseCard(card) {
  const {
    title, tone = 'warn', user = {}, avatarUrl, caseId: id, moderator,
    date, reason = {}, note, id: reference, footer, extraRows,
  } = card || {};

  const heading = icon(tone) ? `${icon(tone)} ${title}` : String(title || 'Case');
  const name = escapeMarkdown(String(user.name || 'unknown'));
  const userLine = `**User:** ${name}${user.id ? ` (${`\`${String(user.id)}\``})` : ''}`;

  const facts = [];
  if (id) facts.push(bullet('Case', `\`${id}\``));
  if (moderator) facts.push(bullet('Moderator', escapeMarkdown(String(moderator))));
  if (date) facts.push(bullet('Date', typeof date === 'number' ? formatCaseDate(date) : String(date)));
  // Extra facts (an expiry, a duration) come after the fixed rows so the three
  // every card carries keep their position.
  for (const row of Array.isArray(extraRows) ? extraRows : []) {
    if (row?.label && row?.value != null) facts.push(bullet(String(row.label), String(row.value)));
  }

  const parts = [`## ${heading}`, userLine];
  if (facts.length) parts.push(facts.join('\n'));
  parts.push('', block(reason.title || 'Reason', reason.body || 'No reason provided'));
  if (note) parts.push('', block(note.title || 'Note', note.body || '—'));
  if (reference) parts.push('', `ID: \`${String(reference)}\``);

  const container = new ContainerBuilder();
  // The user row carries the avatar the way the card in the reference layout
  // does; without an avatar the same text is a plain display.
  const header = new TextDisplayBuilder().setContent(bound(parts.slice(0, 2).join('\n')));
  if (avatarUrl) {
    container.addSectionComponents(
      new SectionBuilder().addTextDisplayComponents(header)
        .setThumbnailAccessory(new ThumbnailBuilder().setURL(String(avatarUrl)))
    );
  } else {
    container.addTextDisplayComponents(header);
  }
  if (parts.length > 2) {
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(bound(parts.slice(2).join('\n'))));
  }
  container.addSeparatorComponents(
    new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true)
  );
  if (footer) container.addTextDisplayComponents(new TextDisplayBuilder().setContent(bound(`-# ${footer}`)));
  return [container];
}

/** A Components V2 payload holding one case card. */
function caseMessage(card, { ephemeral = false } = {}) {
  return {
    components: buildCaseCard(card).map((component) => component.toJSON ? component.toJSON() : component),
    flags: MessageFlags.IsComponentsV2 | (ephemeral ? MessageFlags.Ephemeral : 0),
    allowedMentions: { parse: [] },
  };
}

module.exports = { buildCaseCard, caseMessage, caseId, formatCaseDate, bullet, block };
