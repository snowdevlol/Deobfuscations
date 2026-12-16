'use strict';

const path = require('node:path');
const config = require('./config');
// Use the same discord.js installation as the shared card shell. The combined
// image contains two discord.js versions; mixing their builders creates invalid
// nested Components V2 payloads.
const discord = require(require.resolve('discord.js', { paths: [config.discordBotSrc] }));
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  FileBuilder,
  escapeMarkdown,
} = discord;
const { card, cardMessage, block } = require(path.join(config.discordBotSrc, 'card'));
const { ENGINES } = require('./catalog');
const { selectionId } = require('./commands');

const SUCCESS_EMOJI = '<a:syncrypt_done:1530485613856423988>';
const LOADING_EMOJI = '<a:syncrypt_loading:1530485612354998293>';
const SPONSOR_LINE = '[Sponsored by Veltrix](https://discord.gg/r6siege) · Cheapest & most reliable game cheats & accounts!';
const CARD_BODY_LIMIT = 3300;
const ALLOWED_MENTIONS = Object.freeze({ parse: [] });
const CARD_ACCENTS = Object.freeze({
  loading: 0x808080,
  success: 0x23a559,
  failure: 0xe74c3c,
});

const ANALYSIS_STEPS = Object.freeze([
  Object.freeze({ id: 'reading-sample', label: 'Reading sample' }),
  Object.freeze({ id: 'detecting-obfuscator', label: 'Detecting obfuscator' }),
  Object.freeze({ id: 'preparing-choices', label: 'Preparing choices' }),
]);

const PROMETHEUS_STEPS = Object.freeze([
  Object.freeze({ id: 'prometheus-parsing', label: 'Parsing Prometheus source' }),
  Object.freeze({ id: 'prometheus-wrappers', label: 'Removing wrappers' }),
  Object.freeze({ id: 'prometheus-constants', label: 'Recovering constants' }),
  Object.freeze({ id: 'prometheus-strings', label: 'Decrypting strings' }),
  Object.freeze({ id: 'prometheus-vmify', label: 'Removing Vmify layers' }),
  Object.freeze({ id: 'prometheus-restructure', label: 'Restructuring source' }),
  Object.freeze({ id: 'prometheus-compile-decompile', label: 'Compiling/decompiling source' }),
  Object.freeze({ id: 'verifying-source', label: 'Verifying reconstructed source' }),
  Object.freeze({ id: 'preparing-download', label: 'Preparing download' }),
]);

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

function withSponsor(meta = '') {
  return meta ? `${meta}\n-# ${SPONSOR_LINE}` : SPONSOR_LINE;
}

function v2Payload(options, { files = [], ephemeral = false } = {}) {
  const container = card({
    ...options,
    // The card shell always ends in its footer, so keep the SynCrypt wording
    // here instead of adding a separate legacy message or embed.
    footer: options.footer ?? SPONSOR_LINE,
  });
  const accentColor = Number.isInteger(options.accentColor)
    && options.accentColor >= 0 && options.accentColor <= 0xffffff
    ? options.accentColor
    : CARD_ACCENTS.loading;
  container.setAccentColor(accentColor);
  const payload = cardMessage([container], {
    ephemeral,
    allowedMentions: ALLOWED_MENTIONS,
  });
  if (files.length) payload.files = files;
  return payload;
}

function fileComponent(name) {
  return new FileBuilder().setURL(`attachment://${name}`);
}

function inputSizeLabel(bytes) {
  if (!Number.isSafeInteger(bytes) || bytes < 0) return 'Input size unknown';
  if (bytes < 1024) return `${bytes} bytes input`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB input`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB input`;
}

function renderSteps(steps, currentId) {
  const currentIndex = steps.findIndex(step => step.id === currentId);
  return steps.map((step, index) => {
    if (index < currentIndex) return `✓ ~~${step.label}~~`;
    if (index === currentIndex) return `▸ **${step.label}**`;
    return `▫ ${step.label}`;
  }).join('\n');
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
    tone: null,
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
    title: `${SUCCESS_EMOJI} Detection results`,
    accentColor: CARD_ACCENTS.success,
    tone: null,
    lead: description,
    blocks: boundedBlocks([
      ...candidateBlocks,
      block('Note', 'Detection is heuristic only; it is not proof of a file’s origin or a guarantee that an engine supports it.'),
    ]),
  });
}

function buildProcessingCard(title = 'Analyzing sample', description = 'Working on your sample.', {
  stage = 'Reading sample',
  steps = [],
  meta = '0.0s elapsed',
} = {}) {
  const body = steps.length
    ? renderSteps(steps, stage)
    : String(stage || 'Reading sample');
  return v2Payload({
    title: `${LOADING_EMOJI} ${title || 'Analyzing sample'}`,
    tone: null,
    subject: description || 'Working on your sample.',
    blocks: [body],
    footer: withSponsor(meta),
  });
}

function buildAnalysisProgressCard(stage = 'reading-sample', elapsed = '0.0s elapsed', inputBytes, { prepareChoices = true } = {}) {
  const steps = prepareChoices ? ANALYSIS_STEPS : ANALYSIS_STEPS.slice(0, 2);
  const currentId = steps.some(step => step.id === stage) ? stage : 'reading-sample';
  const meta = inputBytes === undefined
    ? elapsed
    : `${inputSizeLabel(inputBytes)} • ${elapsed}`;
  return buildProcessingCard('Analyzing sample', 'Working on your sample.', {
    stage: currentId,
    steps,
    meta,
  });
}

function engineName(engine) {
  const names = {
    prometheus: 'Prometheus',
    chaoticgood: 'ChaoticGood',
    ironbrew2: 'IronBrew 2',
    moonveil: 'MoonVeil',
    '25ms': '25ms',
    rename: 'Lua',
    dump: 'Arena Env',
  };
  return names[engine?.id] || cleanText(engine?.label || 'Deobfuscator', 100);
}

function engineProgressSteps(engine) {
  if (engine?.id === 'prometheus') return PROMETHEUS_STEPS;
  return Object.freeze([
    Object.freeze({ id: 'engine-start', label: `Running ${engineName(engine)} engine` }),
    Object.freeze({ id: 'verifying-source', label: 'Verifying reconstructed source' }),
    Object.freeze({ id: 'preparing-download', label: 'Preparing download' }),
  ]);
}

function engineProgressKey(engine, stage) {
  const steps = engineProgressSteps(engine);
  if (stage === 'engine-start' && engine?.id === 'prometheus') return 'prometheus-parsing';
  return steps.some(step => step.id === stage) ? stage : 'engine-start';
}

function buildEngineProcessingCard(engine, input, stage = 'engine-start', elapsed = '0.0s elapsed') {
  const name = engineName(engine);
  const steps = engineProgressSteps(engine);
  const current = engineProgressKey(engine, stage);
  const title = engine?.id === 'dump'
    ? 'Running Arena Env'
    : engine?.id === 'rename'
      ? 'Renaming Lua sample'
      : `Running ${name} Deobfuscator`;
  const bytes = input?.buffer?.length;
  const meta = `${inputSizeLabel(bytes)} • ${elapsed}`;
  return buildProcessingCard(title, 'Working on your sample.', {
    stage: current,
    steps,
    meta,
  });
}

function safeCodePreview(buffer) {
  let source;
  try { source = new TextDecoder('utf-8', { fatal: true }).decode(buffer); }
  catch { return 'Preview unavailable; see the attached file.'; }
  const lines = source.split(/\r\n|\n|\r/);
  if (/[\n\r]$/.test(source) && lines.at(-1) === '') lines.pop();
  let preview = lines.slice(0, 5).map(line => line.replace(/```/g, '`\u200b``')).join('\n');
  if (preview.length > 850) preview = `${preview.slice(0, 847)}…`;
  return `\`\`\`lua\n\n${preview || '(empty)'}\n\n\`\`\``;
}

function successTitle(engine) {
  if (engine?.id === 'rename') return 'Lua Renamed!';
  if (engine?.id === 'dump') return 'Arena Env Dump Complete!';
  return `${engineName(engine)} Deobfuscated!`;
}

function buildSuccessCard({ engine, durationMs, buffer }, { attachmentName, file } = {}) {
  const title = successTitle(engine);
  const duration = Number.isFinite(durationMs) ? `${(durationMs / 1000).toFixed(4)}s` : '—';
  return v2Payload({
    title: `${SUCCESS_EMOJI} ${title}`,
    accentColor: CARD_ACCENTS.success,
    tone: null,
    subject: title,
    blocks: [`Preview (first 5 lines):\n\n${safeCodePreview(buffer)}`],
    footer: withSponsor(`This file was generated in ${duration} at .gg/syncrypt`),
    files: attachmentName ? [fileComponent(attachmentName)] : [],
  }, { files: file ? [file] : [] });
}

function buildFetchedCard({ name, size, durationMs, buffer, attachmentName, file } = {}) {
  const title = 'Script Fetched!';
  const duration = Number.isFinite(durationMs) ? `${(durationMs / 1000).toFixed(4)}s` : '—';
  const bytes = Number.isSafeInteger(size) ? `${size.toLocaleString('en-US')} bytes` : 'size unknown';
  return v2Payload({
    title: `${SUCCESS_EMOJI} ${title}`,
    accentColor: CARD_ACCENTS.success,
    tone: null,
    subject: title,
    blocks: [`Preview (first 5 lines):\n\n${safeCodePreview(buffer)}`],
    footer: withSponsor(`This file was fetched unchanged in ${duration} at .gg/syncrypt\n${bytes}`),
    files: attachmentName ? [fileComponent(attachmentName)] : [],
  }, { files: file ? [file] : [] });
}

function buildErrorCard(message, { ephemeral = false, title = 'Unable to complete' } = {}) {
  return v2Payload({
    title,
    accentColor: CARD_ACCENTS.failure,
    tone: null,
    blocks: [block('Details', cleanText(message || 'The request could not be completed.', 1800))],
  }, { ephemeral });
}

function helpButtons() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('zigzag-help:start').setLabel('Start').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('zigzag-help:deobfuscation').setLabel('Deobfuscation').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('zigzag-help:dump').setLabel('Dump').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('zigzag-help:tools').setLabel('Tools').setStyle(ButtonStyle.Secondary),
  );
}

function buildHelpCard(prefix = '.') {
  const lines = [
    `**${prefix}deobf** - Deobfuscate a Lua/Luau sample with an existing engine.`,
    `**${prefix}dump** - Generate a partial trace from the simulated Roblox environment.`,
    `**${prefix}detect** - Identify the likely obfuscator with static heuristics.`,
    `**${prefix}rename** - Conservatively rename Lua/Luau identifiers.`,
    `**${prefix}get <url>** - Fetch a Lua/Luau source file from an HTTPS URL.`,
  ];
  return v2Payload({
    title: 'SynCrypt',
    tone: null,
    blocks: [lines.join('\n')],
    rows: [helpButtons()],
    footer: withSponsor('Attach a .lua/.luau/.txt file, paste code, provide a URL, or reply to a sample.'),
  });
}

function buildHelpActionCard(action, prefix = '.') {
  const panels = {
    start: {
      title: 'Start',
      lines: ['Attach a .lua/.luau/.txt file, paste code, provide a URL, or reply to a sample.', `Then run **${prefix}deobf** to begin.`],
    },
    deobfuscation: {
      title: 'Deobfuscation',
      lines: [`Run **${prefix}deobf** with an attachment, pasted source, a reply, or one HTTPS URL.`, 'Choose an engine from the panel to start processing.'],
    },
    dump: {
      title: 'Dump',
      lines: [`Run **${prefix}dump** with an attachment, pasted source, a reply, or one HTTPS URL.`, 'Dump runs submitted code in the disposable simulated environment and requires SAFE_MODE=0.'],
    },
    tools: {
      title: 'Tools',
      lines: ENGINES.map(engine => `**${engine.label}** - ${engine.note}`),
    },
  };
  const panel = panels[action];
  if (!panel) return null;
  return v2Payload({ title: panel.title, tone: null, blocks: [boundedBlocks(panel.lines).join('\n')] }, { ephemeral: true });
}

function buildEnginesCard() {
  const lines = ENGINES.map(engine => `**${engine.label}** - ${engine.note}`);
  return v2Payload({ title: 'Tools', tone: null, blocks: [boundedBlocks(lines).join('\n')] });
}

module.exports = {
  ANALYSIS_STEPS,
  CARD_ACCENTS,
  LOADING_EMOJI,
  PROMETHEUS_STEPS,
  SPONSOR_LINE,
  SUCCESS_EMOJI,
  buildAnalysisProgressCard,
  buildDetectionCard,
  buildEngineProcessingCard,
  buildEnginesCard,
  buildErrorCard,
  buildFetchedCard,
  buildHelpActionCard,
  buildHelpCard,
  buildPickerCard,
  buildPickerRows,
  buildProcessingCard,
  buildSuccessCard,
  engineProgressKey,
  engineProgressSteps,
  safeCodePreview,
  selectionDescription,
};
