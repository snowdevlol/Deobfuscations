'use strict';

const {
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  FileBuilder,
  SectionBuilder,
  ThumbnailBuilder,
  escapeMarkdown,
} = require('discord.js');

const { icon, iconUrl } = require('./icons');

const IS_COMPONENTS_V2 = true;

// ---------- Centralized Components V2 builders ----------
// All user-facing UI goes through these builders. No traditional embeds, no embed colors.

// An uploaded filename is not a bot message: keep it on one bounded line and
// remove bidi controls that could disguise or reorder the surrounding status.
function displayFilename(value) {
  const text = String(value ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').slice(0, 120);
  return escapeMarkdown(text || 'input');
}

function buildProcessingContainer(engine, filename, lang, t, queued = false) {
  const container = new ContainerBuilder()
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`## ${icon('busy')} ${t('status_received', lang)}\n${queued ? t('job_queued', lang) : t('status_processing', lang, { engine })}`)
    )
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`-# ${icon('engine')} ${t('status_engine', lang, { engine: escapeMarkdown(String(engine)) })}  ·  ${icon('file')} ${t('status_filename', lang, { filename: displayFilename(filename) })}`)
    );

  return [container];
}

function buildResultContainer(result, lang, t, attachmentNames = []) {
  if (result.engine === 'ironbrew2') {
    const container = new ContainerBuilder();
    for (const name of attachmentNames) container.addFileComponents(new FileBuilder().setURL(`attachment://${name}`));
    if (!attachmentNames.length) container.addTextDisplayComponents(new TextDisplayBuilder().setContent(t('status_complete', lang)));
    return [container];
  }
  const statusText = result.partialAnalysis ? t(result.partialKind === 'azt-candidate' ? 'status_azt_partial' : result.partialKind === 'phs1xo-payload' ? 'status_phs_partial' : result.partialKind === 'luaobfuscator-analysis' ? 'status_lob_partial' : result.partialKind === 'exfuscator-candidate' ? 'status_exf_partial' : result.partialKind === 'goofy-final-candidate' ? 'status_goofy_final_partial' : result.partialKind === 'candidate' ? 'status_hercules_candidate' : 'status_hercules_partial', lang) : result.formattingWarning ? t('status_format_partial', lang) : result.reviewWarning ? t('status_clyde_partial', lang) : result.success ? t('status_complete', lang) : t('status_failed', lang);
  const statusIcon = result.inspectionOnly || result.partialAnalysis || result.reviewWarning || result.formattingWarning
    ? icon('warn') : result.success ? icon('done') : icon('fail');

  // One meta line instead of three stacked ones: the hierarchy is the heading,
  // then the facts, then the optional detail, and a divider marks the boundary.
  const meta = [
    `${icon('engine')} ${t('status_engine', lang, { engine: escapeMarkdown(String(result.engine)) })}`,
    `${icon('file')} ${t('status_filename', lang, { filename: displayFilename(result.originalFilename) })}`,
    `${icon('time')} ${t('status_duration', lang, { duration: result.durationMs })}`,
  ].join('  ·  ');

  const lines = [
    `## ${statusIcon} ${statusText}`,
    `-# ${meta}`,
  ];

  if (result.partialAnalysis && ['PARTIAL_SUCCESS', 'UNSUPPORTED_OPCODE', 'RECONSTRUCTION_ERROR'].includes(result.analysisStatus)) {
    lines.push(`Status: ${result.analysisStatus}`);
  }
  if (result.outputFilename) {
    lines.push(`-# ${icon('out')} ${t('status_output', lang, { filename: displayFilename(result.outputFilename) })}`);
  }
  const syntaxKey = { lua51: 'status_syntax_lua51', luau: 'status_syntax_luau', lua52: 'status_syntax_lua52' }[result.syntax];
  if (syntaxKey) lines.push(t(syntaxKey, lang));

  if (result.report) lines.push('', result.report);

  const header = lines.join('\n');
  const resultText = result.note ? `${header}\n\n${result.note}` : header;
  const bound = text => text.length > 3900 ? text.slice(0, 3899) + '…' : text;
  const thumb = iconUrl(result.success ? 'done' : 'fail');
  // Keep the compact report visible without displacing detailed engine warnings.
  const textParts = result.report && result.note && resultText.length > 3900
    ? [bound(header), bound(String(result.note))] : [bound(resultText)];
  const container = new ContainerBuilder();
  // A pack icon rides on the heading as a section thumbnail; without a pack the
  // heading is a plain text display and nothing changes.
  if (thumb && textParts.length) {
    container.addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(textParts[0]))
        .setThumbnailAccessory(new ThumbnailBuilder().setURL(thumb))
    );
    if (textParts.length > 1) {
      container.addTextDisplayComponents(...textParts.slice(1).map(text => new TextDisplayBuilder().setContent(text)));
    }
  } else {
    container.addTextDisplayComponents(...textParts.map(text => new TextDisplayBuilder().setContent(text)));
  }
  // A single accent line separates done / review / failed without a colour that
  // contradicts the heading.
  container.setAccentColor(result.partialAnalysis || result.reviewWarning || result.formattingWarning || result.inspectionOnly
    ? 0xE0A030 : result.success ? 0x3BA55D : 0xE74C3C);
  container.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true));

  for (const name of attachmentNames) container.addFileComponents(new FileBuilder().setURL(`attachment://${name}`));
  return [container];
}

// `message` is already the localized, user-safe text chosen by userError().
// It must not be paired with the generic "internal error" heading: doing so
// turned every engine failure (e.g. an unsupported Clyde VM variant) into
// "❌ An internal error occurred", which hides the real stage and reason.
function buildErrorContainer(message, lang, t) {
  const detail = escapeMarkdown(String(message ?? '').trim().slice(0, 1800));
  const container = new ContainerBuilder()
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`## ${icon('fail')} ${t('status_failed', lang)}\n-# ${icon('info')} ${detail || t('err_internal_error', lang)}`)
    );

  return [container];
}

function buildDetectionContainer(report, lang, t, action = null) {
  const candidates = Array.isArray(report?.candidates) ? report.candidates : [];
  const status = ['identified', 'unknown', 'conflict'].includes(report?.status) ? report.status : 'unknown';
  const lines = [`## ${icon('scan')} ${t('detect_title', lang)}`];
  if (status !== 'identified' || !candidates.length) lines.push(`__${t(`detect_${status === 'identified' ? 'unknown' : status}`, lang)}__`);
  for (const candidate of candidates) {
    lines.push(`**${t('detect_candidate', lang, { family: candidate.family, confidence: t(`detect_${candidate.confidence}`, lang) })}**`);
    for (const item of candidate.evidence || []) lines.push(`• ${t(`detect_${item}`, lang)}`);
  }
  lines.push('', `-# ${t('detect_disclaimer', lang)}`);
  if (action?.reason) lines.push(`-# ${t(action.reason, lang)}`);
  // Text displays have a size limit. Split at line boundaries rather than
  // silently hiding evidence or conflicting candidates.
  const chunks = [];
  for (const line of lines) {
    if (!chunks.length || chunks[chunks.length - 1].length + line.length + 1 > 3800) chunks.push(line);
    else chunks[chunks.length - 1] += `\n${line}`;
  }
  const container = new ContainerBuilder().addTextDisplayComponents(...chunks.map(chunk => new TextDisplayBuilder().setContent(chunk)));
  if (action) {
    container.addActionRowComponents(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`detect-deobf:${action.token || 'unavailable'}:auto`)
        .setLabel('Deobfuscation').setStyle(ButtonStyle.Primary).setDisabled(!action.token)
    ));
  }
  return [container];
}

function buildObfuscatorSelectionContainer(report, lang, t, token, recommendedTool = null) {
  const candidates = Array.isArray(report?.candidates) ? report.candidates : [];
  const evidence = candidates.length
    ? candidates.map(candidate => `${candidate.family} (${t(`detect_${candidate.confidence}`, lang)})`).join(', ')
    : t('detect_unknown', lang);
  const engines = [
    ['rbxlol', 'Rbx.lol', ButtonStyle.Primary], ['hercules', 'Hercules', ButtonStyle.Danger],
    ['luast', 'Luast', ButtonStyle.Success], ['clyde', 'Clyde', ButtonStyle.Secondary],
    ['moonsecv2', 'MoonSec V2', ButtonStyle.Primary], ['moonsec', 'MoonSec V3', ButtonStyle.Primary],
    ['wearedevs', 'WeAreDevs', ButtonStyle.Success], ['luaobfuscator', 'LuaObfuscator', ButtonStyle.Danger],
    ['ironveil', 'IronVeil', ButtonStyle.Secondary], ['f77', '77Fuscator', ButtonStyle.Secondary],
    ['ironbrew2', 'IronBrew 2', ButtonStyle.Secondary], ['azt', 'AZT', ButtonStyle.Secondary], ['phs1xo', 'PHS1XO', ButtonStyle.Secondary], ['psu', 'PSU', ButtonStyle.Secondary], ['goofy', 'Goofy v11', ButtonStyle.Secondary], ['exfuscator', 'ExFuscator', ButtonStyle.Secondary], ['eat', 'Eatfuscator', ButtonStyle.Secondary], ['xhider', 'XHider', ButtonStyle.Secondary], ['luraph', 'Luraph 14.3 / 14.7 (experimental)', ButtonStyle.Secondary], ['25ms', '25ms (experimental)', ButtonStyle.Secondary], ['snowveil', 'SnowVeil', ButtonStyle.Secondary], ['mnv', 'MoonVeil v1.4.5', ButtonStyle.Secondary], ['wynfuscate', 'wYnFuscate', ButtonStyle.Secondary],
  ];
  const conflict = report?.status === 'conflict' ? `\n${t('detect_conflict', lang)}` : '';
  const container = new ContainerBuilder()
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(
      `# ✨ ${t('detect_select_title', lang)}\n\n__${t('detect_select_body', lang)}__\n\n**${t('detect_select_evidence', lang, { evidence })}**${conflict}\n-# ${t('detect_disclaimer', lang)}`
    ))
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small));
  container.addActionRowComponents(new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`deobf-select:${token}:auto`).setLabel(t('detect_select_auto', lang))
      .setStyle(ButtonStyle.Primary).setDisabled(!recommendedTool)
  ));
  for (let i = 0; i < engines.length; i += 5) {
    const row = new ActionRowBuilder().addComponents(...engines.slice(i, i + 5).map(([key, label, style]) =>
      new ButtonBuilder().setCustomId(`deobf-select:${token}:${key}`).setLabel(label).setStyle(style)));
    container.addActionRowComponents(row);
  }
  return [container];
}

/**
 * The result of one `.emojis` action. Nothing here is a code block: names are
 * Discord emoji names (`[a-z0-9_]`), so they are safe as plain text.
 */
function buildEmojiContainer(report, lang, t) {
  const scope = report.scope === 'server' ? 'server' : 'application';
  const lines = [`## ${icon('pick')} ${t('emojis_title', lang)}  ·  ${t(scope === 'server' ? 'emojis_scope_server' : 'emojis_scope_app', lang)}`];
  const nameList = (names) => names.join(', ');
  const emojis = Array.isArray(report.emojis) ? report.emojis : [];

  if (report.error === 'EMOJI_PERMISSION' || report.error === 'EMOJI_BOT_PERMISSION') {
    lines.push(`${icon('fail')} ${t(report.error === 'EMOJI_PERMISSION' ? 'emojis_permission' : 'emojis_bot_permission', lang)}`);
  } else if (report.error === 'EMOJI_PACK_TOO_BIG') {
    lines.push(`${icon('fail')} ${t('emojis_pack_too_big', lang)}`);
  } else if (report.error) {
    // A failed call must not read as "nothing to change": that is how a wrong
    // scope or a missing permission went unnoticed.
    const code = report.errorDetail ? `${report.error} ${report.errorDetail}` : String(report.error);
    lines.push(`${icon('fail')} ${t('emojis_error', lang, { code })}`);
  } else if (report.reason) {
    const key = report.reason === 'no-pack' ? 'emojis_no_pack'
      : report.reason === 'no-guild' ? 'emojis_no_guild' : 'emojis_invalid';
    lines.push(`${icon('fail')} ${t(key, lang, { usage: t('emojis_usage', lang) })}`);
  } else if (report.action === 'list') {
    if (!emojis.length) lines.push(`-# ${icon('empty')} ${t(scope === 'server' ? 'emojis_empty_server' : 'emojis_empty', lang)}`);
    else lines.push(t('emojis_list', lang, { count: emojis.length, names: nameList(emojis.map((emoji) => emoji.name)) }));
  } else if (report.action === 'delete' || report.action === 'purge') {
    const removed = report.removed || [];
    if (removed.length) lines.push(`${icon('done')} ${t('emojis_removed', lang, { count: removed.length, names: nameList(removed) })}`);
    else lines.push(`-# ${icon('info')} ${t('emojis_none_changed', lang)}`);
    if (report.missing?.length) lines.push(`-# ${icon('warn')} ${t('emojis_missing', lang, { names: nameList(report.missing) })}`);
  } else {
    if (report.added?.length) lines.push(`${icon('done')} ${t('emojis_added', lang, { count: report.added.length, names: nameList(report.added) })}`);
    if (report.removed?.length) lines.push(`${icon('out')} ${t('emojis_removed', lang, { count: report.removed.length, names: nameList(report.removed) })}`);
    if (report.kept?.length) lines.push(`-# ${icon('info')} ${t('emojis_kept', lang, { count: report.kept.length })}`);
    if (report.capped?.length) {
      lines.push(`${icon('warn')} ${t('emojis_capped', lang, { count: report.capped.length, limit: report.limit, names: nameList(report.capped) })}`);
    }
    if (report.skipped?.length) {
      lines.push(`-# ${icon('warn')} ${t('emojis_skipped', lang, { names: nameList(report.skipped.map((entry) => entry.file)) })}`);
    }
    if (!report.added?.length && !report.removed?.length) lines.push(`-# ${icon('info')} ${t('emojis_none_changed', lang)}`);
  }
  lines.push('', `-# ${t('emojis_usage', lang)}`);
  return [new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(boundText(lines.join('\n'))))];
}

function boundText(text) {
  return text.length > 3900 ? `${text.slice(0, 3899)}…` : text;
}

function buildHelpContainer(lang, t) {
  const lines = [
    `# ${t('help_title', lang)}`,
    '',
    `__${t('help_description', lang)}__`,
    t('help_cmd_help', lang),
    t('help_cmd_get', lang),
    '',
    `## ${t('help_category_language', lang)}`,
    t('help_cmd_leg', lang),
    '',
    `## ${t('help_category_deobfuscation', lang)}`,
    t('help_cmd_deobf', lang),
    t('help_cmd_detect', lang),
    t('help_cmd_decomplier', lang),
    t('help_cmd_support', lang),
    t('help_cmd_luac', lang),
    t('help_cmd_lbc', lang),
    t('help_cmd_lob', lang),
    t('help_cmd_hec', lang),
    t('help_cmd_ib2', lang),
    t('help_cmd_irv', lang),
    t('help_cmd_lus', lang),
    t('help_cmd_obsc', lang),
    t('help_cmd_obs', lang),
    t('help_cmd_gof', lang),
    t('help_cmd_psu', lang),
    t('help_cmd_exf', lang),
    t('help_cmd_mnv', lang),
    t('help_cmd_eat', lang),
    t('help_cmd_xh', lang),
    t('help_cmd_lph', lang),
    t('help_cmd_phs', lang),
    t('help_cmd_azt', lang),
    t('help_cmd_wrd', lang),
    t('help_cmd_25ms', lang),
    t('help_cmd_wyn', lang),
    t('help_cmd_77', lang),
    t('help_cmd_clyd', lang),
    t('help_cmd_ms2', lang),
    t('help_cmd_msc', lang),
    t('help_cmd_ms3', lang),
    t('help_cmd_rbx', lang),
    t('help_cmd_dump', lang),
    t('help_cmd_snv', lang),
    t('help_cmd_exfenv', lang),
    t('help_cmd_format', lang),
    t('help_cmd_rename', lang),
    t('help_cmd_reconstruct', lang),
    '',
    t('help_file_input', lang),
    t('help_limits', lang),
    t('help_setup', lang),
    '',
    t('help_supported_languages', lang),
    t('help_default_language', lang),
  ];

  // Discord limits each text display to 4000 characters.
  const chunks = [''];
  for (const line of lines) {
    const i = chunks.length - 1;
    const next = chunks[i] ? chunks[i] + '\n' + line : line;
    if (next.length > 4000) chunks.push(line);
    else chunks[i] = next;
  }
  const container = new ContainerBuilder()
    .addTextDisplayComponents(...chunks.filter(Boolean).map(chunk => new TextDisplayBuilder().setContent(chunk)));

  return [container];
}

function buildSupportContainer(lang, t) {
  const lines = [
    `# ${t('support_title', lang)}`,
    `## ${t('support_deobf_title', lang)}`,
    t('support_deobf_list', lang),
    '',
    `## ${t('support_detect_title', lang)}`,
    t('support_detect_list', lang),
    '', `__${t('support_note', lang)}__`, '', t('support_dump', lang),
  ];
  return [new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(lines.join('\n')))];
}

function buildLanguageConfirmationContainer(lang, t, newLanguage) {
  const confirmKey = 'lang_set';

  const container = new ContainerBuilder()
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`# ✅ ${t(confirmKey, lang)}\n\n__${t('help_supported_languages', lang)}__`)
    );

  return [container];
}

function buildLanguageInvalidContainer(lang, t) {
  const container = new ContainerBuilder()
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`# ❌ ${t('lang_invalid', lang)}\n\n__${t('help_supported_languages', lang)}__`)
    );

  return [container];
}

module.exports = {
  IS_COMPONENTS_V2,
  buildProcessingContainer,
  buildResultContainer,
  buildEmojiContainer,
  buildErrorContainer,
  buildDetectionContainer,
  buildObfuscatorSelectionContainer,
  buildHelpContainer,
  buildSupportContainer,
  buildLanguageConfirmationContainer,
  buildLanguageInvalidContainer,
};
