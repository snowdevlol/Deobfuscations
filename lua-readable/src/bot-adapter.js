import {decompile} from './index.js';
const allowed=new Set(['INVALID_INPUT','INPUT_LIMIT','INVALID_OPTIONS','PARSE_FAILED','NODE_LIMIT',
  'UNSUPPORTED_TARGET','UNSUPPORTED_SYNTAX','OUTPUT_LIMIT','TIME_LIMIT','PROCESSING_FAILED']);
const count=value=>Number.isSafeInteger(value)&&value>=0?value:-1;

// This adapter performs no network or filesystem I/O. It returns a fixed file
// name and fixed status codes with counts, never source-derived error text.
export async function forDiscord(source,options={}) {
  const result=await decompile(source,options);
  if(!result.ok) {
    const code=allowed.has(result.code)?result.code:'PROCESSING_FAILED';
    const line=Math.max(0,count(result.diagnostics?.line));
    const column=Math.max(0,count(result.diagnostics?.column));
    return {ok:false,message:`LUA_READABLE_ERROR ${code} ${line} ${column}`};
  }
  const p=result.report.passes;
  const values=[p.normalize,p.structure,p.dispatcher,p.exprs,p.calls,p.names,result.report.unresolvedValues,result.report.unstructured].map(count);
  return {ok:true,file:{name:'readable.lua',data:Buffer.from(result.code,'utf8')},
    message:`LUA_READABLE_OK ${values.join(' ')}`,report:result.report};
}
