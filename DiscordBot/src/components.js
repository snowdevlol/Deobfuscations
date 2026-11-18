'use strict';

const {
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
} = require('discord.js');

const IS_COMPONENTS_V2 = true;

// ---------- Centralized Components V2 builders ----------
// All user-facing UI goes through these builders. No traditional embeds, no embed colors.

function buildProcessingContainer(engine, filename, lang, t) {
  const container = new ContainerBuilder()
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`# ${t('status_received', lang)}\n\n${t('status_processing', lang, { engine })}`)
    )
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small))
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`${t('status_engine', lang, { engine })}\n${t('status_filename', lang, { filename })}`)
    );

  return [container];
}

function buildResultContainer(result, lang, t) {
  const statusText = result.partialAnalysis ? t(result.partialKind === 'candidate' ? 'status_hercules_candidate' : 'status_hercules_partial', lang) : result.formattingWarning ? t('status_format_partial', lang) : result.reviewWarning ? t('status_clyde_partial', lang) : result.success ? t('status_complete', lang) : t('status_failed', lang);
  const statusEmoji = result.partialAnalysis || result.reviewWarning || result.formattingWarning ? '⚠️' : result.success ? '✅' : '❌';

  const lines = [
    `${statusEmoji} **${statusText}**`,
    '',
    `${t('status_engine', lang, { engine: result.engine })}`,
    `${t('status_filename', lang, { filename: result.originalFilename })}`,
    `${t('status_duration', lang, { duration: result.durationMs })}`,
  ];

  if (result.partialAnalysis && ['PARTIAL_SUCCESS', 'UNSUPPORTED_OPCODE', 'RECONSTRUCTION_ERROR'].includes(result.analysisStatus)) {
    lines.push(`Status: ${result.analysisStatus}`);
  }
  if (result.outputFilename) {
    lines.push(`${t('status_output', lang, { filename: result.outputFilename })}`);
  }
  const syntaxKey = { lua51: 'status_syntax_lua51', luau: 'status_syntax_luau', lua52: 'status_syntax_lua52' }[result.syntax];
  if (syntaxKey) lines.push(t(syntaxKey, lang));

  if (result.note) {
    lines.push('', result.note);
  }

  const container = new ContainerBuilder()
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(lines.join('\n')))
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small));

  return [container];
}

// `message` is already the localized, user-safe text chosen by userError().
// It must not be paired with the generic "internal error" heading: doing so
// turned every engine failure (e.g. an unsupported Clyde VM variant) into
// "❌ An internal error occurred", which hides the real stage and reason.
function buildErrorContainer(message, lang, t) {
  const detail = String(message ?? '').trim();
  const container = new ContainerBuilder()
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(detail ? `# ❌ ${detail}` : `# ❌ ${t('err_internal_error', lang)}`)
    );

  return [container];
}

function buildHelpContainer(lang, t) {
  const lines = [
    `# ${t('help_title', lang)}`,
    '',
    t('help_description', lang),
    t('help_cmd_help', lang),
    '',
    `## ${t('help_category_language', lang)}`,
    t('help_cmd_leg', lang),
    '',
    `## ${t('help_category_deobfuscation', lang)}`,
    t('help_cmd_deobf', lang),
    t('help_cmd_detect', lang),
    t('help_cmd_support', lang),
    t('help_cmd_lob', lang),
    t('help_cmd_hec', lang),
    t('help_cmd_irv', lang),
    t('help_cmd_lus', lang),
    t('help_cmd_wrd', lang),
    t('help_cmd_77', lang),
    t('help_cmd_clyd', lang),
    t('help_cmd_ms2', lang),
    t('help_cmd_msc', lang),
    t('help_cmd_ms3', lang),
    t('help_cmd_rbx', lang),
    t('help_cmd_dump', lang),
    t('help_cmd_format', lang),
    t('help_cmd_rename', lang),
    t('help_cmd_reconstruct', lang),
    '',
    t('help_file_input', lang),
    '',
    t('help_supported_languages', lang),
    t('help_default_language', lang),
  ];

  const container = new ContainerBuilder()
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(lines.join('\n')));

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
    '', t('support_note', lang), '', t('support_dump', lang),
  ];
  return [new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(lines.join('\n')))];
}

function buildLanguageConfirmationContainer(lang, t, newLanguage) {
  let confirmKey;
  switch (newLanguage) {
    case 'en': confirmKey = 'lang_set'; break;
    case 'ar': confirmKey = 'lang_set_ar'; break;
    case 'rs': confirmKey = 'lang_set_rs'; break;
    default: confirmKey = 'lang_set'; break;
  }

  const container = new ContainerBuilder()
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`# ✅ ${t(confirmKey, lang)}`)
    );

  return [container];
}

function buildLanguageInvalidContainer(lang, t) {
  const container = new ContainerBuilder()
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`# ❌ ${t('lang_invalid', lang)}`)
    );

  return [container];
}

module.exports = {
  IS_COMPONENTS_V2,
  buildProcessingContainer,
  buildResultContainer,
  buildErrorContainer,
  buildHelpContainer,
  buildSupportContainer,
  buildLanguageConfirmationContainer,
  buildLanguageInvalidContainer,
};
