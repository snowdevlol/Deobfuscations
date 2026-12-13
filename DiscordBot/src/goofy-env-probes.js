'use strict';
// This is an evidence index over events already recorded by the sandbox, not a
// source scanner, a protection classifier, or proof that a check is anti-tamper.
const MAX_ITEMS = 12;
function oneLine(value, max = 120) {
  return String(value ?? '').replace(/[\r\n\u0000-\u001f\u007f\u2028\u2029]/g, ' ').slice(0, max);
}
function summarizeProbes(events) {
  const found = new Map();
  for (const event of events) {
    if (!event || typeof event !== 'object') continue;
    let label;
    if (event.type === 'environment_call' && event.name === 'getfenv') {
      label = `getfenv(${oneLine(event.args)})`;
    } else if (event.type === 'global_missing' && typeof event.name === 'string') {
      label = `missing simulated global: ${oneLine(event.name)}`;
    } else if (event.type === 'global_raw_read' && typeof event.name === 'string') {
      label = `rawget simulated global: ${oneLine(event.name)} (${event.value === 'nil' ? 'nil' : 'non-nil'})`;
    } else if (event.type === 'call' && typeof event.path === 'string' && /:(?:IsA|IsClient|IsServer)$/.test(event.path)) {
      label = `environment method: ${oneLine(event.path)}`;
    } else continue;
    // Bound memory and output even when the input generates many unique names.
    const item = found.get(label);
    if (item) item.count++;
    else if (found.size < MAX_ITEMS) found.set(label, {label, count:1, sequence:Number.isSafeInteger(event.sequence) && event.sequence > 0 ? event.sequence : null});
  }
  return [...found.values()];
}
module.exports = {summarizeProbes};
