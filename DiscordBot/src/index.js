'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  AttachmentBuilder,
  Client,
  GatewayIntentBits,
  MessageFlags,
  Partials,
} = require('discord.js');
const config = require('./config');
const { HELP, TOOLS, parseCommand, resolveInputChoice } = require('./commands');
const { fetchReplySource } = require('./reply-source');
const { downloadFromUrl, validateFilename } = require('./download');
const { runTool, paths } = require('./tools');
const { dumpEnvironment } = require('./dumper');
const { detectStatic } = require('./detect');
const { startHealthServer } = require('./health');
const { startReadinessWatchdog, trackDiscordReadiness } = require('./watchdog');
const { getUserLanguage, setUserLanguage } = require('./database');
const { t, DEFAULT_LANGUAGE, isSupportedLanguage } = require('./i18n');
const {
  IS_COMPONENTS_V2,
  buildProcessingContainer,
  buildResultContainer,
  buildErrorContainer,
  buildHelpContainer,
  buildSupportContainer,
  buildLanguageConfirmationContainer,
  buildLanguageInvalidContainer,
} = require('./components');

const activeUsers = new Set();
const lastStarted = new Map();
let activeJobs = 0;

// Language command: .leg <en|ar/rs>
const LEG_COMMAND = /^\.leg(?:\s+(\S+))?$/i;

// Commands that accept code/attachment input (all deobfuscation tools)
const TOOL_COMMANDS = new Set([
  '.hec', '.irv', '.rename', '.format', '.reconstruct', '.msc', '.ms3', '.ms2', '.clyd', '.lob', '.wrd',
  '.dump', '.rbx', '.77', '.77deobf', '.deobf', '.detect',
]);

// Auto-detection order for .deobf: try most common / safest engines first.
// Each entry is [toolKey, detectionRegex] applied to the input source.
const DEOBF_DETECTION = [
  ['hercules', /(?:Obfuscated by|Protected By)\s+Hercules\b|hercules-obfuscator\.xyz|tonumber\(e:sub\(i,\s*i\s*\+\s*1\),\s*16\)/i],
  ['ironveil', /ironveil/i],
  ['clyde',   /(clyde|stack.vm|_G\["|getfenv\(\)_|loadstring\()/i],
  ['moonsec', /(moonsec|bytecode|__MOONSEC|decompile)/i],
  ['moonsecv2', /(moonsec\s*v?2|v2\.moonsec|moonsecv2)/i],
];

function isToolCommand(command) {
  return TOOL_COMMANDS.has(command);
}

function allowed(message) {
  if (config.allowedUserIds.size && !config.allowedUserIds.has(message.author.id)) return false;
  if (config.allowedGuildIds.size && (!message.guildId || !config.allowedGuildIds.has(message.guildId))) return false;
  return true;
}

function safeOutputName(inputName, outputExtension, suffix = '.deobfuscated') {
  const base = path.basename(inputName, path.extname(inputName))
    .replace(/[^\p{L}\p{N}._-]+/gu, '_')
    .slice(0, 70) || 'script';
  return `${base}${suffix}${outputExtension}`;
}

function outputExtensionFor(tool, inputName) {
  if (tool?.key === 'hercules') return '.lua';
  return path.extname(String(inputName || '')).toLowerCase() === '.luau' ? '.luau' : tool.outputExtension;
}

/**
 * Localized user-facing error. Never exposes stack traces or secrets.
 * All keys live in src/i18n.js.
 */
function userError(error, lang) {
  // When called without a language (direct unit-test usage), preserve the
  // historical Arabic-only behavior. handleMessage always passes the user's
  // resolved language.
  const resolvedLang = lang || 'ar';
  const code = error.code;

  // CLYDE_FAILED: distinguish unrecognized input from a failed lift,
  // surfacing the engine's real detail when available (no secrets).
  if (code === 'CLYDE_FAILED') {
    const detail = String(error.message || '').trim();
    if (/did not recognize this input|does not look like Clyde output/i.test(detail)) {
      return t('err_clayde_unrecognized', resolvedLang);
    }
    // The engine's stage/reason must survive to the user, but the sentence
    // around it has to be localized: the prefix used to be hardcoded Arabic
    // even for en/rs users.
    if (detail) return t('err_clayde_detail', resolvedLang, { detail });
    return t('err_clayde_failed', resolvedLang);
  }

  // NO_OUTPUT: the engine exited cleanly but wrote nothing. This is a real,
  // explainable outcome (unsupported variant), not an internal fault.
  if (code === 'NO_OUTPUT') return t('err_no_output', resolvedLang);

  if (code === 'DUMPER_OPTION_UNSUPPORTED') return t('err_dump_options', resolvedLang);
  if (code === 'DUMPER_UNAVAILABLE') return t('err_dumper_unavailable', resolvedLang);
  if (code === 'DUMPER_EMPTY') return t('err_dumper_empty', resolvedLang);
  if (code === 'ETIMEDOUT') return t('err_timeout', resolvedLang);
  if (code === 'OUTPUT_LIMIT') return t('err_file_too_large', resolvedLang, { max: config.maxOutputBytes });
  if (code === 'SYNTAX_INVALID') return String(error.message || t('err_deobfuscation_failed', resolvedLang)).slice(0, 600);
  if (code === 'OUTPUT_SYNTAX_INVALID') return t('err_output_syntax_invalid', resolvedLang);
  if (code === 'INPUT_LIMIT') return t('err_file_too_large', resolvedLang, { max: config.maxInputBytes });
  if (code === 'FORMAT_FAILED') return t('err_deobfuscation_failed', resolvedLang);
  if (code === 'MOONSEC_DECOMPILE_FAILED') return t('err_moonsec_decompile_failed', resolvedLang);
  if (code === 'MOONSEC_QUALITY_REJECTED') return t('err_unsupported_format', resolvedLang);
  if (code === 'MOONSEC_V2_FAILED') return t('err_moonsec_v2_failed', resolvedLang);
  if (code === 'IRONVEIL_FAILED') return t('err_ironveil_failed', resolvedLang);
  if (code === 'IRONVEIL_UNAVAILABLE') return t('err_ironveil_unavailable', resolvedLang);
  const herculesErrors = {
    HERCULES_ANALYSIS_REPORT: 'err_hercules_analysis_report',
    HERCULES_UNSUPPORTED_FORMAT: 'err_hercules_unsupported_format',
    HERCULES_NO_PAYLOAD: 'err_hercules_no_payload',
    HERCULES_MALFORMED_VM: 'err_hercules_malformed_vm',
    HERCULES_MALFORMED_BYTECODE: 'err_hercules_malformed_bytecode',
    HERCULES_TRUNCATED_PAYLOAD: 'err_hercules_truncated',
    HERCULES_INTERNAL_ERROR: 'err_hercules_internal',
    HERCULES_INCOMPLETE: 'err_hercules_incomplete',
  };
  if (Object.hasOwn(herculesErrors, code)) return t(herculesErrors[code], resolvedLang);
  if (code === 'HERCULES_FAILED') return t('err_hercules_failed', resolvedLang);
  if (code === 'HERCULES_UNAVAILABLE') return t('err_hercules_unavailable', resolvedLang);
  if (code === 'HERCULES_INVALID_OUTPUT') return t('err_hercules_invalid_output', resolvedLang);
  if (code === 'HERCULES_LUAU_SYNTAX') return t('err_hercules_luau_syntax', resolvedLang);
  if (code === 'F77_FAILED') {
    // Only fixed internal reason codes are exposed, never raw engine output.
    const reasons = new Map([
      ['engine-unavailable', 'err_77_engine_unavailable'],
      ['engine-permission', 'err_77_engine_permission'],
      ['unliftable', 'err_77_unliftable'],
      ['blob-unparsed', 'err_77_blob_unparsed'],
    ]);
    if (error.stage === 'lift' && reasons.has(error.failure)) return t(reasons.get(error.failure), resolvedLang);
    if (error.stage === 'source' && error.failure === 'label-scope'
      && Number.isSafeInteger(error.line) && error.line > 0 && error.line <= 1_000_000
      && Number.isSafeInteger(error.column) && error.column >= 0 && error.column <= 1_000_000) {
      return t('err_77_label_scope', resolvedLang, { line: error.line, column: error.column + 1 });
    }
    const stages = new Set(['lift', 'bytecode', 'decompile', 'upvalues', 'source']);
    return t(stages.has(error.stage) ? `err_77_${error.stage}` : 'err_77_failed', resolvedLang);
  }
  if (code === 'LUAOBF_FAILED' || code === 'LUAOBF_QUALITY_REJECTED') return t('err_luaobfuscator_failed', resolvedLang);
  if (code === 'ENGINE_EXIT') return t('err_engine_exit', resolvedLang);
  if (code === 'INVALID_UTF8') return t('err_invalid_utf8', resolvedLang);
  if (code === 'INVALID_SOURCE') return t('err_unsupported_format', resolvedLang);

  // Surface only safe, pre-approved messages; everything else is generic.
  const message = String(error.message || '').trim();
  const safePrefixes = [
    'أرفق', 'يُسمح', 'الرابط', 'الامتدادات', 'المضيف', 'عنوان', 'الملف', 'حجم',
    'تعذر تنزيل', 'انتهت مهلة', 'لم يتعرف', 'محرك MoonSec', 'تعذر تحويل',
    'محرك', 'ملف', 'حجم', 'ناتج', 'نحو',
  ];
  const isSafe = safePrefixes.some((p) => message.startsWith(p));
  if (isSafe) return message;

  return t('err_internal_error', resolvedLang);
}

// Engine messages and filenames can contain submitted source or secrets. Log
// only bounded, fixed diagnostic codes so production failures are observable
// without copying user content to the host logs.
function f77FailureLog(error) {
  if (error?.code !== 'F77_FAILED') return null;
  const stages = new Set(['lift', 'bytecode', 'decompile', 'upvalues', 'source']);
  const reasons = new Set(['engine-unavailable', 'engine-permission', 'unliftable', 'blob-unparsed', 'label-scope']);
  const causes = new Set(['ENGINE_EXIT', 'ENOENT', 'EACCES', 'SYNTAX_INVALID', 'FORMAT_FAILED', 'INVALID_SOURCE']);
  const stage = stages.has(error.stage) ? error.stage : 'unknown';
  const reason = reasons.has(error.failure) ? error.failure : 'unknown';
  const cause = causes.has(error.cause?.code) ? error.cause.code : 'unknown';
  const exit = Number.isInteger(error.cause?.exitCode) && error.cause.exitCode >= 0 && error.cause.exitCode <= 255
    ? String(error.cause.exitCode) : 'unknown';
  const location = stage === 'source' && reason === 'label-scope'
    && Number.isSafeInteger(error.line) && error.line > 0 && error.line <= 1_000_000
    && Number.isSafeInteger(error.column) && error.column >= 0 && error.column <= 1_000_000
    ? ` line=${error.line} column=${error.column + 1}` : '';
  return `[77Fuscator] stage=${stage} reason=${reason} cause=${cause} exit=${exit}${location}`;
}

function ironveilFailureLog(error) {
  if (!['IRONVEIL_FAILED', 'IRONVEIL_UNAVAILABLE'].includes(error?.code)) return null;
  const cause = ['ENGINE_EXIT', 'ENOENT', 'EACCES', 'ETIMEDOUT'].includes(error.cause?.code)
    ? error.cause.code : 'unknown';
  const stage = error.code === 'IRONVEIL_FAILED' ? 'decode' : 'startup';
  return `[IronVeil] stage=${stage} cause=${cause}`;
}

function herculesFailureLog(error) {
  if (!['HERCULES_FAILED', 'HERCULES_UNAVAILABLE', 'HERCULES_INVALID_OUTPUT'].includes(error?.code)) return null;
  const cause = ['ENGINE_EXIT', 'ENOENT', 'EACCES', 'ETIMEDOUT'].includes(error.cause?.code)
    ? error.cause.code : 'unknown';
  const stage = error.code === 'HERCULES_INVALID_OUTPUT' ? 'validation'
    : error.code === 'HERCULES_FAILED' ? 'decode' : 'startup';
  return `[Hercules] stage=${stage} cause=${cause}`;
}

function clydeReviewNote(codes, lang) {
  if (!Array.isArray(codes)) codes = ['unavailable'];
  const allowed = new Set(['stack', 'undefined', 'uninitialized', 'field', 'stalled', 'unavailable', 'native', 'vmretained', 'callmeta']);
  const normalized = [...new Set(codes.map(code => allowed.has(code) ? code : 'unavailable'))];
  if (!normalized.length) return t('status_clyde_no_findings', lang);
  return [t('status_clyde_review', lang), ...normalized.map(code => `• ${t('status_clyde_' + code, lang)}`),
    t('status_clyde_review_limit', lang)].join('\n');
}

// Engine review codes are whitelisted; warning text may contain user-controlled
// source and must never be sent directly to Discord.
function engineReviewNote(engine, codes, lang) {
  const allowed = engine === 'wearedevs' ? new Set(['step-failed', 'warning', 'unavailable'])
    : engine === 'rbxlol' ? new Set(['warning', 'unavailable']) : new Set();
  const normalized = Array.isArray(codes) ? [...new Set(codes.map(code => allowed.has(code) ? code : 'unavailable'))] : ['unavailable'];
  if (!normalized.length) return t('status_engine_review_clean', lang);
  return [t('status_engine_review', lang), ...normalized.map(code => `• ${t('status_engine_' + code.replace('-', '_'), lang)}`),
    t('status_engine_review_limit', lang)].join('\n');
}

function detectEngine(buffer) {
  try {
    const source = buffer.toString('utf8');
    if (DEOBF_DETECTION[0][1].test(source)) return 'hercules';
    try {
      const detectorPath = path.join(paths().weAreDevsDir, 'src', 'index.js');
      const { identify, parse } = require(detectorPath);
      const chunk = parse(source, { name: 'input.lua' });
      if (identify(source, chunk).prometheus) return 'wearedevs';
    } catch {
      // Optional WeAreDevs files must not prevent other engines from starting.
    }
    // LuaObfuscator often contains loadstring(), which is also a Clyde signal.
    // Use the upstream structural detector first, but only for plausible inputs.
    const luaObfuscatorCandidate = /LuaObfuscator\.com|Much Love,\s*Ferib|LOL!/i.test(source)
      || (source.includes('math.ldexp') && source.includes('bit32'))
      || (source.includes('string.char') && source.includes('bit32') && source.includes('bxor'));
    if (luaObfuscatorCandidate) {
      try {
        const detectorPath = path.join(paths().luaObfuscatorDir, 'Utils', 'io.js');
        const { det } = require(detectorPath);
        if (det(source).matched) return 'luaobfuscator';
      } catch {
        // Optional engine files must not prevent the bot from starting or
        // break detection of the other bundled engines.
      }
    }
    for (const [toolKey, pattern] of DEOBF_DETECTION) {
      if (pattern.test(source)) return toolKey;
    }
  } catch {
    // Not readable as UTF-8; fall through to default below.
  }
  // Default to Clyde as the most general stack-VM deobfuscator.
  return 'clyde';
}

function nonEmptyContent(value, fallback = 'تعذر معالجة الطلب.') {
  const text = String(value ?? '').trim();
  return text || fallback;
}

function textFallback(payload, fallback) {
  return {
    content: nonEmptyContent(payload?.content, fallback),
    allowedMentions: { parse: [] },
  };
}

function withComponentsV2Flag(payload) {
  return payload?.components
    ? { ...payload, flags: MessageFlags.IsComponentsV2 }
    : payload;
}

async function obtainInput(choice, maxBytes) {
  if (choice.kind === 'url') return downloadFromUrl(choice.url, maxBytes);
  const attachment = choice.attachment;
  const name = validateFilename(attachment.name);
  if (Number(attachment.size) > maxBytes) throw new Error('حجم الملف يتجاوز الحد المسموح.');
  const downloaded = await downloadFromUrl(attachment.url, maxBytes);
  return { buffer: downloaded.buffer, name };
}

/**
 * Send a processing status message using Components V2.
 */
async function safeReply(message, payload, fallbackText) {
  // Try Components V2 first; fall back to plain text if it fails.
  try {
    return await message.reply(withComponentsV2Flag(payload));
  } catch {
    const textPayload = textFallback(payload, fallbackText || 'تعذر إرسال رسالة المعالجة.');
    return await message.reply(textPayload);
  }
}

async function safeEdit(target, payload, fallbackText) {
  const fallback = textFallback(payload, fallbackText || 'تعذر تحديث نتيجة المعالجة.');
  if (target?.editable === false) {
    if (target.channel?.send) return target.channel.send(fallback);
    if (target.reply) return target.reply(fallback);
    throw new Error('Target message is not editable and has no reply channel.');
  }
  try {
    return await target.edit(withComponentsV2Flag(payload));
  } catch (error) {
    // A status message can be partial or belong to another author.  Do not
    // retry edit() with an empty Components-V2 payload; send a new text
    // message through the channel instead.
    if (target.channel?.send) return target.channel.send(fallback);
    if (target.reply) return target.reply(fallback);
    throw error;
  }
}

async function safeReplyTarget(target, payload) {
  try {
    return await target.reply(withComponentsV2Flag(payload));
  } catch {
    const textPayload = textFallback(payload, 'تعذر إرسال النتيجة.');
    return await target.reply(textPayload);
  }
}

async function safeChannelSend(channel, payload) {
  try {
    return await channel.send(withComponentsV2Flag(payload));
  } catch (error) {
    // Keep the attachment when Components V2 is rejected.  The previous
    // fallback dropped `files`, which made successful decompilations appear
    // without their output file.
    const fallback = { ...textFallback(payload, 'تمت المعالجة.'), files: payload.files };
    try {
      return await channel.send(fallback);
    } catch {
      throw error;
    }
  }
}

async function sendProcessing(message, engine, filename, lang) {
  const containers = buildProcessingContainer(engine, filename, lang, t);
  return await safeReply(message, {
    components: containers.map((c) => c.toJSON()),
    allowedMentions: { parse: [] },
  });
}

/**
 * Send a result message using Components V2, with optional output attachment.
 */
async function sendResult(channelOrMessage, result, lang, attachment) {
  const channel = channelOrMessage.channel || channelOrMessage;
  const containers = buildResultContainer(result, lang, t);
  const resultPayload = withComponentsV2Flag({
    components: containers.map((c) => c.toJSON()),
    allowedMentions: { parse: [] },
  });

  if (attachment && channel?.send) {
    // Keep the result Embed/Components message, then upload the output as a
    // separate normal Discord message. Never edit the processing message with
    // an attachment: Discord can reject that operation and lose the file.
    await channel.send(resultPayload);
    const fileMessage = await channel.send({
      content: `📎 ${attachment.name}`,
      files: [{ attachment: attachment.path, name: attachment.name }],
      allowedMentions: { parse: [] },
    });
    if (typeof channelOrMessage.delete === 'function') {
      await channelOrMessage.delete().catch(() => {});
    }
    return fileMessage;
  }

  if (channelOrMessage.edit && channelOrMessage.editable !== false) return safeEdit(channelOrMessage, resultPayload);
  return safeReplyTarget(channelOrMessage, resultPayload);
}

/**
 * Send an error message using Components V2.
 */
async function sendError(target, messageText, lang) {
  const containers = buildErrorContainer(messageText, lang, t);
  const payload = {
    components: containers.map((c) => c.toJSON()),
    allowedMentions: { parse: [] },
  };
  if (target.edit) {
    return await safeEdit(target, payload);
  }
  return await safeReplyTarget(target, payload);
}

async function handleMessage(message) {
  if (message.author.bot) return;

  // Resolve the user's language preference (default: English).
  const lang = getUserLanguage(message.author.id);

  // ---- .leg <en|ar/rs> - language preference (checked before parse so it
  // always works even when the content is not a recognized tool command) ----
  const legMatch = String(message.content || '').trim().match(LEG_COMMAND);
  if (legMatch) {
    const code = (legMatch[1] || '').toLowerCase();
    if (!code || !isSupportedLanguage(code)) {
      const containers = buildLanguageInvalidContainer(lang, t);
      await safeReply(message, {
        components: containers.map((c) => c.toJSON()),
        allowedMentions: { parse: [] },
      });
      return;
    }
    setUserLanguage(message.author.id, code);
    const newLang = getUserLanguage(message.author.id);
    const containers = buildLanguageConfirmationContainer(newLang, t, code);
    await safeReply(message, {
      components: containers.map((c) => c.toJSON()),
      allowedMentions: { parse: [] },
    });
    return;
  }

  const parsed = parseCommand(message.content);
  if (!parsed) return;
  if (!allowed(message)) return;
  if (parsed.kind === 'invalid') {
    await sendError(message, parsed.message, lang);
    return;
  }

  // Informational commands never download or execute source.
  if (parsed.kind === 'help' || parsed.kind === 'support') {
    const containers = parsed.kind === 'help' ? buildHelpContainer(lang, t) : buildSupportContainer(lang, t);
    await safeReply(message, {
      components: containers.map((c) => c.toJSON()),
      allowedMentions: { parse: [] },
    }, containers[0].toJSON().components.map(c => c.content || '').filter(Boolean).join('\n'));
    return;
  }

  // ---- Deobfuscation commands ----
  if (!isToolCommand(parsed.command)) return;

  let choice;
  let repliedMessage = null;
  try {
    repliedMessage = await fetchReplySource(message);
    choice = resolveInputChoice(message, parsed, repliedMessage);
  } catch (error) {
    await sendError(message, error.message, lang);
    return;
  }

  // Concurrency / cooldown guards (existing behavior preserved).
  if (activeJobs >= 1 || activeUsers.has(message.author.id)) {
    await sendError(message, t('cooldown', lang, { ms: config.userCooldownMs }), lang);
    return;
  }
  if (lastStarted.size > 1000) {
    const cutoff = Date.now() - Math.max(config.userCooldownMs * 4, 60000);
    for (const [userId, startedAt] of lastStarted) if (startedAt < cutoff) lastStarted.delete(userId);
    while (lastStarted.size > 10000) lastStarted.delete(lastStarted.keys().next().value);
  }
  const last = lastStarted.get(message.author.id) || 0;
  if (Date.now() - last < config.userCooldownMs) {
    await sendError(message, t('cooldown', lang, { ms: config.userCooldownMs }), lang);
    return;
  }

  activeJobs += 1;
  activeUsers.add(message.author.id);
  lastStarted.set(message.author.id, Date.now());

  // Determine the engine: .deobf auto-detects; others use their fixed key.
  let toolKey = parsed.tool.key;
  if (parsed.command === '.deobf') {
    // We need the input buffer to detect. Peek at the attachment/URL first.
    // obtainInput downloads it; we detect after download but before runTool.
  }

  let status;
  let tempDir;
  try {
    // Send Components V2 processing message.
    const displayEngine = parsed.command === '.deobf' ? 'Auto-detect' : parsed.tool.label;
    status = await sendProcessing(message, displayEngine, choice.kind === 'attachment' ? choice.attachment.name : 'input', lang);

    const input = await obtainInput(choice, config.maxInputBytes);
    if (!input.buffer.length || input.buffer.includes(0)) {
      throw new Error(t('err_empty_file', lang));
    }

    if (parsed.command === '.detect') {
      let source;
      try { source = new TextDecoder('utf-8', { fatal: true }).decode(input.buffer); }
      catch { throw Object.assign(new Error('invalid UTF-8'), { code: 'INVALID_UTF8' }); }
      const report = await detectStatic(source, { timeoutMs: Math.min(config.processTimeoutMs, 15000) });
      const lines = [`# ${t('detect_title', lang)}`];
      if (report.status !== 'identified') lines.push(t(`detect_${report.status}`, lang));
      for (const candidate of report.candidates) {
        lines.push(t('detect_candidate', lang, { family: candidate.family, confidence: t(`detect_${candidate.confidence}`, lang) }));
        for (const item of candidate.evidence) lines.push(`• ${t(`detect_${item}`, lang)}`);
      }
      lines.push('', t('detect_disclaimer', lang));
      const { ContainerBuilder, TextDisplayBuilder } = require('discord.js');
      const container = new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(lines.join('\n')));
      await safeEdit(status, { components: [container.toJSON()], allowedMentions: { parse: [] } }, lines.join('\n'));
      return;
    }

    // A report is not a payload, even if quoted disassembly contains a wrapper.
    if (['.hec', '.deobf'].includes(parsed.command)) {
      const head = input.buffer.subarray(0, 256).toString('utf8').replace(/^[\uFEFF\r\n\t ]+/, '');
      if (head.startsWith('STATIC ANALYSIS ONLY — NOT A DECOMPILED PROGRAM') ||
          head.startsWith('-- STATIC PARTIAL ANALYSIS ONLY — not a reconstructed executable program') ||
          head.startsWith('HERCULES CONSTANTS ONLY — NOT A DECOMPILED PROGRAM') ||
          head.startsWith('-- PARTIAL, UNVERIFIED CODE CANDIDATE; NOT THE ORIGINAL PROGRAM.')) {
        throw Object.assign(new Error('Hercules static report input'), { code: 'HERCULES_ANALYSIS_REPORT' });
      }
    }

    // Auto-detect engine for .deobf from the downloaded source.
    if (parsed.command === '.deobf') {
      toolKey = detectEngine(input.buffer);
    }

    tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'deobfs-bot-'));
    await fs.promises.chmod(tempDir, 0o700);
    const inputPath = path.join(tempDir, `input${path.extname(input.name).toLowerCase()}`);
    const outputExtension = parsed.trace ? '.json' : outputExtensionFor(TOOLS[parsed.command] || { outputExtension: '.lua' }, input.name);
    const outputName = safeOutputName(input.name, outputExtension);
    const outputPath = path.join(tempDir, outputName);
    await fs.promises.writeFile(inputPath, input.buffer, { mode: 0o600 });

    const startedAt = Date.now();
    let toolResult;
    toolResult = await runTool(toolKey, inputPath, outputPath, {
      tmpDir: tempDir,
      timeoutMs: config.processTimeoutMs,
      runtime: toolKey === 'dump' ? parsed.runtime : undefined,
      exploreEvents: toolKey === 'dump' && parsed.exploreEvents === true,
      trace: toolKey === 'dump' && parsed.trace === true,
      profile: toolKey === 'dump' ? parsed.profile : undefined,
      scheduler: toolKey === 'dump' ? parsed.scheduler : undefined,
      maxOutputBytes: config.maxOutputBytes,
      geminiApiKey: config.geminiApiKey,
      geminiModel: config.geminiModel,
      geminiEndpoint: config.geminiEndpoint,
      onGeminiWarning: (warning) => console.warn(`[${toolKey}] ${warning}`),
    });
    const durationMs = Date.now() - startedAt;
    const partialAnalysis = toolKey === 'hercules' && toolResult?.partialAnalysis === true;
    const resultPath = partialAnalysis ? toolResult.outputPath : outputPath;
    const resultName = partialAnalysis ? safeOutputName(input.name, '.txt', toolResult?.partialKind === 'candidate' ? '.candidate' : '.constants') : outputName;

    const stat = await fs.promises.stat(resultPath);
    const result = {
      success: !partialAnalysis,
      partialAnalysis,
      partialKind: partialAnalysis ? toolResult.partialKind : undefined,
      analysisStatus: partialAnalysis ? toolResult.analysisStatus : undefined,
      engine: toolKey,
      originalFilename: input.name,
      outputFilename: resultName,
      outputFilePath: resultPath,
      outputFileId: resultName,
      durationMs,
      size: stat.size,
      syntax: ['lua51', 'lua52', 'lua53', 'lua54', 'luau'].includes(toolResult?.syntax) ? toolResult.syntax : undefined,
    };

    if (toolResult?.formattingWarning) {
      result.formattingWarning = true;
      result.note = t('status_format_warning', lang);
    }

    // `.dump` output is generated from observed behaviour, so the user is told
    // explicitly what they are looking at instead of being left to assume it is
    // the recovered original.
    if (toolKey === 'f77') {
      result.note = [t('status_77_note', lang),
        toolResult?.formattingWarning ? t('status_77_lua52_note', lang) : null,
        toolResult?.structuredGotos ? t('status_77_structured', lang) : null,
        toolResult?.pureStrings ? t('status_77_pure_strings', lang) : null,
        toolResult?.cleanupApplied ? t('status_77_cleaner', lang) : null,
        toolResult?.cleanupFailed ? t('status_77_cleaner_failed', lang) : null,
        toolResult?.sourceRecovery ? t('status_77_cleaner_recovery', lang) : null,
        toolResult?.ambiguousHandler ? t('status_77_ambiguous_handler', lang) : null].filter(Boolean).join('\n\n');
      result.reviewWarning = true;
    }
    if (toolKey === 'hercules') result.note = t(partialAnalysis ? (toolResult?.partialKind === 'candidate' ? 'status_hercules_candidate_note' : 'status_hercules_partial_note') : 'status_hercules_note', lang);
    if (toolKey === 'clyde') {
      result.note = [toolResult?.formattingWarning ? t('status_format_preserved', lang) : null, clydeReviewNote(toolResult?.clydeReview, lang)].filter(Boolean).join('\n\n');
      result.reviewWarning = !Array.isArray(toolResult?.clydeReview) || toolResult.clydeReview.length > 0;
    }
    if (toolKey === 'wearedevs' || toolKey === 'rbxlol') {
      result.note = [toolResult?.formattingWarning ? t('status_format_warning', lang) : null,
        engineReviewNote(toolKey, toolResult?.engineReview, lang)].filter(Boolean).join('\n\n');
      result.reviewWarning = !Array.isArray(toolResult?.engineReview) || toolResult.engineReview.length > 0;
    }
    if (toolKey === 'dump') {
      result.engine = 'dump';
      if (toolResult?.recoveredFrom === 'runtime-load' && toolResult?.layers && toolResult.layers.readable === false) {
        result.note = t('status_dump_note_chain_blocked', lang, {
          hints: (toolResult.layers.blocked || []).join(', ') || 'encoded layers',
        });
      } else if (toolResult?.recoveredFrom === 'runtime-chain') {
        result.note = t('status_dump_note_chain', lang, {
          count: toolResult.layers?.count ?? 0,
          sizes: (toolResult.layers?.sizes || []).join(' → '),
          reason: String(toolResult.layers?.stopped || '').slice(0, 120),
        });
      } else if (toolResult?.recoveredFrom === 'runtime-load') {
        result.note = t('status_dump_note_runtime', lang);
      } else if (parsed.trace) {
        result.note = t('status_dump_trace', lang);
      } else {
        result.note = t('status_dump_note', lang, { lines: toolResult?.stats?.lines ?? 0 });
        if (parsed.exploreEvents) result.note += '\n' + t('status_dump_explore', lang);
      }
    }
    await sendResult(status, result, lang, { path: resultPath, name: resultName });
  } catch (error) {
    const diagnostic = f77FailureLog(error) || ironveilFailureLog(error) || herculesFailureLog(error);
    if (diagnostic) console.warn(diagnostic);
    const text = userError(error, lang);
    if (status) await sendError(status, text, lang);
    else await sendError(message, text, lang);
  } finally {
    if (tempDir) await fs.promises.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    activeUsers.delete(message.author.id);
    activeJobs = Math.max(0, activeJobs - 1);
  }
}

async function start() {
  if (!config.token) throw new Error('Set DISCORD_TOKEN in DiscordBot/.env or hosting environment variables.');
  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.DirectMessages, GatewayIntentBits.MessageContent],
    partials: [Partials.Channel],
  });
  client.once('ready', (readyClient) => console.log(`Deobfuscations bot ready as ${readyClient.user.tag}`));
  client.on('messageCreate', (message) => { handleMessage(message).catch((error) => console.error('Message handler failed:', error.message)); });
  client.on('error', (error) => console.error('Discord client error:', error.message));
  const isReady = trackDiscordReadiness(client);
  const stopWatchdog = startReadinessWatchdog({
    isReady,
    onTimeout: () => { console.error('Discord has been unready for 10 minutes; exiting for restart.'); process.exit(1); },
  });
  let healthServer;
  try {
    if (process.env.PORT !== undefined) {
      const raw = process.env.PORT;
      if (!/^[1-9]\d*$/.test(raw) || Number(raw) > 65535) throw new Error('PORT must be a valid TCP port.');
      healthServer = await startHealthServer({ port: Number(raw), isReady });
      // Avoid hiding server errors or exposing request details.
      healthServer.on('error', error => { console.error('Health server error:', error.message); process.exit(1); });
    }
    await client.login(config.token);
  } catch (error) {
    stopWatchdog();
    if (healthServer) await new Promise(resolve => healthServer.close(resolve));
    client.destroy();
    throw error;
  }
  const shutdown = () => {
    stopWatchdog();
    client.destroy();
    if (healthServer) healthServer.close();
    process.exit(0);
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

if (require.main === module) {
  start().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = {
  clydeReviewNote,
  engineReviewNote,
  f77FailureLog,
  handleMessage,
  outputExtensionFor,
  safeOutputName,
  userError,
  detectEngine,
  IS_COMPONENTS_V2,
  isToolCommand,
};
