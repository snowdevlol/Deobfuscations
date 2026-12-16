'use strict';

const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  escapeMarkdown,
} = require('discord.js');
const { ENGINES } = require('./catalog');
const { selectionId } = require('./commands');

const BRAND = 0x7657E8;
const SUCCESS = 0x29A36A;
const FAILURE = 0xC54550;
const BUSY = 0x5865F2;
const SUCCESS_EMOJI = '<a:zigzag_success:1530485613856423988>';

function baseEmbed(title, color = BRAND) {
  return new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setFooter({ text: 'ZigZag v2' });
}

function selectionDescription(report) {
  const candidates = Array.isArray(report?.candidates) ? report.candidates : [];
  if (report?.status === 'identified' && candidates.length === 1 && typeof candidates[0]?.family === 'string') {
    const family = escapeMarkdown(candidates[0].family.slice(0, 80));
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

function buildPickerEmbed(report) {
  return baseEmbed('Choose a deobfuscator')
    .setDescription(selectionDescription(report));
}

function buildDetectionEmbed(report) {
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

  const embed = baseEmbed('Detection results').setDescription(description);
  for (const candidate of candidates.slice(0, 8)) {
    const family = escapeMarkdown(String(candidate?.family || 'Unknown family').slice(0, 120));
    const confidence = ['low', 'medium', 'high'].includes(candidate?.confidence) ? candidate.confidence : 'unknown';
    const evidence = Array.isArray(candidate?.evidence)
      ? candidate.evidence.slice(0, 6).map(item => escapeMarkdown(String(item).slice(0, 80))).join(', ')
      : '';
    embed.addFields({
      name: family,
      value: `Confidence: **${confidence}**${evidence ? `\nEvidence: ${evidence}` : ''}`.slice(0, 1024),
      inline: false,
    });
  }
  if (candidates.length > 8) embed.addFields({ name: 'More signals', value: `${candidates.length - 8} additional candidate(s) omitted.`, inline: false });
  return embed;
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

function buildProcessingEmbed(title, description) {
  return baseEmbed(title || 'Working', BUSY).setDescription(description || 'The request is being processed.');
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

function buildSuccessEmbed({ engine, inputName, outputName, durationMs, buffer, extraNote }) {
  const duration = Number.isFinite(durationMs) ? `${(durationMs / 1000).toFixed(2)}s` : '—';
  const embed = baseEmbed(`${engine.label} complete`, SUCCESS)
    .setDescription(engine.note || 'The output file is attached. Results are not guaranteed to be complete or behaviorally equivalent.')
    .addFields(
      { name: 'Input', value: `\`${escapeMarkdown(String(inputName || 'input.lua').slice(0, 100))}\``, inline: true },
      { name: 'Output', value: escapeMarkdown(String(outputName || 'output.lua').slice(0, 100)), inline: true },
      { name: 'Time', value: duration, inline: true },
      { name: 'Preview (first 5 lines)', value: safeCodePreview(buffer), inline: false },
    );
  if (extraNote) embed.addFields({ name: 'Note', value: String(extraNote).slice(0, 900), inline: false });
  return embed;
}

function buildFetchedEmbed({ name, size, durationMs }) {
  const bytes = Number.isSafeInteger(size) ? `${size.toLocaleString('en-US')} bytes` : 'size unknown';
  const seconds = Number.isFinite(durationMs) ? `${(durationMs / 1000).toFixed(2)}s` : '—';
  return baseEmbed('Fetch complete', SUCCESS)
    .setDescription('The public HTTPS text file was fetched and is attached unchanged.')
    .addFields(
      { name: 'File', value: `\`${escapeMarkdown(String(name || 'fetched.lua').slice(0, 100))}\``, inline: true },
      { name: 'Size', value: bytes, inline: true },
      { name: 'Time', value: seconds, inline: true },
    );
}

function buildErrorEmbed(message) {
  return baseEmbed('Unable to complete', FAILURE)
    .setDescription(String(message || 'The request could not be completed.').slice(0, 1800));
}

function buildHelpEmbed(prefix = '.') {
  return baseEmbed('ZigZag v2 · Commands')
    .setDescription([
      `**${prefix}deobf** — attach a file, paste Lua/Luau, reply to a sample, or provide one HTTPS URL, then choose an engine.`,
      `**${prefix}detect** — analyze a file, pasted sample, reply, or URL for likely families; heuristic results are not proof.`,
      `**${prefix}dump** — attach a file, paste code, reply to a sample, or provide one URL for a partial simulated Roblox trace (executes input; requires SAFE_MODE=0).`,
      `**${prefix}rename** — conservatively rename/format a Lua or Luau file.`,
      `**${prefix}get <url>** — fetch one public HTTPS Lua/Luau text file unchanged.`,
      `**${prefix}fetch <url>** — alias for \`${prefix}get\`.`,
      `**${prefix}engines** — list the selectable engines.`,
      `**${prefix}help** — show this message.`,
      '',
      'The input and output size limits apply. Only HTTPS links to public hosts are fetched.',
    ].join('\n'));
}

function buildEnginesEmbed() {
  const embed = baseEmbed('Available deobfuscators')
    .setDescription('Use `.deobf` to upload or provide an input, then select one of these existing engines.');
  for (const engine of ENGINES) embed.addFields({ name: engine.label, value: engine.note, inline: false });
  return embed;
}

module.exports = {
  BRAND, SUCCESS, FAILURE, BUSY, SUCCESS_EMOJI,
  buildDetectionEmbed, buildEnginesEmbed, buildErrorEmbed, buildFetchedEmbed, buildHelpEmbed,
  buildPickerEmbed, buildPickerRows, buildProcessingEmbed, buildSuccessEmbed, selectionDescription,
};
