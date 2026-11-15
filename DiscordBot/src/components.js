'use strict';

const {
  ContainerBuilder,
  TextDisplayBuilder,
  SectionBuilder,
  SeparatorBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  StringSelectMenuBuilder,
  SeparatorSpacingSize,
  ButtonStyle,
  ComponentType,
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
  const statusText = result.success ? t('status_complete', lang) : t('status_failed', lang);
  const statusEmoji = result.success ? '✅' : '❌';

  const lines = [
    `${statusEmoji} **${statusText}**`,
    '',
    `${t('status_engine', lang, { engine: result.engine })}`,
    `${t('status_filename', lang, { filename: result.originalFilename })}`,
    `${t('status_duration', lang, { duration: result.durationMs })}`,
  ];

  if (result.outputFilename) {
    lines.push(`${t('status_output', lang, { filename: result.outputFilename })}`);
  }

  const container = new ContainerBuilder()
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(lines.join('\n')))
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small));

  // Add a download button if an output file exists
  // ActionRow goes directly into Container (Components V2)
  if (result.outputFilePath || result.outputUrl) {
    const button = new ButtonBuilder()
      .setLabel('Download Output')
      .setStyle(ButtonStyle.Primary)
      .setCustomId(`download:${result.outputFileId || 'unknown'}`);

    const row = new ActionRowBuilder().addComponents(button);
    container.addActionRowComponents(row);
  }

  return [container];
}

function buildErrorContainer(message, lang, t) {
  const container = new ContainerBuilder()
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`# ❌ ${t('err_internal_error', lang)}\n\n${message}`)
    );

  return [container];
}

function buildHelpContainer(lang, t) {
  const lines = [
    `# ${t('help_title', lang)}`,
    '',
    t('help_description', lang),
    '',
    `## ${t('help_category_language', lang)}`,
    t('help_cmd_leg', lang),
    '',
    `## ${t('help_category_deobfuscation', lang)}`,
    t('help_cmd_deobf', lang),
    t('help_cmd_clyd', lang),
    t('help_cmd_ms2', lang),
    t('help_cmd_msc', lang),
    t('help_cmd_ms3', lang),
    t('help_cmd_lob', lang),
    t('help_cmd_wrd', lang),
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
  buildLanguageConfirmationContainer,
  buildLanguageInvalidContainer,
};
