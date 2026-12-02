'use strict';

const { SUPPORTED_LANGUAGES, t } = require('../../src/i18n');

// A terminal failure is a heading with the failure wording in the user's
// language, whichever icon the pack provides — so match on the wording, never
// on a Unicode character that the bot no longer prints.
const FAILURE_KEYS = ['status_failed', 'status_failed_fetch', 'status_failed_input', 'status_failed_command',
  'status_failed_engine', 'status_failed_timeout', 'status_failed_permission', 'status_failed_busy'];
const FAILURE_MARKERS = [...SUPPORTED_LANGUAGES].flatMap((lang) => FAILURE_KEYS.map((key) => t(key, lang)))
  .filter((marker) => marker && !marker.startsWith('status_failed_'));

/** Every button in a payload, however deeply nested. */
function buttonsIn(payload) {
  const out = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 2) out.push(node);
    for (const child of node.components || []) walk(child);
  };
  for (const component of payload?.components || []) walk(component);
  return out;
}

// Exercise the real button path in message tests that used to auto-run .deobf.
//
// The picker is two steps now: the engine, then the method. This walks both, so
// a test that only cares about the output still goes through the same buttons a
// person presses.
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
      else if (original?.edit && FAILURE_MARKERS.some(marker => JSON.stringify(update).includes(marker))) await original.edit(update);
      return status;
    };
    return status;
  } };
  await handleMessage(syntheticMessage);
  if (!selection) return;
  const button = selection.find(item => item.custom_id.endsWith(':' + engine));
  if (!button || button.disabled) throw new Error('Expected enabled deobfuscator choice');

  const panels = [];
  const click = customId => ({
    isButton: () => true,
    customId,
    guildId: message.guildId,
    user: message.author,
    message: status,
    deferUpdate: async () => {},
    reply: async () => { throw new Error('Unexpected selection rejection'); },
    update: async payload => { panels.push(payload); },
  });

  await handleSelection(click(button.custom_id));
  const panel = panels.at(-1);
  const method = panel && buttonsIn(panel).find(item => item.custom_id.endsWith(':deobf'));
  if (!method) throw new Error('Expected the method panel after choosing an engine');
  await handleSelection(click(method.custom_id));
}
module.exports = { runWithDeobfChoice };
