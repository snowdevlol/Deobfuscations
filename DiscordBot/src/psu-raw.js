'use strict';
const luaparse = require('luaparse');
const {repairLabelScopeJumps} = require('./f77-return-jumps');
const fail = code => Object.assign(new Error(code), {code});

// Classify the unluac result as inert data. Lua 5.1 bytecode can require
// goto/labels when rendered as source; those constructs are Lua 5.2, not
// Luau. Scope-aware parsing rejects invalid label targets. Nothing here proves
// that the lifted program matches the original or that running it is safe.
function classifyPsuRaw(data) {
  if (!Buffer.isBuffer(data) || !data.length) throw fail('PSU_RAW_EMPTY');
  if (data.includes(0)) throw fail('PSU_RAW_BINARY');
  let text;
  try { text = new TextDecoder('utf-8', {fatal:true}).decode(data); }
  catch { throw fail('PSU_RAW_ENCODING'); }
  try {
    const ast = luaparse.parse(text, {luaVersion:'5.1', scope:true});
    if (!ast.body.length) throw fail('PSU_RAW_EMPTY');
    return {syntax:'lua51'};
  } catch (error) {
    if (error?.code === 'PSU_RAW_EMPTY') throw error;
  }
  try {
    const ast = luaparse.parse(text, {luaVersion:'5.2', scope:true});
    const stack=[ast]; let hasGoto=false;
    while(stack.length) {
      const node=stack.pop();
      if(!node || typeof node !== 'object')continue;
      if(Array.isArray(node)) {for(const item of node)stack.push(item);continue;}
      if(node.type==='GotoStatement'||node.type==='LabelStatement') {hasGoto=true;break;}
      for(const [key,value] of Object.entries(node))if(key!=='globals' && value && typeof value==='object')stack.push(value);
    }
    if(ast.body.length && hasGoto) return {syntax:'lua52', data};
  } catch (error) {
    if (/no visible label .* for <goto>|<goto .* jumps into the scope of local/.test(String(error?.message || ''))) {
      const repaired = repairLabelScopeJumps(text);
      if (repaired.changed) {
        const normalized = Buffer.from(repaired.source, 'utf8');
        try {
          const ast = luaparse.parse(repaired.source, {luaVersion:'5.2', scope:true});
          const stack=[ast]; let hasGoto=false;
          while(stack.length) {
            const node=stack.pop();
            if(!node || typeof node !== 'object')continue;
            if(Array.isArray(node)) {for(const item of node)stack.push(item);continue;}
            if(node.type==='GotoStatement'||node.type==='LabelStatement') {hasGoto=true;break;}
            for(const [key,value] of Object.entries(node))if(key!=='globals' && value && typeof value==='object')stack.push(value);
          }
          if (ast.body.length) return {syntax:'lua52', data:normalized, repaired:true};
        } catch { /* keep the original fail-closed */ }
      }
      throw fail('PSU_RAW_GOTO_SCOPE');
    }
  }
  throw fail('PSU_RAW_SYNTAX');
}
module.exports={classifyPsuRaw};
