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
const { getEmojiTokens } = require('./emoji-assets');

const CARD_BODY_LIMIT = 3300;
const ALLOWED_MENTIONS = Object.freeze({ parse: [] });
// Dominant accent pixels sampled from assets/syncrypt-loading.webp and
// assets/syncrypt-success.webp; these color the Components V2 container rail.
const CARD_ACCENTS = Object.freeze({ loading: 0x5964f2, success: 0x23a559 });

const ANALYSIS_STEPS = Object.freeze([
  Object.freeze({ id: 'reading-sample', label: 'Reading sample' }),
  Object.freeze({ id: 'detecting-obfuscator', label: 'Detecting obfuscator' }),
  Object.freeze({ id: 'preparing-choices', label: 'Preparing choices' }),
]);

const ENGINE_PREFLIGHT_STEP = Object.freeze({ id: 'engine-preflight', label: 'Checking safe-mode and input limits' });

const PROMETHEUS_STEPS = Object.freeze([
  ENGINE_PREFLIGHT_STEP,
  Object.freeze({ id: 'prometheus-parsing', label: 'Parsing Prometheus source' }),
  Object.freeze({ id: 'prometheus-wrappers', label: 'Removing wrappers' }),
  Object.freeze({ id: 'prometheus-constants', label: 'Recovering constants' }),
  Object.freeze({ id: 'prometheus-strings', label: 'Decrypting strings' }),
  Object.freeze({ id: 'prometheus-vmify', label: 'Removing Vmify layers' }),
  Object.freeze({ id: 'prometheus-restructure', label: 'Restructuring source' }),
  Object.freeze({ id: 'prometheus-compile-decompile', label: 'Generating reconstructed Lua source' }),
  Object.freeze({ id: 'verifying-source', label: 'Checking generated output file and text' }),
  Object.freeze({ id: 'preparing-download', label: 'Preparing download' }),
]);

const MOONSEC_STEPS = Object.freeze([
  ENGINE_PREFLIGHT_STEP,
  Object.freeze({ id: 'moonsec-lifting', label: 'Lifting MoonSec bytecode' }),
  Object.freeze({ id: 'moonsec-decompiling', label: 'Decompiling extracted bytecode' }),
  Object.freeze({ id: 'moonsec-simplifying', label: 'Simplifying and validating recovered Lua' }),
  Object.freeze({ id: 'verifying-source', label: 'Checking generated output file and text' }),
  Object.freeze({ id: 'preparing-download', label: 'Preparing download' }),
]);

const CHAOTICGOOD_STEPS = Object.freeze([
  ENGINE_PREFLIGHT_STEP,
  Object.freeze({ id: 'chaoticgood-detection', label: 'Checking the ChaoticGood family signature' }),
  Object.freeze({ id: 'chaoticgood-reconstruction', label: 'Reconstructing the confirmed ChaoticGood sample' }),
  Object.freeze({ id: 'chaoticgood-validation', label: 'Formatting and validating recovered Lua' }),
  Object.freeze({ id: 'verifying-source', label: 'Checking generated output file and text' }),
  Object.freeze({ id: 'preparing-download', label: 'Preparing download' }),
]);

const IRONBREW2_STEPS = Object.freeze([
  ENGINE_PREFLIGHT_STEP,
  Object.freeze({ id: 'ironbrew2-original', label: 'Trying the original IronBrew 2 reader' }),
  Object.freeze({ id: 'ironbrew2-edition-fallback', label: 'Trying the Editon fallback if the original refuses' }),
  Object.freeze({ id: 'ironbrew2-cleanup', label: 'Applying conservative local cleanup when proven safe' }),
  Object.freeze({ id: 'verifying-source', label: 'Checking generated output file and text' }),
  Object.freeze({ id: 'preparing-download', label: 'Preparing download' }),
]);

const MOONVEIL_STEPS = Object.freeze([
  ENGINE_PREFLIGHT_STEP,
  Object.freeze({ id: 'moonveil-inspecting', label: 'Inspecting MoonVeil input and reader options' }),
  Object.freeze({ id: 'moonveil-static-analysis', label: 'Running the configured static MoonVeil analyzers' }),
  Object.freeze({ id: 'moonveil-version-detection', label: 'Routing to the matching MoonVeil version reader' }),
  Object.freeze({ id: 'moonveil-runtime-check', label: 'Checking built-in runtime availability' }),
  Object.freeze({ id: 'moonveil-runtime', label: 'Running the enabled MoonVeil reader' }),
  Object.freeze({ id: 'moonveil-fallback-analysis', label: 'Reviewing static analysis after a runtime refusal' }),
  Object.freeze({ id: 'moonveil-candidate-verification', label: 'Checking a candidate against the submitted input' }),
  Object.freeze({ id: 'moonveil-writing-output', label: 'Writing the built-in reader result' }),
  Object.freeze({ id: 'moonveil-delivery', label: 'Writing the external analysis report' }),
  Object.freeze({ id: 'verifying-source', label: 'Checking generated output file and text' }),
  Object.freeze({ id: 'preparing-download', label: 'Preparing download' }),
]);

const TWENTYFIVE_STEPS = Object.freeze([
  ENGINE_PREFLIGHT_STEP,
  Object.freeze({ id: '25ms-inspecting', label: 'Checking 25ms signature and input limits' }),
  Object.freeze({ id: '25ms-normalizing', label: 'Rewriting supported operator macros' }),
  Object.freeze({ id: '25ms-validating', label: 'Validating the reconstructed VM text' }),
  Object.freeze({ id: 'verifying-source', label: 'Checking generated output file and text' }),
  Object.freeze({ id: 'preparing-download', label: 'Preparing download' }),
]);

const RENAME_STEPS = Object.freeze([
  ENGINE_PREFLIGHT_STEP,
  Object.freeze({ id: 'rename-reading', label: 'Reading Lua source' }),
  Object.freeze({ id: 'rename-transforming', label: 'Applying conservative local renames' }),
  Object.freeze({ id: 'rename-formatting', label: 'Formatting and syntax-checking Lua' }),
  Object.freeze({ id: 'verifying-source', label: 'Checking generated output file and text' }),
  Object.freeze({ id: 'preparing-download', label: 'Preparing download' }),
]);

const DUMP_STEPS = Object.freeze([
  ENGINE_PREFLIGHT_STEP,
  Object.freeze({ id: 'dump-starting-sandbox', label: 'Starting the disposable Lua/Luau sandbox' }),
  Object.freeze({ id: 'dump-hooking-environment', label: 'Installing the simulated Roblox environment' }),
  Object.freeze({ id: 'dump-executing-script', label: 'Executing the sample in the sandbox' }),
  Object.freeze({ id: 'dump-capturing-output', label: 'Capturing observed calls and output' }),
  Object.freeze({ id: 'dump-verifying-output', label: 'Checking the generated trace' }),
  Object.freeze({ id: 'dump-cleaning-output', label: 'Sanitizing the generated trace' }),
  Object.freeze({ id: 'verifying-source', label: 'Checking generated output file and text' }),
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

function v2Payload(options, { files = [], ephemeral = false } = {}) {
  const container = card(options);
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

function renderSteps(steps, currentId, visitedStages = null) {
  const currentIndex = steps.findIndex(step => step.id === currentId);
  const visited = visitedStages instanceof Set ? visitedStages : null;
  return steps.map((step, index) => {
    if (step.id === currentId || (!visited && index === currentIndex)) return `▸ **${step.label}**`;
    if (visited ? visited.has(step.id) : index < currentIndex) return `✓ ~~${step.label}~~`;
    return `▫ ${step.label}`;
  }).join('\n');
}

function displayFamilyName(value, limit = 100) {
  const family = String(value ?? '').trim();
  const normalized = family.toLowerCase().replaceAll(' ', '');
  if (normalized === 'prometheus/wearedevs' || normalized === 'wearedevs/prometheus') return 'Prometheus';
  return cleanText(family, limit);
}

function selectionDescription(report) {
  const candidates = Array.isArray(report?.candidates) ? report.candidates : [];
  if (report?.status === 'identified' && candidates.length === 1 && typeof candidates[0]?.family === 'string') {
    const family = displayFamilyName(candidates[0].family, 80);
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
    const family = displayFamilyName(candidate?.family || 'Unknown family', 100);
    const confidence = ['low', 'medium', 'high'].includes(candidate?.confidence) ? candidate.confidence : 'unknown';
    const evidence = Array.isArray(candidate?.evidence)
      ? candidate.evidence.slice(0, 4).map(item => cleanText(item, 80))
      : [];
    const details = [`**Confidence:** ${confidence}`, ...(evidence.length ? [`**Evidence:** ${evidence.join(', ')}`] : [])].join('\n');
    return block(family, details);
  });
  if (candidates.length > 8) candidateBlocks.push(block('More signals', `${candidates.length - 8} additional candidate(s) omitted.`));

  return v2Payload({
    title: `${getEmojiTokens().success} Detection results`,
    accentColor: CARD_ACCENTS.success,
    tone: null,
    subject: 'Detection results',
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
  visitedStages = null,
} = {}) {
  const body = steps.length
    ? renderSteps(steps, stage, visitedStages)
    : String(stage || 'Reading sample');
  return v2Payload({
    title: `${getEmojiTokens().loading} ${title || 'Analyzing sample'}`,
    tone: null,
    subject: description || 'Working on your sample.',
    blocks: [body],
    footer: meta,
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
    moonsec: 'MoonSec Engine',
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
  if (engine?.id === 'moonsec') return MOONSEC_STEPS;
  if (engine?.id === 'chaoticgood') return CHAOTICGOOD_STEPS;
  if (engine?.id === 'ironbrew2') return IRONBREW2_STEPS;
  if (engine?.id === 'moonveil') return MOONVEIL_STEPS;
  if (engine?.id === '25ms') return TWENTYFIVE_STEPS;
  if (engine?.id === 'rename') return RENAME_STEPS;
  if (engine?.id === 'dump') return DUMP_STEPS;
  return Object.freeze([
    Object.freeze({ id: 'engine-start', label: `Running ${engineName(engine)} engine` }),
    Object.freeze({ id: 'verifying-source', label: 'Checking generated output file and text' }),
    Object.freeze({ id: 'preparing-download', label: 'Preparing download' }),
  ]);
}

function engineProgressKey(engine, stage) {
  const steps = engineProgressSteps(engine);
  const startStages = {
    prometheus: 'prometheus-parsing',
    moonsec: 'moonsec-lifting',
    chaoticgood: 'chaoticgood-reconstruction',
    ironbrew2: 'ironbrew2-original',
    moonveil: 'moonveil-inspecting',
    '25ms': '25ms-inspecting',
    rename: 'rename-reading',
    dump: 'dump-starting-sandbox',
  };
  const key = stage === 'engine-start' ? startStages[engine?.id] : stage;
  if (steps.some(step => step.id === key)) return key;
  return steps[0]?.id || 'engine-start';
}

function buildEngineProcessingCard(engine, input, stage = 'engine-start', elapsed = '0.0s elapsed', visitedStages = null) {
  const name = engineName(engine);
  const steps = engineProgressSteps(engine);
  const current = engineProgressKey(engine, stage);
  const title = engine?.id === 'dump'
    ? 'Running Arena Env'
    : engine?.id === 'rename'
      ? 'Renaming Lua sample'
      : engine?.id === 'moonsec'
        ? 'Running MoonSec Engine'
        : `Running ${name} Deobfuscator`;
  const bytes = input?.buffer?.length;
  const meta = `${inputSizeLabel(bytes)} • ${elapsed}`;
  return buildProcessingCard(title, 'Working on your sample.', {
    stage: current,
    steps,
    meta,
    visitedStages,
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
    title: `${getEmojiTokens().success} ${title}`,
    accentColor: CARD_ACCENTS.success,
    tone: null,
    subject: title,
    blocks: [`Preview (first 5 lines):\n\n${safeCodePreview(buffer)}`],
    footer: `This file was generated in ${duration}`,
    files: attachmentName ? [fileComponent(attachmentName)] : [],
  }, { files: file ? [file] : [] });
}

function buildFetchedCard({ name, size, durationMs, buffer, attachmentName, file } = {}) {
  const title = 'Script Fetched!';
  const duration = Number.isFinite(durationMs) ? `${(durationMs / 1000).toFixed(4)}s` : '—';
  const bytes = Number.isSafeInteger(size) ? `${size.toLocaleString('en-US')} bytes` : 'size unknown';
  return v2Payload({
    title: `${getEmojiTokens().success} ${title}`,
    accentColor: CARD_ACCENTS.success,
    tone: null,
    subject: title,
    blocks: [`Preview (first 5 lines):\n\n${safeCodePreview(buffer)}`],
    footer: `This file was fetched unchanged in ${duration}\n${bytes}`,
    files: attachmentName ? [fileComponent(attachmentName)] : [],
  }, { files: file ? [file] : [] });
}

function buildErrorCard(message, { ephemeral = false, title = 'Unable to complete' } = {}) {
  return v2Payload({
    title,
    tone: null,
    blocks: [block('Details', cleanText(message || 'The request could not be completed.', 1800))],
  }, { ephemeral });
}

function helpButtons() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('zigzag-help:start').setLabel('Start').setStyle(ButtonStyle.Primary),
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
    footer: 'Attach a .lua/.luau/.txt file, paste code, provide a URL, or reply to a sample.',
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
  CHAOTICGOOD_STEPS,
  DUMP_STEPS,
  IRONBREW2_STEPS,
  MOONSEC_STEPS,
  MOONVEIL_STEPS,
  PROMETHEUS_STEPS,
  RENAME_STEPS,
  TWENTYFIVE_STEPS,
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
  displayFamilyName,
};
