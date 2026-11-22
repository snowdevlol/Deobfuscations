import {parse} from './parser.js';
import {analyzeBindings} from './binding-analyzer.js';
import {walk} from './ast.js';
import {applyEdits} from './variable-renamer.js';
import {verifyRenames} from './roundtrip.js';

const generated=/^(?:v\d+|[LAB]\d+_\d+|var_\d+)$/;
const literal=node=>node?.type==='StringLiteral' ? /^(?:"([A-Za-z][A-Za-z0-9_]{0,63})"|'([A-Za-z][A-Za-z0-9_]{0,63})')$/.exec(node.raw||'')?.slice(1).find(Boolean) : undefined;
const recorded=events=>{
  const matches=new Set();
  for(const e of Array.isArray(events)?events.slice(0,20000):[]) {
    if(e?.type!=='call'||!['Instance.new','game:GetService'].includes(e.path)||typeof e.args!=='string')continue;
    const m=/^"([A-Za-z][A-Za-z0-9_]{0,63})"$/.exec(e.args);
    if(m)matches.add(`${e.path}\0${m[1]}`);
  }
  return matches;
};
function callShape(call,bindings) {
  if(call?.type!=='CallExpression'||call.arguments.length!==1)return null;
  const value=literal(call.arguments[0]), base=call.base;
  if(!value||base?.type!=='MemberExpression'||base.base?.type!=='Identifier'||base.base.isLocal!==false||bindings.nodeSymbol.get(base.base))return null;
  if(base.indexer==='.'&&base.base.name==='Instance'&&base.identifier.name==='new')return {path:'Instance.new',value};
  if(base.indexer===':'&&base.base.name==='game'&&base.identifier.name==='GetService')return {path:'game:GetService',value};
  return null;
}
// Runtime events cannot establish a bytecode-to-source correspondence. This
// pass only labels a single-write local whose own explicit call matches an
// observed call. Matches of exact straight-line register patterns are counted
// internally, but no observation logs are written into the Lua source. It does
// not insert calls, replace values, or assert that locals have original names.
export function applyPsuRuntimeEvidence(source,dialect,events) {
  try {
    const parsed=parse(source,dialect);if(!parsed.ok)return parsed;
    const bindings=analyzeBindings(parsed.ast),matches=recorded(events),edits=[],used=new Set();
    walk(parsed.ast,n=>{if(n.type==='Identifier')used.add(n.name);});
    let renamed=0,annotated=0;
    const uninitialized=new Set();
    walk(parsed.ast,node=>{
      if(node.type==='LocalStatement'&&node.init.length===0)
        for(const variable of node.variables)uninitialized.add(bindings.nodeSymbol.get(variable));
    });
    function rename(variable,shape,expectedWrites) {
      const sym=bindings.nodeSymbol.get(variable);
      if(!sym||!generated.test(variable.name)||!shape||!matches.has(`${shape.path}\0${shape.value}`)||
        sym.references.filter(r=>r.role==='write').length!==expectedWrites)return;
      if(expectedWrites===1&&!uninitialized.has(sym))return;
      const nodes=[sym.node,...sym.references.map(r=>r.node)];
      if(nodes.some(n=>n?.type!=='Identifier'||n.isLocal!==true||bindings.nodeSymbol.get(n)!==sym))return;
      let name=shape.value[0].toLowerCase()+shape.value.slice(1)+(shape.path==='Instance.new'?'Instance':'Service'),candidate=name,n=2;
      while(used.has(candidate))candidate=name+n++;
      used.add(candidate);
      for(const id of nodes)edits.push({start:id.range[0],end:id.range[1],text:candidate});
      renamed++;
    }
    walk(parsed.ast,node=>{
      if(node.type==='LocalStatement'&&node.variables.length===1&&node.init.length===1)
        rename(node.variables[0],callShape(node.init[0],bindings),0);
      else if(node.type==='AssignmentStatement'&&node.variables.length===1&&node.init.length===1&&node.variables[0].type==='Identifier')
        rename(node.variables[0],callShape(node.init[0],bindings),1);
    });
    walk(parsed.ast,block=>{
      if(!Array.isArray(block.body))return;
      for(let i=0;i+3<block.body.length;i++) {
        // The common colon-call register lowering: save game, load its method,
        // load the literal argument, then invoke with the saved receiver.
        if(i+4<block.body.length) {
          const group=block.body.slice(i,i+5);
          if(group.every(s=>s.type==='AssignmentStatement'&&s.variables.length===1&&s.init.length===1)) {
            const [a,b,c,d,e]=group,reg=a.variables[0],root=a.init[0],receiver=b.variables[0],field=c.init[0],arg=d.variables[0],name=literal(d.init[0]),call=e.init[0];
            const sym=bindings.nodeSymbol.get(reg),recv=bindings.nodeSymbol.get(receiver),argSym=bindings.nodeSymbol.get(arg);
            if(reg.type==='Identifier'&&generated.test(reg.name)&&reg.isLocal===true&&root.type==='Identifier'&&root.name==='game'&&root.isLocal===false&&!bindings.nodeSymbol.get(root)&&
              receiver.type==='Identifier'&&receiver.isLocal===true&&arg.type==='Identifier'&&arg.isLocal===true&&sym&&recv&&argSym&&sym!==recv&&sym!==argSym&&recv!==argSym&&
              bindings.nodeSymbol.get(b.init[0])===sym&&bindings.nodeSymbol.get(c.variables[0])===sym&&field.type==='MemberExpression'&&field.indexer==='.'&&field.identifier.name==='GetService'&&bindings.nodeSymbol.get(field.base)===sym&&
              name&&matches.has(`game:GetService\0${name}`)&&bindings.nodeSymbol.get(e.variables[0])===sym&&call.type==='CallExpression'&&bindings.nodeSymbol.get(call.base)===sym&&call.arguments.length===2&&bindings.nodeSymbol.get(call.arguments[0])===recv&&bindings.nodeSymbol.get(call.arguments[1])===argSym) {
              annotated++;i+=4;continue;
            }
          }
        }
        const group=block.body.slice(i,i+4);
        if(group.some(s=>s.type!=='AssignmentStatement'||s.variables.length!==1||s.init.length!==1))continue;
        const [a,b,c,d]=group, reg=a.variables[0],root=a.init[0],field=b.init[0],arg=c.variables[0],name=literal(c.init[0]),call=d.init[0];
        if(reg.type!=='Identifier'||!generated.test(reg.name)||reg.isLocal!==true||root.type!=='Identifier'||root.name!=='Instance'||root.isLocal!==false||bindings.nodeSymbol.get(root))continue;
        const sym=bindings.nodeSymbol.get(reg),argSym=bindings.nodeSymbol.get(arg);
        if(!sym||!argSym||sym===argSym||arg.type!=='Identifier'||arg.isLocal!==true||!name||!matches.has(`Instance.new\0${name}`))continue;
        if(bindings.nodeSymbol.get(b.variables[0])!==sym||field.type!=='MemberExpression'||field.indexer!=='.'||field.identifier.name!=='new'||bindings.nodeSymbol.get(field.base)!==sym)continue;
        if(bindings.nodeSymbol.get(d.variables[0])!==sym||call.type!=='CallExpression'||bindings.nodeSymbol.get(call.base)!==sym||call.arguments.length!==1||bindings.nodeSymbol.get(call.arguments[0])!==argSym)continue;
        annotated++;i+=3;
      }
    });
    const code=applyEdits(source,edits),check=parse(code,dialect);
    if(!check.ok||!verifyRenames(parsed.ast,check.ast,edits.filter(e=>e.start!==e.end)))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    return {ok:true,code,summary:{renamed,annotated,observations:matches.size}};
  } catch {return {ok:false,code:'PROCESSING_FAILED'};}
}
