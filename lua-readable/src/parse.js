import luaparse from 'luaparse';
import {walk} from './walk.js';
const fail=(code,diagnostics={})=>({ok:false,code,diagnostics});
export function parse(source) {
  if (typeof source !== 'string') return fail('INVALID_INPUT');
  if (Buffer.byteLength(source)>1024*1024) return fail('INPUT_LIMIT');
  let ast;
  try { ast=luaparse.parse(source,{luaVersion:'5.2',scope:true,locations:true,ranges:true,comments:true}); }
  catch(e) { return fail('PARSE_FAILED',{line:Number.isSafeInteger(e.line)?e.line:0,column:Number.isSafeInteger(e.column)?e.column:0}); }
  let nodes=0, statements=0, gotoCount=0, unluac=false, exfuscator=false;
  walk(ast,node=>{
    nodes++;
    if (/Statement$/.test(node.type)) statements++;
    if (node.type==='GotoStatement' || node.type==='LabelStatement') gotoCount++;
    if (node.type==='Identifier') {
      if (/^[LA]\d+_\d+$/.test(node.name)) unluac=true;
      if (/^(?:r\d+|prototype_\d+|UNRESOLVED_\w+)$/.test(node.name)) exfuscator=true;
    }
  });
  if (nodes>100000 || statements>30000) return fail('NODE_LIMIT');
  return {ok:true,ast,source,family:exfuscator?'exfuscator':unluac?'unluac':'lua',nodes,statements,gotoCount};
}
