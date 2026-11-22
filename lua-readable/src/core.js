import luaparse from 'luaparse';
import {parse} from './parse.js';
import {normalize} from './normalize.js';
import {resolveUninitialized} from './unresolved.js';
import {calls} from './calls.js';
import {exprs} from './exprs.js';
import {propagateValues} from './values.js';
import {names} from './names.js';
import {format} from './format.js';
import {walk} from './walk.js';
import {structure, countUnstructured} from './structure.js';
import {dispatcher} from './dispatcher.js';
import {sameFormatTree} from './roundtrip.js';
const fail=(code,diagnostics={})=>({ok:false,code,report:null,diagnostics});
export function decompileCore(source,options={}) {
  if (!options || typeof options!=='object'||Array.isArray(options)) return fail('INVALID_OPTIONS');
  const target=options.target??'lua51', naming=options.names??'safe';
  if(!['lua51','lua52','luau'].includes(target)||!['off','safe','aggressive'].includes(naming)) return fail('INVALID_OPTIONS');
  const ir=parse(source); if(!ir.ok) return {...ir,report:null};
  if(target==='lua51') {
    let newer=false;
    walk(ir.ast,node=>{
      if(node.type==='NumericLiteral' && /^0x.*p/i.test(node.raw)) newer=true;
      if(node.type!=='StringLiteral'||!/^['"]/.test(node.raw)) return;
      for(let i=1;i<node.raw.length-1;i++) if(node.raw[i]==='\\') {
        const escaped=node.raw[++i];
        if(escaped==='z'||escaped==='x') newer=true;
      }
    });
    if(newer) return fail('UNSUPPORTED_TARGET');
  }
  // luaparse does not preserve parens controlling Lua multiple return values.
  // Refuse ambiguous call/vararg cases instead of silently changing arity.
  let ambiguous=false;
  const masked=source.split('');
  for(const comment of ir.ast.comments ?? []) {
    for(let i=comment.range[0];i<comment.range[1];i++) if(masked[i]!=='\n'&&masked[i]!=='\r') masked[i]=' ';
  }
  const triviaFree=masked.join('');
  walk(ir.ast,(node,parent,key)=>{
    if(!['CallExpression','TableCallExpression','StringCallExpression','VarargLiteral'].includes(node.type)||!node.range) return;
    if(node.type==='VarargLiteral'&&parent?.type==='FunctionDeclaration'&&key==='parameters') return;
    const before=triviaFree.slice(0,node.range[0]).trimEnd().at(-1);
    const after=triviaFree.slice(node.range[1]).trimStart()[0];
    if(before!=='('||after!==')') return;
    // The outer function's argument delimiters are not extra parentheses:
    // f(g()) must retain g's multivalue results, unlike f((g())).
    if(parent?.type==='CallExpression'&&key==='arguments'&&parent.arguments[0]===node&&parent.base?.range) {
      const between=triviaFree.slice(parent.base.range[1],node.range[0]).trim();
      if(between==='(') return;
    }
    ambiguous=true;
  });
  if(ambiguous) return fail('UNSUPPORTED_SYNTAX');
  const old=/^-- reading aid, equivalence not proven\r?\n-- assumptions: (none|table_iteration_order)\r?\n-- unresolved: (unknown|\d+) values, (\d+) names guessed\r?\n/.exec(source);
  const counters={parse:ir.nodes,structure:0,dispatcher:0,normalize:0,unresolved:0,exprs:0,values:0,calls:0,names:0,format:0};
  if(options.structure!==false) counters.structure=structure(ir);
  if(target!=='lua52' && options.dispatcher!==false && countUnstructured(ir)) counters.dispatcher=dispatcher(ir);
  const unstructured=countUnstructured(ir);
  if(unstructured&&target!=='lua52') return fail('UNSUPPORTED_TARGET',{unstructured});
  if(options.normalize!==false) counters.normalize=normalize(ir);
  const unresolvedResult=options.unresolved===false ? {complete:false,count:0} : resolveUninitialized(ir);
  counters.unresolved=unresolvedResult.count;
  if(options.exprs!==false) counters.exprs=exprs(ir);
  if(options.values!==false) counters.values=propagateValues(ir);
  if(options.calls!==false) counters.calls=calls(ir);
  if(naming!=='off'&&options.namesPass!==false) counters.names=names(ir);
  let body; try {body=format(ir.ast);} catch {return fail('UNSUPPORTED_SYNTAX');}
  counters.format=1;
  const assumptions=new Set(ir.assumptions??[]);
  if(old?.[1]==='table_iteration_order') assumptions.add(old[1]);
  const assumptionIds=[...assumptions].sort();
  const guessed=(old?Number(old[3]):0)+counters.names;
  const unresolved=unresolvedResult.complete && (!old || old[2]!=='unknown') ? (old ? Number(old[2]) : 0)+unresolvedResult.count : null;
  if(!Number.isSafeInteger(guessed) || (unresolved!==null && !Number.isSafeInteger(unresolved))) return fail('INVALID_INPUT');
  const header=`-- reading aid, equivalence not proven\n-- assumptions: ${assumptionIds.join(',')||'none'}\n-- unresolved: ${unresolved===null?'unknown':unresolved} values, ${guessed} names guessed\n`;
  const code=options.header===false ? body : header+body;
  if(Buffer.byteLength(code)>8*1024*1024) return fail('OUTPUT_LIMIT');
  const verify=parse(code);
  if(!verify.ok || !sameFormatTree(ir.ast,verify.ast)) return fail('UNSUPPORTED_SYNTAX');
  if(target==='lua51') {
    try { luaparse.parse(code,{luaVersion:'5.1'}); }
    catch { return fail('UNSUPPORTED_TARGET'); }
  }
  return {ok:true,code,report:{family:ir.family,assumptions:assumptionIds,passes:counters,unresolvedValues:unresolved,namesGuessed:guessed,unstructured},diagnostics:[]};
}
