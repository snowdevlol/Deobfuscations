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

// ---------- Formatting vocabulary ----------
// One place decides how a heading, a label, a quote and small print look, so
// every container reads the same way:
//   ##      the one heading of a message
//   ###     a section inside it
//   > ...   an emphasised statement (a warning, a note, a summary line)
//   **__x__**  a label that must not be missed
//   -#      meta: engine, file, duration, counts
// Colors are deliberately absent: the layout carries the hierarchy, and a
// colored bar next to every reply is noise.
/** `icon text`, or just `text` when the pack does not cover that slot. */
function withIcon(iconName, text) {
  const mark = icon(iconName);
  return mark ? `${mark} ${text}` : String(text);
}

function h2(iconName, text) {
  return `## ${withIcon(iconName, text)}`;
}

function h3(text) {
  return `### ${text}`;
}

function label(text) {
  return `**__${text}__**`;
}

function small(text) {
  return `-# ${text}`;
}

/** A blockquote: every line gets the marker, or only the first one is quoted. */
function quote(text) {
  return String(text || '')
    .split('\n')
    .map((line) => (line ? `> ${line}` : '>'))
    .join('\n');
}

function metaLine(parts) {
  return small(parts.filter(Boolean).join('  ·  '));
}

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
      new TextDisplayBuilder().setContent(`${h2('busy', t('status_received', lang))}\n${quote(queued ? t('job_queued', lang) : t('status_processing', lang, { engine }))}`)
    )
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(metaLine([
        withIcon('engine', t('status_engine', lang, { engine: escapeMarkdown(String(engine)) })),
        withIcon('file', t('status_filename', lang, { filename: displayFilename(filename) })),
      ]))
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
  const statusSlot = result.inspectionOnly || result.partialAnalysis || result.reviewWarning || result.formattingWarning
    ? 'warn' : result.success ? 'done' : 'fail';

  // One meta line instead of three stacked ones: the hierarchy is the heading,
  // then the facts, then the optional detail, and a divider marks the boundary.
  const meta = [
    withIcon('engine', t('status_engine', lang, { engine: escapeMarkdown(String(result.engine)) })),
    withIcon('file', t('status_filename', lang, { filename: displayFilename(result.originalFilename) })),
    withIcon('time', t('status_duration', lang, { duration: result.durationMs })),
  ];

  const lines = [
    h2(statusSlot, statusText),
    metaLine(meta),
  ];

  if (result.partialAnalysis && ['PARTIAL_SUCCESS', 'UNSUPPORTED_OPCODE', 'RECONSTRUCTION_ERROR'].includes(result.analysisStatus)) {
    lines.push(`Status: ${result.analysisStatus}`);
  }
  if (result.outputFilename) {
    lines.push(small(withIcon('out', t('status_output', lang, { filename: displayFilename(result.outputFilename) }))));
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
  container.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true));

  for (const name of attachmentNames) container.addFileComponents(new FileBuilder().setURL(`attachment://${name}`));
  return [container];
}

// `message` is already the localized, user-safe text chosen by userError().
// It must not be paired with the generic "internal error" heading: doing so
// turned every engine failure (e.g. an unsupported Clyde VM variant) into
// "An internal error occurred", which hides the real stage and reason.
function buildErrorContainer(message, lang, t) {
  const detail = escapeMarkdown(String(message ?? '').trim().slice(0, 1800));
  const container = new ContainerBuilder()
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`${h2('fail', t('status_failed', lang))}\n${quote(detail || t('err_internal_error', lang))}`)
    );

  return [container];
}

function buildDetectionContainer(report, lang, t, action = null) {
  const candidates = Array.isArray(report?.candidates) ? report.candidates : [];
  const status = ['identified', 'unknown', 'conflict'].includes(report?.status) ? report.status : 'unknown';
  const lines = [h2('scan', t('detect_title', lang))];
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
    ['rbxlol', 'Rbx.lol', ButtonStyle.Primary], ['hercules', 'Hercules', ButtonStyle.Danger], ['obscura', 'Obscura VM', ButtonStyle.Success],
    ['luast', 'Luast', ButtonStyle.Success], ['clyde', 'Clyde', ButtonStyle.Secondary],
    ['moonsecv2', 'MoonSec V2', ButtonStyle.Primary], ['moonsec', 'MoonSec V3', ButtonStyle.Primary],
    ['wearedevs', 'WeAreDevs', ButtonStyle.Success], ['luaobfuscator', 'LuaObfuscator', ButtonStyle.Danger],
    ['ironveil', 'IronVeil', ButtonStyle.Secondary], ['f77', '77Fuscator', ButtonStyle.Secondary],
    ['ironbrew2', 'IronBrew 2', ButtonStyle.Secondary], ['azt', 'AZT', ButtonStyle.Secondary], ['phs1xo', 'PHS1XO', ButtonStyle.Secondary], ['psu', 'PSU', ButtonStyle.Secondary], ['goofy', 'Goofy v11', ButtonStyle.Secondary], ['exfuscator', 'ExFuscator', ButtonStyle.Secondary], ['eat', 'Eatfuscator', ButtonStyle.Secondary], ['xhider', 'XHider', ButtonStyle.Secondary], ['luraph', 'Luraph 14.3 / 14.7 (experimental)', ButtonStyle.Secondary], ['25ms', '25ms (experimental)', ButtonStyle.Secondary], ['snowveil', 'SnowVeil', ButtonStyle.Secondary], ['mnv', 'MoonVeil v1.4.5', ButtonStyle.Secondary], ['wynfuscate', 'wYnFuscate', ButtonStyle.Secondary],
  ];
  const conflict = report?.status === 'conflict' ? `\n${t('detect_conflict', lang)}` : '';
  const container = new ContainerBuilder()
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(
      `${h2('pick', t('detect_select_title', lang))}\n\n__${t('detect_select_body', lang)}__\n\n**${t('detect_select_evidence', lang, { evidence })}**${conflict}\n${small(t('detect_disclaimer', lang))}`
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
  const lines = [h2('pick', `${t('emojis_title', lang)}  ·  ${t(scope === 'server' ? 'emojis_scope_server' : 'emojis_scope_app', lang)}`)];
  const nameList = (names) => names.join(', ');
  const emojis = Array.isArray(report.emojis) ? report.emojis : [];

  if (report.error === 'EMOJI_PERMISSION' || report.error === 'EMOJI_BOT_PERMISSION') {
    lines.push(withIcon('fail', t(report.error === 'EMOJI_PERMISSION' ? 'emojis_permission' : 'emojis_bot_permission', lang)));
  } else if (report.error === 'EMOJI_PACK_TOO_BIG') {
    lines.push(withIcon('fail', t('emojis_pack_too_big', lang)));
  } else if (report.error) {
    const code = report.errorDetail ? `${report.error} ${report.errorDetail}` : String(report.error);
    lines.push(withIcon('fail', t('emojis_error', lang, { code })));
  } else if (report.reason) {
    const key = report.reason === 'no-pack' ? 'emojis_no_pack'
      : report.reason === 'no-guild' ? 'emojis_no_guild' : 'emojis_invalid';
    lines.push(withIcon('fail', t(key, lang, { usage: t('emojis_usage', lang) })));
  } else if (report.action === 'list') {
    if (!emojis.length) lines.push(small(withIcon('empty', t(scope === 'server' ? 'emojis_empty_server' : 'emojis_empty', lang))));
    else lines.push(t('emojis_list', lang, { count: emojis.length, names: nameList(emojis.map((emoji) => emoji.name)) }));
  } else if (report.action === 'delete' || report.action === 'purge') {
    const removed = report.removed || [];
    if (removed.length) lines.push(withIcon('done', t('emojis_removed', lang, { count: removed.length, names: nameList(removed) })));
    else lines.push(small(withIcon('info', t('emojis_none_changed', lang))));
    if (report.missing?.length) lines.push(small(withIcon('warn', t('emojis_missing', lang, { names: nameList(report.missing) }))));
  } else {
    if (report.added?.length) lines.push(withIcon('done', t('emojis_added', lang, { count: report.added.length, names: nameList(report.added) })));
    if (report.removed?.length) lines.push(withIcon('out', t('emojis_removed', lang, { count: report.removed.length, names: nameList(report.removed) })));
    if (report.kept?.length) lines.push(small(withIcon('info', t('emojis_kept', lang, { count: report.kept.length }))));
    if (report.capped?.length) {
      lines.push(withIcon('warn', t('emojis_capped', lang, { count: report.capped.length, limit: report.limit, names: nameList(report.capped) })));
    }
    if (report.skipped?.length) {
      lines.push(small(withIcon('warn', t('emojis_skipped', lang, { names: nameList(report.skipped.map((entry) => entry.file)) }))));
    }
    if (!report.added?.length && !report.removed?.length) lines.push(small(withIcon('info', t('emojis_none_changed', lang))));
  }
  lines.push('', `-# ${t('emojis_usage', lang)}`);
  return [new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(boundText(lines.join('\n'))))];
}

function boundText(text) {
  return text.length > 3900 ? `${text.slice(0, 3899)}…` : text;
}

/** The help text, grouped. A group is never split unless it alone is too big. */
function helpSections(lang, t) {
  const line = (key) => small(t(key, lang));
  return [
    { title: t('help_category_start', lang) || 'Start', icon: 'info', lines: [line('help_cmd_help'), line('help_cmd_ping'), line('help_cmd_status'), line('help_cmd_get')] },
    { title: t('help_category_language', lang), icon: 'lang', lines: [line('help_cmd_leg')] },
    { title: t('help_category_deobfuscation', lang), icon: 'engine', lines: [
      line('help_cmd_deobf'), line('help_cmd_detect'), line('help_cmd_decomplier'), line('help_cmd_support'),
    ] },
    { title: t('help_category_bytecode', lang) || 'Bytecode', icon: 'bytecode', lines: [line('help_cmd_luac'), line('help_cmd_lbc')] },
    { title: t('help_category_vm', lang) || 'VM families', icon: 'vm', lines: [
      line('help_cmd_lob'), line('help_cmd_hec'), line('help_cmd_ib2'), line('help_cmd_irv'), line('help_cmd_lus'),
      line('help_cmd_gof'), line('help_cmd_psu'), line('help_cmd_exf'), line('help_cmd_exfenv'), line('help_cmd_mnv'),
      line('help_cmd_eat'), line('help_cmd_xh'), line('help_cmd_lph'), line('help_cmd_phs'), line('help_cmd_azt'),
      line('help_cmd_obs'), line('help_cmd_obsc'),
    ] },
    { title: t('help_category_modern', lang) || 'Modern', icon: 'shield', lines: [
      line('help_cmd_wrd'), line('help_cmd_25ms'), line('help_cmd_wyn'), line('help_cmd_77'), line('help_cmd_clyd'),
      line('help_cmd_ms2'), line('help_cmd_ms3'), line('help_cmd_msc'), line('help_cmd_rbx'), line('help_cmd_dump'), line('help_cmd_snv'),
    ] },
    { title: t('help_category_tools', lang) || 'Tools', icon: 'tools', lines: [
      line('help_cmd_format'), line('help_cmd_rename'), line('help_cmd_reconstruct'), line('help_cmd_emojis'),
      line('help_cmd_access'), line('help_cmd_guard'), line('help_cmd_monitoring'), line('help_setup'),
    ] },
  ];
}

const HELP_BUDGET = 3300;

/**
 * Pages of help, one container each.
 *
 * The full list is ~6,000 characters, which is more than one message may carry,
 * so it is paginated instead of truncated: every page is a heading, its
 * sections, and a navigation row.
 */
function buildHelpPages(lang, t, page = 0) {
  const sections = helpSections(lang, t);
  const pages = [];
  let current = { blocks: [], size: 0 };
  const push = (block) => {
    if (current.size + block.length + 1 > HELP_BUDGET && current.blocks.length) {
      pages.push(current);
      current = { blocks: [], size: 0 };
    }
    current.blocks.push(block);
    current.size += block.length + 1;
  };
  for (const section of sections) {
    push(`\n${h3(withIcon(section.icon, section.title))}\n${section.lines.join('\n')}`);
  }
  if (current.blocks.length) pages.push(current);
  const total = Math.max(1, pages.length);
  const index = Math.min(Math.max(Number(page) || 0, 0), total - 1);

  return {
    page: index,
    total,
    containers: buildHelpPageContainers(pages, index, total, lang, t),
  };
}

function buildHelpPageContainers(pages, index, total, lang, t) {
  const chosen = pages[index] || pages[0] || { blocks: [] };
  const head = [
    h2('help', t('help_title', lang)),
    pageHeader(t('help_description', lang), index, total),
    '',
  ];
  const tail = [
    '',
    quote(t('help_limits', lang)),
    small(t('help_file_input', lang)),
    small([t('help_supported_languages', lang), t('help_default_language', lang)].join('  ·  ')),
  ];
  const body = [...head, ...chosen.blocks, ...tail].join('\n').replace(/\n{3,}/g, '\n\n');
  const chunks = [];
  let buffer = '';
  for (const line of body.split('\n')) {
    if (buffer.length + line.length + 1 > 3900) { chunks.push(buffer); buffer = line; }
    else buffer = buffer ? `${buffer}\n${line}` : line;
  }
  if (buffer) chunks.push(buffer);

  const container = new ContainerBuilder().addTextDisplayComponents(...chunks.map((chunk) => new TextDisplayBuilder().setContent(chunk)));
  if (total > 1) {
    container.addActionRowComponents(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`help-page:${Math.max(0, index - 1)}`).setLabel('‹ Prev')
        .setStyle(ButtonStyle.Secondary).setDisabled(index === 0),
      new ButtonBuilder().setCustomId('help-page:noop').setLabel(`${index + 1}/${total}`)
        .setStyle(ButtonStyle.Secondary).setDisabled(true),
      new ButtonBuilder().setCustomId(`help-page:${Math.min(total - 1, index + 1)}`).setLabel('Next ›')
        .setStyle(ButtonStyle.Secondary).setDisabled(index === total - 1),
    ));
  }
  return [container];
}

function pageHeader(description, index, total) {
  return `${quote(description)}${total > 1 ? `\n${small(`page ${index + 1}/${total}`)}` : ''}`;
}

function buildHelpContainer(lang, t, page = 0) {
  return buildHelpPages(lang, t, page).containers;
}

function buildSupportContainer(lang, t) {
  const lines = [
    h2('pick', t('support_title', lang)),
    '',
    h3(withIcon('engine', t('support_deobf_title', lang))),
    small(t('support_deobf_list', lang)),
    '',
    h3(withIcon('scan', t('support_detect_title', lang))),
    small(t('support_detect_list', lang)),
    '',
    quote(t('support_note', lang)),
    '',
    small(t('support_dump', lang)),
  ];
  return [new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(lines.join('\n')))];
}

function buildLanguageConfirmationContainer(lang, t, newLanguage) {
  const confirmKey = 'lang_set';

  const container = new ContainerBuilder()
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`${h2('done', t(confirmKey, lang))}\n\n__${t('help_supported_languages', lang)}__`)
    );

  return [container];
}

function buildLanguageInvalidContainer(lang, t) {
  const container = new ContainerBuilder()
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`${h2('fail', t('lang_invalid', lang))}\n\n__${t('help_supported_languages', lang)}__`)
    );

  return [container];
}

module.exports = {
  IS_COMPONENTS_V2,
  withIcon,
  buildProcessingContainer,
  buildResultContainer,
  buildEmojiContainer,
  buildErrorContainer,
  buildDetectionContainer,
  buildObfuscatorSelectionContainer,
  buildHelpContainer,
  buildHelpPages,
  buildSupportContainer,
  buildLanguageConfirmationContainer,
  buildLanguageInvalidContainer,
};
