'use strict';

// The bot's cards.
//
// `src/card.js` owns the shell — heading, subject, facts, blocks, id, divider,
// brand — so every message here is one layout: what changes between a result, an
// error and a detection report is the content, never the order. Builders return
// containers, and anything that is not text (buttons, files) is appended after
// the card body so the reading order stays heading → facts → blocks → footer.

const {
  ContainerBuilder,
  TextDisplayBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  FileBuilder,
  escapeMarkdown,
} = require('discord.js');

const { icon } = require('./icons');
const {
  card, cardBrand, fact, block, heading, bound, chunks,
} = require('./card');

const IS_COMPONENTS_V2 = true;

// ---------- Formatting vocabulary ----------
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
  return heading(text, iconName);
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

// An uploaded filename is not a bot message: keep it on one bounded line and
// remove bidi controls that could disguise or reorder the surrounding status.
function displayFilename(value) {
  const text = String(value ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').slice(0, 120);
  return escapeMarkdown(text || 'input');
}

/** One row of `• **Label** value`, from an already localised label/value pair. */
function row(labelText, value) {
  return fact(labelText, value);
}

/** A heading + quoted line: the compact card used for one-line answers. */
function simpleCard(containerOptions) {
  return card(containerOptions);
}

function buildProcessingContainer(engine, filename, lang, t, queued = false) {
  return [card({
    title: t('status_received', lang),
    tone: 'busy',
    blocks: [block(t('status_engine', lang, { engine: escapeMarkdown(String(engine)) }),
      queued ? t('job_queued', lang) : t('status_processing', lang, { engine: escapeMarkdown(String(engine)) }))],
    facts: [row(t('card_row_file', lang), `\`${displayFilename(filename)}\``)],
  })];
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

  // Facts, then the optional detail, then the footer: the same order as every
  // other card, so a result and a refusal read the same way.
  const facts = [
    row(t('card_row_engine', lang), escapeMarkdown(String(result.engine))),
    row(t('card_row_file', lang), `\`${displayFilename(result.originalFilename)}\``),
    row(t('card_row_duration', lang), `${result.durationMs}ms`),
  ];
  if (result.outputFilename) facts.push(row(t('card_row_output', lang), `\`${displayFilename(result.outputFilename)}\``));
  if (result.partialAnalysis && ['PARTIAL_SUCCESS', 'UNSUPPORTED_OPCODE', 'RECONSTRUCTION_ERROR'].includes(result.analysisStatus)) {
    facts.push(row(t('card_row_status', lang), result.analysisStatus));
  }
  const syntaxKey = { lua51: 'status_syntax_lua51', luau: 'status_syntax_luau', lua52: 'status_syntax_lua52' }[result.syntax];
  if (syntaxKey) facts.push(row(t('card_row_syntax', lang), t(syntaxKey, lang)));

  const blocks = [];
  if (result.report) blocks.push(block(t('card_block_report', lang), String(result.report)));
  if (result.note) blocks.push(block(t('card_block_note', lang), String(result.note)));

  return [card({
    title: statusText,
    tone: statusSlot,
    facts,
    blocks,
    files: attachmentNames.map((name) => new FileBuilder().setURL(`attachment://${name}`)),
  })];
}

// `message` is already the localized, user-safe text chosen by userError().
// It must not be paired with the generic "internal error" heading: doing so
// turned every engine failure (e.g. an unsupported Clyde VM variant) into
// "An internal error occurred", which hides the real stage and reason.
function buildErrorContainer(message, lang, t) {
  const detail = escapeMarkdown(String(message ?? '').trim().slice(0, 1800));
  return [card({
    title: t('status_failed', lang),
    tone: 'fail',
    blocks: [block(t('card_block_detail', lang), detail || t('err_internal_error', lang))],
  })];
}

function buildDetectionContainer(report, lang, t, action = null) {
  const candidates = Array.isArray(report?.candidates) ? report.candidates : [];
  const status = ['identified', 'unknown', 'conflict'].includes(report?.status) ? report.status : 'unknown';
  const facts = [row(t('card_row_verdict', lang), t(`detect_${status === 'identified' ? 'unknown' : status}`, lang))];
  // An evidence kind with no string of its own is written as words rather than
  // leaked as a translation key.
  const evidenceText = (item) => {
    const key = `detect_${item}`;
    const text = t(key, lang);
    return text === key
      ? String(item).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').toLowerCase()
      : text;
  };
  const blocks = [];
  for (const candidate of candidates) {
    const evidence = (candidate.evidence || []).map((item) => `• ${evidenceText(item)}`);
    blocks.push(block(
      t('detect_candidate', lang, { family: candidate.family, confidence: t(`detect_${candidate.confidence}`, lang) }),
      [candidate.family, ...evidence].filter(Boolean).join('\n')
    ));
  }
  if (action?.reason) facts.push(row(t('card_row_action', lang), t(action.reason, lang)));
  const rows = action ? [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`detect-deobf:${action.token || 'unavailable'}:auto`)
      .setLabel('Deobfuscation').setStyle(ButtonStyle.Primary).setDisabled(!action.token)
  )] : [];
  return [card({
    title: t('detect_title', lang),
    tone: status === 'identified' ? 'scan' : 'warn',
    facts,
    blocks: [...blocks, block(t('card_block_note', lang), t('detect_disclaimer', lang))],
    rows,
  })];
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
  const rows = [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`deobf-select:${token}:auto`).setLabel(t('detect_select_auto', lang))
        .setStyle(ButtonStyle.Primary).setDisabled(!recommendedTool)
    ),
  ];
  for (let i = 0; i < engines.length; i += 5) {
    rows.push(new ActionRowBuilder().addComponents(...engines.slice(i, i + 5).map(([key, label, style]) =>
      new ButtonBuilder().setCustomId(`deobf-select:${token}:${key}`).setLabel(label).setStyle(style))));
  }
  return [card({
    title: t('detect_select_title', lang),
    tone: 'pick',
    facts: [row(t('card_row_evidence', lang), `${evidence}${conflict}`)],
    blocks: [
      block(t('card_block_note', lang), t('detect_select_body', lang)),
      block(t('card_block_caution', lang), t('detect_disclaimer', lang)),
    ],
    rows,
  })];
}

/**
 * The result of one `.emojis` action. Nothing here is a code block: names are
 * Discord emoji names (`[a-z0-9_]`), so they are safe as plain text.
 */
function buildEmojiContainer(report, lang, t) {
  const scope = report.scope === 'server' ? 'server' : 'application';
  const nameList = (names) => names.join(', ');
  const emojis = Array.isArray(report.emojis) ? report.emojis : [];
  const facts = [row(t('card_row_scope', lang), t(scope === 'server' ? 'emojis_scope_server' : 'emojis_scope_app', lang))];
  const blocks = [];

  if (report.error === 'EMOJI_PERMISSION' || report.error === 'EMOJI_BOT_PERMISSION') {
    blocks.push(block(t('card_block_problem', lang), t(report.error === 'EMOJI_PERMISSION' ? 'emojis_permission' : 'emojis_bot_permission', lang)));
  } else if (report.error === 'EMOJI_PACK_TOO_BIG') {
    blocks.push(block(t('card_block_problem', lang), t('emojis_pack_too_big', lang)));
  } else if (report.error) {
    const code = report.errorDetail ? `${report.error} ${report.errorDetail}` : String(report.error);
    blocks.push(block(t('card_block_problem', lang), t('emojis_error', lang, { code })));
  } else if (report.reason) {
    const key = report.reason === 'no-pack' ? 'emojis_no_pack'
      : report.reason === 'no-guild' ? 'emojis_no_guild' : 'emojis_invalid';
    blocks.push(block(t('card_block_problem', lang), t(key, lang, { usage: t('emojis_usage', lang) })));
  } else if (report.action === 'list') {
    if (!emojis.length) facts.push(row(t('card_row_result', lang), t(scope === 'server' ? 'emojis_empty_server' : 'emojis_empty', lang)));
    else facts.push(row(t('card_row_count', lang), t('emojis_list', lang, { count: emojis.length, names: nameList(emojis.map((emoji) => emoji.name)) })));
  } else if (report.action === 'delete' || report.action === 'purge') {
    const removed = report.removed || [];
    facts.push(row(t('card_row_result', lang), removed.length
      ? t('emojis_removed', lang, { count: removed.length, names: nameList(removed) })
      : t('emojis_none_changed', lang)));
    if (report.missing?.length) facts.push(row(t('card_row_missing', lang), t('emojis_missing', lang, { names: nameList(report.missing) })));
  } else {
    if (report.added?.length) facts.push(row(t('card_row_added', lang), t('emojis_added', lang, { count: report.added.length, names: nameList(report.added) })));
    if (report.removed?.length) facts.push(row(t('card_row_removed', lang), t('emojis_removed', lang, { count: report.removed.length, names: nameList(report.removed) })));
    if (report.kept?.length) facts.push(row(t('card_row_kept', lang), String(report.kept.length)));
    if (report.capped?.length) {
      facts.push(row(t('card_row_capped', lang), t('emojis_capped', lang, { count: report.capped.length, limit: report.limit, names: nameList(report.capped) })));
    }
    if (report.skipped?.length) {
      facts.push(row(t('card_row_skipped', lang), nameList(report.skipped.map((entry) => entry.file))));
    }
    if (!report.added?.length && !report.removed?.length) facts.push(row(t('card_row_result', lang), t('emojis_none_changed', lang)));
  }
  blocks.push(block(t('card_block_usage', lang), t('emojis_usage', lang)));
  return [card({ title: t('emojis_title', lang), tone: 'pick', facts, blocks })];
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
  const push = (blockText) => {
    if (current.size + blockText.length + 1 > HELP_BUDGET && current.blocks.length) {
      pages.push(current);
      current = { blocks: [], size: 0 };
    }
    current.blocks.push(blockText);
    current.size += blockText.length + 1;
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
  const body = chosen.blocks.join('\n').replace(/\n{3,}/g, '\n\n');
  const rows = total > 1 ? [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`help-page:${Math.max(0, index - 1)}`).setLabel('‹ Prev')
      .setStyle(ButtonStyle.Secondary).setDisabled(index === 0),
    new ButtonBuilder().setCustomId('help-page:noop').setLabel(`${index + 1}/${total}`)
      .setStyle(ButtonStyle.Secondary).setDisabled(true),
    new ButtonBuilder().setCustomId(`help-page:${Math.min(total - 1, index + 1)}`).setLabel('Next ›')
      .setStyle(ButtonStyle.Secondary).setDisabled(index === total - 1),
  )] : [];
  return [card({
    title: t('help_title', lang),
    tone: 'help',
    lead: quote(t('help_description', lang)) + (total > 1 ? `\n${small(`page ${index + 1}/${total}`)}` : ''),
    facts: [],
    blocks: [
      body.trim(),
      block(t('card_block_limits', lang), t('help_limits', lang)),
      block(t('card_block_input', lang), [t('help_file_input', lang), t('help_supported_languages', lang), t('help_default_language', lang)].join('\n')),
    ],
    rows,
  })];
}

function buildHelpContainer(lang, t, page = 0) {
  return buildHelpPages(lang, t, page).containers;
}

function buildSupportContainer(lang, t) {
  return [card({
    title: t('support_title', lang),
    tone: 'pick',
    blocks: [
      block(t('support_deobf_title', lang), t('support_deobf_list', lang)),
      block(t('support_detect_title', lang), t('support_detect_list', lang)),
      block(t('card_block_note', lang), [t('support_note', lang), t('support_dump', lang)].join('\n')),
    ],
  })];
}

/** `.ping`: the measurements, as facts rather than one run-on line. */
function buildPingContainer(ping, lang, t, formatDuration) {
  const facts = [
    row(t('card_row_gateway', lang), ping.gateway === null ? 'n/a' : `${ping.gateway} ms`),
    row(t('card_row_roundtrip', lang), ping.roundTrip === null ? 'n/a' : `${ping.roundTrip} ms`),
  ];
  if (Number.isFinite(ping.uptimeMs)) facts.push(row(t('card_row_uptime', lang), formatDuration(ping.uptimeMs)));
  if (ping.queue) {
    facts.push(row(t('card_row_worker', lang), t(ping.queue.running ? 'card_worker_busy' : 'card_worker_idle', lang, {
      waiting: ping.queue.waiting, max: ping.queue.maxWaiting,
    })));
  }
  if (ping.cooldownMs > 0) facts.push(row(t('card_row_cooldown', lang), formatDuration(ping.cooldownMs)));
  return [card({ title: t('ping_local', lang), tone: 'done', facts })];
}

/** `.status`: engine state per section, each section a quoted block. */
function buildStatusContainer(report, lang, t) {
  const counts = report?.counts || { working: 0, partial: 0, development: 0 };
  const facts = [
    row(t('card_row_working', lang), String(counts.working)),
    row(t('card_row_partial', lang), String(counts.partial)),
    row(t('card_row_development', lang), String(counts.development)),
  ];
  const blocks = [];
  for (const section of report?.sections || []) {
    const lines = (section.entries || []).map((entry) => {
      const state = entry.missing
        ? t('card_entry_needs', lang, { missing: entry.missing })
        : t(`card_state_${entry.state}`, lang) === `card_state_${entry.state}`
          ? String(entry.state || '') : t(`card_state_${entry.state}`, lang);
      return `${entry.command}${state ? ` — ${state}` : ''}`;
    });
    blocks.push(block(section.title, lines.join('\n')));
  }
  return [card({ title: t('card_title_status', lang), tone: 'engine', facts, blocks })];
}

function buildLanguageConfirmationContainer(lang, t, newLanguage) {
  return [card({
    title: t('lang_set', lang),
    tone: 'done',
    facts: [row(t('card_row_languages', lang), t('help_supported_languages', lang))],
  })];
}

function buildLanguageInvalidContainer(lang, t) {
  return [card({
    title: t('lang_invalid', lang),
    tone: 'fail',
    facts: [row(t('card_row_languages', lang), t('help_supported_languages', lang))],
  })];
}

module.exports = {
  IS_COMPONENTS_V2,
  withIcon,
  h2,
  h3,
  label,
  small,
  quote,
  metaLine,
  row,
  simpleCard,
  cardBrand,
  buildProcessingContainer,
  buildResultContainer,
  buildEmojiContainer,
  buildErrorContainer,
  buildDetectionContainer,
  buildObfuscatorSelectionContainer,
  buildHelpContainer,
  buildHelpPages,
  buildSupportContainer,
  buildPingContainer,
  buildStatusContainer,
  buildLanguageConfirmationContainer,
  buildLanguageInvalidContainer,
  // kept so callers that only cut text use the same limit and helper
  bound,
  chunks,
};
