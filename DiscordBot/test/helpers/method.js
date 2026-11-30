'use strict';

// Drive the two-step picker from a test.
//
// Choosing an engine opens the method panel; the job starts when a method is
// chosen. Tests that care about the run, not the panel, call this with the
// interaction they already built and it performs both clicks the way a person
// would — and performs none when the first click was refused, so the tests that
// assert a refusal still see nothing happen.

/** Every button in a payload, however deeply nested. */
function flattenButtons(payload) {
  const out = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 2) out.push(node);
    for (const child of node.components || []) walk(child);
  };
  for (const component of payload?.components || []) walk(component);
  return out;
}

/**
 * @param {(interaction: object) => Promise<unknown>} handleSelection the real handler
 * @param {object} interaction an already-built fake interaction
 * @param {string} [method] `deobf` (default) or `dumper`
 */
async function chooseMethod(handleSelection, interaction, method = 'deobf') {
  const first = interaction;
  first.updates = [];
  first.update = async (payload) => { first.updates.push(payload); };
  await handleSelection(first);

  const panel = first.updates.at(-1);
  if (!panel) return { panel: null, second: null };
  const button = flattenButtons(panel).find((candidate) => String(candidate.custom_id).endsWith(`:${method}`));
  if (!button) return { panel, second: null };

  const second = { ...first, customId: button.custom_id };
  second.updates = [];
  second.update = async (payload) => { second.updates.push(payload); };
  await handleSelection(second);
  return { panel, second };
}

module.exports = { chooseMethod, flattenButtons };
