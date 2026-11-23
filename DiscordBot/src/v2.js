'use strict';
const { ContainerBuilder, TextDisplayBuilder, MessageFlags } = require('discord.js');

// Components V2 messages may not contain content, embeds, stickers or polls.
function textMessage(text, { rows = [], ephemeral = false } = {}) {
  const container = new ContainerBuilder().addTextDisplayComponents(
    new TextDisplayBuilder().setContent(String(text || 'No details.').slice(0, 4000)));
  if (rows.length) container.addActionRowComponents(...rows);
  return { components: [container.toJSON()], flags: MessageFlags.IsComponentsV2 | (ephemeral ? MessageFlags.Ephemeral : 0), allowedMentions: {parse: []} };
}
module.exports = { textMessage };
