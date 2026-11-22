'use strict';

// Exercise the real button path in message tests that used to auto-run .deobf.
async function runWithDeobfChoice(handleMessage, handleSelection, message, engine = 'auto') {
  if (!String(message.content).startsWith('.deobf')) return handleMessage(message);
  let selection;
  let status;
  const syntheticMessage = { ...message, reply: async payload => {
    const original = await message.reply(payload);
    status = { ...original, id: original?.id || 'selection-message', channel: original?.channel || message.channel, editable: true };
    status.edit = async update => {
      const buttons = (update.components || []).flatMap(c => c.components || [])
        .flatMap(c => c.components || []).filter(c => c.custom_id?.startsWith('deobf-select:'));
      if (buttons.length) selection = buttons;
      else if (original?.edit && JSON.stringify(update).includes('# ❌')) await original.edit(update);
      return status;
    };
    return status;
  } };
  await handleMessage(syntheticMessage);
  if (!selection) return;
  const button = selection.find(item => item.custom_id.endsWith(':' + engine));
  if (!button || button.disabled) throw new Error('Expected enabled deobfuscator choice');
  await handleSelection({ isButton: () => true, customId: button.custom_id, guildId: message.guildId, user: message.author,
    message: status, deferUpdate: async () => {}, reply: async () => { throw new Error('Unexpected selection rejection'); } });
}
module.exports = {runWithDeobfChoice};
