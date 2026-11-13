'use strict';

const fs = require('fs');
const { deobfuscate, NotPrometheusError } = require('./engine/src/index');

function deobfFile(inputPath, outputPath) {
  const source = fs.readFileSync(inputPath, 'latin1');
  const result = deobfuscate(source, { name: require('path').basename(inputPath) });
  fs.writeFileSync(outputPath, result.code, 'latin1');
  return result;
}

async function onSlashCommand(interaction) {
  const attachment = interaction.options.getAttachment('file');
  if (!attachment) {
    await interaction.reply({ content: 'attach a .lua file', ephemeral: true });
    return;
  }
  await interaction.deferReply();
  try {
    const res = await fetch(attachment.url);
    const source = Buffer.from(await res.arrayBuffer()).toString('latin1');
    const result = deobfuscate(source, { name: attachment.name });
    const out = Buffer.from(result.code, 'latin1');
    await interaction.editReply({
      content: 'done',
      files: [{ attachment: out, name: attachment.name.replace(/\.lua$/, '.clean.lua') }],
    });
  } catch (e) {
    const msg = e instanceof NotPrometheusError ? 'not a supported obfuscated script' : 'failed: ' + e.message;
    await interaction.editReply({ content: msg });
  }
}

module.exports = { deobfFile, onSlashCommand };
