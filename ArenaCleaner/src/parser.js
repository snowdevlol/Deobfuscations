import luaparse from 'luaparse';
import {walk} from './ast.js';
export const MAX_BYTES = 1024 * 1024;
export function parse(source, dialect) {
  if (typeof source !== 'string') return {ok:false, code:'INVALID_INPUT'};
  if (Buffer.byteLength(source)>MAX_BYTES) return {ok:false, code:'INPUT_LIMIT'};
  const versions={lua51:'5.1',lua52:'5.2',lua53:'5.3',luau:'5.2'};
  if (!Object.hasOwn(versions,dialect)) return {ok:false,code:'UNSUPPORTED_DIALECT'};
  try {
    const ast=luaparse.parse(source,{luaVersion:versions[dialect],scope:true,locations:true,ranges:true,comments:true});
    if(dialect==='luau') {
      let unsupported=false;
      walk(ast,n=>{if(n.type==='GotoStatement'||n.type==='LabelStatement') unsupported=true;});
      if(unsupported) return {ok:false,code:'UNSUPPORTED_SYNTAX'};
    }
    return {ok:true,ast};
  } catch(e) {
    return {ok:false,code:'PARSE_FAILED',diagnostics:{line:Number.isSafeInteger(e.line)?e.line:0,column:Number.isSafeInteger(e.column)?e.column:0}};
  }
}
