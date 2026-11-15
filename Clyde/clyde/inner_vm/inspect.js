'use strict';

// Recognize a masked dispatch table from registration data flow. This does not
// execute the Lua or assume that a registered number is a canonical opcode.
function inspectMaskedDispatch(source) {
  const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const helpers = /local\s+function\s+(\w+)\((\w+),(\w+)\)\s+(\w+)\[(\w+)\(\2,(\w+)\)\]\s*=\s*\3\s+end/g;
  let m;
  while ((m = helpers.exec(source))) {
    const [, register, , , table, maskFn, mask] = m;
    const direct = new RegExp('\\b' + escape(table) + '\\s*\\[\\s*' + escape(maskFn) + '\\s*\\(\\s*(\\d+)\\s*,\\s*' + escape(mask) + '\\s*\\)\\s*\\]\\s*=\\s*(?:function\\s*\\(\\s*\\)|[A-Za-z_]\\w*)', 'g');
    const indirect = new RegExp('\\b' + escape(register) + '\\s*\\(\\s*(\\d+)\\s*,\\s*(?:function\\s*\\(\\s*\\)|[A-Za-z_]\\w*)', 'g');
    const handlers = new Set();
    for (const hit of source.matchAll(direct)) handlers.add(Number(hit[1]));
    for (const hit of source.matchAll(indirect)) handlers.add(Number(hit[1]));
    // Small matches can be unrelated helpers rather than a VM dispatch.
    if (handlers.size < 10) continue;
    return { layout: 'masked-handler-table', handlers: handlers.size, table, register, mask };
  }
  return null;
}

module.exports = { inspectMaskedDispatch };
