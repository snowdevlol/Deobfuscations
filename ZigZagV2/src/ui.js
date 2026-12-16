'use strict';

const path = require('node:path');
const config = require('./config');
// Use the same discord.js installation as the shared card shell. The combined
// image contains two discord.js versions; mixing their builders causes invalid
// nested Components V2 payloads.
const discord = require(require.resolve('discord.js', { paths: [config.discordBotSrc] }));
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  FileBuilder,
  escapeMarkdown,
} = discord;
const { card, cardMessage, fact, block } = require(path.join(config.discordBotSrc, 'card'));
const { ENGINES } = require('./catalog');
const { selectionId } = require('./commands');

const SUCCESS_EMOJI_URL = 'https://cdn.discordapp.com/emojis/1530485613856423988.webp?size=128&animated=true';
const CARD_BODY_LIMIT = 3300;
const ALLOWED_MENTIONS = Object.freeze({ parse: [] });

function cleanText(value, limit = 120) {
  return escapeMarkdown(String(value ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').slice(0, limit));
}

function boundedBlocks(blocks, limit = CARD_BODY_LIMIT) {
  const result = [];
  let remaining = limit;
  for (const value of blocks) {
    const text = String(value ?? '').trim();
    if (!text || remaining <= 0) continue;
    if (text.length <= remaining) {
      result.push(text);
      remaining -= text.length + 2;
      continue;
    }
    if (remaining > 40) result.push(`${text.slice(0, remaining - 24)}\n… (details trimmed)`);
    break;
  }
  return result;
}

function v2Payload(options, { files = [], ephemeral = false } = {}) {
  const payload = cardMessage([card({ ...options, footer: 'ZigZag v2' })], {
    ephemeral,
    allowedMentions: ALLOWED_MENTIONS,
  });
  if (files.length) payload.files = files;
  return payload;
}

function fileComponent(name) {
  return new FileBuilder().setURL(`attachment://${name}`);
}

function selectionDescription(report) {
  const candidates = Array.isArray(report?.candidates) ? report.candidates : [];
  if (report?.status === 'identified' && candidates.length === 1 && typeof candidates[0]?.family === 'string') {
    const family = cleanText(candidates[0].family, 80);
    const confidence = ['low', 'medium', 'high'].includes(candidates[0].confidence)
      ? `${candidates[0].confidence}-confidence heuristic` : 'heuristic only';
    return `This looks like **${family}** (${confidence}). Detection is not proof of support, but you can still try a deobfuscator below.`;
  }
  if (report?.status === 'conflict') {
    return 'This file has conflicting heuristic signals. It may be unsupported, but you can still try a deobfuscator below.';
  }
  if (!report || report.status === 'unavailable') {
    return 'This input could not be confidently classified. It may be obfuscated or unsupported, but you can still try a deobfuscator below.';
  }
  return 'This looks like **plain Lua / not confidently identified**. It may still be obfuscated or unsupported, but you can try a deobfuscator below.';
}

function buildPickerRows(token) {
  const buttons = ENGINES.map(engine => new ButtonBuilder()
    .setCustomId(selectionId(token, engine.id))
    .setLabel(engine.label)
    .setStyle(ButtonStyle.Secondary));
  return [
    new ActionRowBuilder().addComponents(...buttons.slice(0, 3)),
    new ActionRowBuilder().addComponents(...buttons.slice(3)),
  ];
}

function buildPickerCard(report, token) {
  return v2Payload({
    title: 'Choose a deobfuscator',
    tone: 'pick',
    lead: selectionDescription(report),
    rows: buildPickerRows(token),
  });
}

function buildDetectionCard(report) {
  const candidates = Array.isArray(report?.candidates) ? report.candidates : [];
  let description;
  if (report?.status === 'identified' && candidates.length === 1) {
    description = 'One likely family was identified by static heuristics. Signatures can be forged; this is not proof of origin or engine support.';
  } else if (report?.status === 'conflict' || candidates.length > 1) {
    description = 'The static checks found conflicting family signals. The result is inconclusive; signatures can overlap or be forged.';
  } else if (report?.status === 'unavailable') {
    description = 'The static detector was unavailable for this input. No family was confirmed.';
  } else {
    description = 'No supported family was confidently identified. The input may be plain, obfuscated, or unsupported.';
  }

  const candidateBlocks = candidates.slice(0, 8).map(candidate => {
    const family = cleanText(candidate?.family || 'Unknown family', 100);
    const confidence = ['low', 'medium', 'high'].includes(candidate?.confidence) ? candidate.confidence : 'unknown';
    const evidence = Array.isArray(candidate?.evidence)
      ? candidate.evidence.slice(0, 4).map(item => cleanText(item, 80))
      : [];
    const details = [`**Confidence:** ${confidence}`, ...(evidence.length ? [`**Evidence:** ${evidence.join(', ')}`] : [])].join('\n');
    return block(family, details);
  });
  if (candidates.length > 8) candidateBlocks.push(block('More signals', `${candidates.length - 8} additional candidate(s) omitted.`));

  return v2Payload({
    title: 'Detection results',
    tone: 'scan',
    subject: 'Analysis complete',
    avatarUrl: SUCCESS_EMOJI_URL,
    lead: description,
    blocks: boundedBlocks([
      ...candidateBlocks,
      block('Note', 'Detection is heuristic only; it is not proof of a file’s origin or a guarantee that an engine supports it.'),
    ]),
  });
}

function buildProcessingCard(title, description) {
  return v2Payload({
    title: title || 'Working',
    tone: 'busy',
    blocks: [block('Status', description || 'The request is being processed.')],
  });
}

function safeCodePreview(buffer) {
  let source;
  try { source = new TextDecoder('utf-8', { fatal: true }).decode(buffer); }
  catch { return 'Preview unavailable; see the attached file.'; }
  let preview = source.split(/\r\n|\n|\r/).slice(0, 5).join('\n');
  preview = preview.replace(/```/g, '`\u200b``');
  if (preview.length > 850) preview = `${preview.slice(0, 847)}…`;
  return `\`\`\`lua\n${preview || '(empty)'}\n\`\`\``;
}

function buildSuccessCard({ engine, inputName, outputName, durationMs, buffer, extraNote }, { attachmentName, file } = {}) {
  const duration = Number.isFinite(durationMs) ? `${(durationMs / 1000).toFixed(2)}s` : '—';
  const blocks = [
    block('Result', cleanText(engine?.note || 'The output file is attached. Results are not guaranteed to be complete or behaviorally equivalent.', 700)),
    `**Preview (first 5 lines)**\n${safeCodePreview(buffer)}`,
  ];
  if (extraNote) blocks.push(block('Note', cleanText(extraNote, 700)));
  return v2Payload({
    title: `${cleanText(engine?.label || 'Deobfuscation', 120)} complete`,
    tone: 'done',
    subject: 'Output attached',
    avatarUrl: SUCCESS_EMOJI_URL,
    facts: [
      fact('Input', `\`${cleanText(inputName || 'input.lua', 100)}\``),
      fact('Output', `\`${cleanText(outputName || 'output.lua', 100)}\``),
      fact('Time', duration),
    ],
    blocks: boundedBlocks(blocks),
    files: attachmentName ? [fileComponent(attachmentName)] : [],
  }, { files: file ? [file] : [] });
}

function buildFetchedCard({ name, size, durationMs, attachmentName, file } = {}) {
  const bytes = Number.isSafeInteger(size) ? `${size.toLocaleString('en-US')} bytes` : 'size unknown';
  const seconds = Number.isFinite(durationMs) ? `${(durationMs / 1000).toFixed(2)}s` : '—';
  return v2Payload({
    title: 'Fetch complete',
    tone: 'done',
    subject: 'File attached',
    avatarUrl: SUCCESS_EMOJI_URL,
    lead: 'The public HTTPS text file was fetched and is attached unchanged.',
    facts: [
      fact('File', `\`${cleanText(name || 'fetched.lua', 100)}\``),
      fact('Size', bytes),
      fact('Time', seconds),
    ],
    files: attachmentName ? [fileComponent(attachmentName)] : [],
  }, { files: file ? [file] : [] });
}

function buildErrorCard(message, { ephemeral = false, title = 'Unable to complete' } = {}) {
  return v2Payload({
    title,
    tone: 'fail',
    blocks: [block('Details', cleanText(message || 'The request could not be completed.', 1800))],
  }, { ephemeral });
}

function buildHelpCard(prefix = '.') {
  return v2Payload({
    title: 'ZigZag v2 · Commands',
    tone: 'help',
    lead: 'Choose a command to process Lua or Luau input.',
    blocks: boundedBlocks([
      `**${prefix}deobf** — attach a file, paste Lua/Luau, reply to a sample, or provide one HTTPS URL, then choose an engine.`,
      `**${prefix}detect** — analyze a file, pasted sample, reply, or URL for likely families; heuristic results are not proof.`,
      `**${prefix}dump** — produce a partial simulated Roblox trace (executes input; requires SAFE_MODE=0).`,
      `**${prefix}rename** — conservatively rename and format a Lua or Luau file.`,
      `**${prefix}get <url>** — fetch one public HTTPS Lua/Luau text file unchanged.`,
      `**${prefix}fetch <url>** — alias for \`${prefix}get\`.`,
      `**${prefix}engines** — list the selectable engines.`,
      `**${prefix}help** — show this message.`,
      'Input and output size limits apply. Only HTTPS links to public hosts are fetched.',
    ]),
  });
}

function buildEnginesCard() {
  return v2Payload({
    title: 'Available deobfuscators',
    tone: 'pick',
    lead: 'Use `.deobf` to upload or provide an input, then select an existing engine.',
    blocks: boundedBlocks(ENGINES.map(engine => block(cleanText(engine.label, 100), cleanText(engine.note, 500)))),
  });
}

module.exports = {
  SUCCESS_EMOJI_URL,
  buildDetectionCard,
  buildEnginesCard,
  buildErrorCard,
  buildFetchedCard,
  buildHelpCard,
  buildPickerCard,
  buildPickerRows,
  buildProcessingCard,
  buildSuccessCard,
  selectionDescription,
};
