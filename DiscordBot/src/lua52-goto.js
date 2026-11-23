'use strict';
const luaparse = require('luaparse');
// Distinguish Lua 5.2 goto/labels from Luau, which has no goto. Merely
// mentioning goto in a string or comment must not change syntax selection.
function parseLua52Goto(source, options = {}) {
  try {
    const ast = luaparse.parse(source, {luaVersion:'5.2', ranges:options.ranges === true, scope:true});
    const pending = [ast];
    while (pending.length) {
      const node = pending.pop();
      if (!node || typeof node !== 'object') continue;
      if (node.type === 'GotoStatement' || node.type === 'LabelStatement') return ast;
      for (const [key, value] of Object.entries(node)) {
        if (['range','loc','comments'].includes(key)) continue;
        if (Array.isArray(value)) pending.push(...value); else if (value && typeof value === 'object') pending.push(value);
      }
    }
  } catch { /* not confirmed Lua 5.2 goto */ }
  return null;
}
module.exports = {parseLua52Goto};
