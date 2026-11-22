import {parse} from './parser.js';
import {analyzeBindings} from './binding-analyzer.js';
import {walk} from './ast.js';
import {applyEdits} from './variable-renamer.js';
import {verifyRenames} from './roundtrip.js';
import {cleanDecompiledSource} from '../../PSU/src/emit/cleanup.js';

// Substitute string register reads only while constructing a provably fresh,
// unescaped table in one straight-line block. Keep *all* register writes and
// table stores, including captured registers. No call, jump, label, alias,
// dynamic key, or other statement is crossed. As with source rewriting in
// general, debug hooks that mutate/inspect locals can observe a difference.
export function cleanPsuLua52(source) {
  try {
    const parsed=parse(source,'lua52');
    if(!parsed.ok)return parsed;
    const bindings=analyzeBindings(parsed.ast), edits=[];
    walk(parsed.ast, block=>{
      if(!Array.isArray(block.body))return;
      let table=null, values=new Map();
      for(const stmt of block.body) {
        if(stmt.type==='AssignmentStatement'&&stmt.variables.length===1&&stmt.init.length===1) {
          const target=stmt.variables[0], value=stmt.init[0];
          if(target.type==='Identifier' && target.isLocal && value.type==='TableConstructorExpression' && value.fields.length===0) {
            table=bindings.nodeSymbol.get(target)||null;values=new Map();continue;
          }
          if(table && target.type==='Identifier' && target.isLocal && value.type==='StringLiteral') {
            const sym=bindings.nodeSymbol.get(target);
            if(sym&&sym!==table) {values.set(sym,value);continue;}
          }
          if(table && target.type==='IndexExpression' && target.base.type==='Identifier' &&
              bindings.nodeSymbol.get(target.base)===table && target.index.type==='NumericLiteral' &&
              Number.isSafeInteger(target.index.value) && target.index.value>=1 &&
              value.type==='Identifier') {
            const literal=values.get(bindings.nodeSymbol.get(value));
            if(literal) {
              edits.push({start:value.range[0],end:value.range[1],text:source.slice(...literal.range)});
              stmt.init[0]=literal;
              continue;
            }
          }
        }
        table=null;values=new Map();
      }
    });
    const code=applyEdits(source,edits), check=parse(code,'lua52');
    if(!check.ok||!verifyRenames(parsed.ast,check.ast,[]))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    const readable=cleanDecompiledSource(code);
    const finalCheck=parse(readable,'lua52');
    if(!finalCheck.ok)return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    return {ok:true,code:readable,summary:{changes:edits.length+(readable===code?0:1)}};
  } catch {return {ok:false,code:'PROCESSING_FAILED'};}
}
