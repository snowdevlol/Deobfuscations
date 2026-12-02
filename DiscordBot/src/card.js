'use strict';

// The card shell.
//
// Every message the bot sends is a card with the same reading order, so a
// result, an error, a detection report and a moderation notice are the same
// shape to look at:
//
//   ## <icon> <title>        the one heading
//   **User:** …              the subject, optional, with its avatar
//   • **Label** value        facts, one per line
//   **Reason**               a titled block, quoted
//   > …
//   ID: `…`                  the reference, optional
//   ─────────────            a divider
//   -# <brand>               the small brand line
//
// Nothing here decides wording: a builder passes the strings it already
// localised, and the shell decides where they sit. That is what keeps the order
// fixed instead of re-invented in each builder.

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
const DEFAULT_BRAND = 'Deobfuscations';

let brand = null;

/** The bot's own name, shown under the divider. Set once at startup. */
function setCardBrand(name) {
  const value = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
  brand = value || null;
}

function cardBrand() {
  return brand || DEFAULT_BRAND;
}

function bound(text) {
  const value = String(text ?? '');
  return value.length > MAX_TEXT ? `${value.slice(0, MAX_TEXT - 1)}…` : value;
}

/** Split text into displays of at most MAX_TEXT, at line boundaries. */
function chunks(text) {
  const value = String(text ?? '');
  if (!value) return [];
  if (value.length <= MAX_TEXT) return [value];
  const out = [];
  let buffer = '';
  const flush = () => { if (buffer) { out.push(buffer); buffer = ''; } };
  for (const line of value.split('\n')) {
    // A single line longer than one display is cut, not dropped: the pieces
    // follow each other and still read in order.
    if (line.length > MAX_TEXT) {
      flush();
      for (let at = 0; at < line.length; at += MAX_TEXT) out.push(line.slice(at, at + MAX_TEXT));
      continue;
    }
    if (buffer.length + line.length + 1 > MAX_TEXT) flush();
    buffer = buffer ? `${buffer}\n${line}` : line;
  }
  flush();
  return out;
}

/** `## title`, with the pack icon in front when the pack covers that slot. */
function heading(title, tone) {
  const mark = tone ? icon(tone) : null;
  return mark ? `## ${mark} ${title}` : `## ${title}`;
}

/** `• **Case** `B-1`` — one fact per line, label bold, value as given. */
function fact(labelText, value) {
  return `• **${labelText}** ${value}`;
}

/** A titled quoted block: the bar on the left is the quote marker. */
function block(titleText, body) {
  const lines = String(body ?? '').split('\n');
  return [`**${titleText}**`, ...lines.map((line) => (line ? `> ${line}` : '>'))].join('\n');
}

/** The subject row: `**User:** name (`id`)`, markdown-safe. */
function subjectLine(labelText, name, id) {
  const safe = escapeMarkdown(String(name ?? 'unknown'));
  return `**${labelText}:** ${safe}${id ? ` (\`${String(id)}\`)` : ''}`;
}

/**
 * Build one card container.
 *
 * @param {object} options
 * @param {string} options.title heading text
 * @param {string} [options.tone] icon slot: done, warn, fail, busy, scan…
 * @param {string} [options.subject] prebuilt subject row (`subjectLine`)
 * @param {string} [options.avatarUrl] thumbnail for the subject row
 * @param {string} [options.lead] a line between the heading and the facts
 * @param {string[]} [options.facts] rows from `fact()`
 * @param {string[]} [options.blocks] blocks from `block()`
 * @param {string} [options.id] the reference line
 * @param {string} [options.footer] brand line; the bot name by default
 * @returns {ContainerBuilder}
 */
function card(options = {}) {
  const {
    title, tone, subject, avatarUrl, lead, facts = [], blocks = [], id, footer,
    rows = [], files = [],
  } = options;

  const head = [heading(title, tone)];
  if (subject) head.push(subject);
  if (lead) head.push(lead);

  const container = new ContainerBuilder();
  if (avatarUrl && subject) {
    container.addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(bound(head.join('\n'))))
        .setThumbnailAccessory(new ThumbnailBuilder().setURL(String(avatarUrl)))
    );
  } else {
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(bound(head.join('\n'))));
  }

  const body = [];
  for (const row of facts.filter(Boolean)) body.push(row);
  for (const item of blocks.filter(Boolean)) body.push('', item);
  if (id) body.push('', `ID: \`${String(id)}\``);
  // A long report is split at line boundaries across displays instead of being
  // cut: nothing is dropped and every display stays under the limit.
  for (const chunk of chunks(body.join('\n').trim())) {
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(chunk));
  }

  // Attachments and buttons sit between the body and the divider, so the brand
  // line is always the last thing in the card.
  for (const item of files.filter(Boolean)) container.addFileComponents(item);
  for (const row of rows.filter(Boolean)) container.addActionRowComponents(row);

  container.addSeparatorComponents(
    new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true)
  );
  container.addTextDisplayComponents(
    new TextDisplayBuilder().setContent(bound(`-# ${footer || cardBrand()}`))
  );
  return container;
}

/**
 * Close a card that was assembled by hand.
 *
 * A picker needs a small label between button rows, which the one-body layout
 * cannot express; such a card still ends the same way — divider, then brand —
 * so it belongs to the same family.
 */
function finishCard(container, footer) {
  container.addSeparatorComponents(
    new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true)
  );
  container.addTextDisplayComponents(
    new TextDisplayBuilder().setContent(bound(`-# ${footer || cardBrand()}`))
  );
  return container;
}

// ---------- what Discord will accept ------------------------------------
//
// A Components V2 message may hold **40 components in total** — nested ones
// count — and **4000 characters** across every text display. A payload over
// either is rejected outright with "Invalid Form Body", which is a 400 and says
// nothing about why, so it is measured here instead of discovered at send time.
const V2_LIMITS = { components: 40, text: 4000 };

function measureV2(components) {
  let nodes = 0;
  let text = 0;
  const walk = node => {
    nodes += 1;
    if (node?.type === 10) text += String(node.content ?? '').length;
    for (const child of node?.components || []) walk(child);
  };
  for (const component of Array.isArray(components) ? components : []) walk(component);
  return { nodes, text };
}

// Trim to the limits without taking away anything a reader needs: text is cut
// from the end first, then small labels (`-# …`) inside a card, then a divider.
// Buttons and rows are never removed — an interactive message keeps its
// interactions, and `null` is returned only when nothing safe is left to drop.
function fitV2(components) {
  if (!Array.isArray(components)) return null;
  const textNodes = [];
  const labelNodes = [];
  const dividers = [];
  const visit = (node, depth, index, siblings) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 10) {
      textNodes.push(node);
      // A `-# …` line that is not its container's first or last child is a group
      // label, which is the only text this may take away.
      if (depth > 0 && index > 0 && index < siblings.length - 1 && /^-# /.test(String(node.content ?? ''))) {
        labelNodes.push({ node, siblings });
      }
    }
    if (node.type === 14 && depth > 0) dividers.push({ node, siblings });
    (node.components || []).forEach((child, at) => visit(child, depth + 1, at, node.components));
  };
  components.forEach((component, at) => visit(component, 0, at, components));

  const trimmed = [];
  let measured = measureV2(components);
  while (measured.text > V2_LIMITS.text && textNodes.length) {
    const excess = measured.text - V2_LIMITS.text;
    const longest = textNodes.reduce((best, node) => (
      String(node.content ?? '').length > String(best.content ?? '').length ? node : best), textNodes[0]);
    const content = String(longest.content ?? '');
    const keep = Math.max(0, content.length - excess - 1);
    longest.content = keep ? `${content.slice(0, keep)}…` : '';
    trimmed.push('text');
    measured = measureV2(components);
  }
  while (measured.nodes > V2_LIMITS.components) {
    const removal = labelNodes.length ? labelNodes.pop() : dividers.pop();
    if (!removal) return null;
    const at = removal.siblings.indexOf(removal.node);
    if (at < 0) { measured = measureV2(components); continue; }
    removal.siblings.splice(at, 1);
    trimmed.push(removal.node.type === 14 ? 'divider' : 'label');
    measured = measureV2(components);
  }
  return { components, trimmed, measured };
}

/** A Components V2 payload holding the given containers. */
function cardMessage(containers, { ephemeral = false, allowedMentions = { parse: [] } } = {}) {
  return {
    components: containers.map((container) => (container?.toJSON ? container.toJSON() : container)),
    flags: MessageFlags.IsComponentsV2 | (ephemeral ? MessageFlags.Ephemeral : 0),
    allowedMentions,
  };
}

module.exports = {
  V2_LIMITS, measureV2, fitV2,
  MAX_TEXT,
  setCardBrand,
  cardBrand,
  bound,
  chunks,
  heading,
  fact,
  block,
  subjectLine,
  card,
  finishCard,
  cardMessage,
};
