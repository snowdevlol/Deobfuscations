import {walk} from './ast.js';
const generated=/^(?:v\d+|[LAB]\d+_\d+|var_\d+)$/;
const reserved=new Set(['and','break','do','else','elseif','end','false','for','function','if','in','local','nil','not','or','repeat','return','then','true','until','while','goto']);
const lower=s=>s[0].toLowerCase()+s.slice(1);
const plainString=n=>n?.type==='StringLiteral' ? /^['"]([A-Za-z][A-Za-z0-9_]*)['"]$/.exec(n.raw)?.[1] : null;
function infer(node) {
  if(node?.type==='MemberExpression'&&node.indexer==='.'&&['Players','LocalPlayer','Character','Humanoid','HumanoidRootPart'].includes(node.identifier.name)) return lower(node.identifier.name);
  if(node?.type!=='CallExpression') return null;
  const base=node.base,arg=plainString(node.arguments[0]);
  if(base?.type==='MemberExpression'&&base.indexer===':'&&arg&&['GetService','WaitForChild','FindFirstChild','FindFirstChildOfClass'].includes(base.identifier.name)) return lower(arg);
  if(base?.type==='MemberExpression'&&base.indexer==='.'&&base.base?.type==='Identifier'&&base.base.name==='Instance'&&base.base.isLocal===false&&base.identifier.name==='new'&&arg) return lower(arg);
  if(base?.type==='Identifier'&&base.name==='require'&&base.isLocal===false) return 'module';
  return null;
}
export function rename(scopes,bindings,ast) {
  const edits=[],renamed=[],nextSuffix=new Map();
  for(const [name,symbol] of scopes.symbols) {
    if(!generated.test(name)||symbol.declarations.length!==1) continue;
    const binding=bindings.nodeSymbol.get(symbol.declarations[0].node);
    if(!binding||symbol.occurrences.some(n=>bindings.nodeSymbol.get(n)!==binding)) continue;
    let hint=symbol.writes.length===1 ? infer(symbol.writes[0]) : null;
    const decl=symbol.declarations[0];
    if(!hint&&decl.parent.type==='FunctionDeclaration'&&decl.key==='parameters'&&symbol.writes.length===0&&symbol.uses.length===1) {
      const {parent,key}=symbol.uses[0], target=parent?.variables?.[0];
      if(parent?.type==='AssignmentStatement'&&key==='init'&&parent.variables.length===1&&parent.init.length===1&&target?.type==='MemberExpression'&&target.indexer==='.') hint=lower(target.identifier.name);
    }
    if(!hint||reserved.has(hint)||!/^[A-Za-z_][A-Za-z0-9_]*$/.test(hint)) continue;
    let fresh=hint,n=nextSuffix.get(hint)??2; while(scopes.used.has(fresh)) fresh=hint+n++;
    nextSuffix.set(hint,n);
    scopes.used.add(fresh);
    const locations=[];
    for(const node of symbol.occurrences) { const [start,end]=node.range; edits.push({start,end,text:fresh}); locations.push({start,end,line:node.loc.start.line,column:node.loc.start.column}); }
    renamed.push({from:name,to:fresh,reason:'inferred from explicit source usage; not original-name recovery',locations});
  }
  // Recover individually bound, shadowed locals when each has exactly one
  // explicit initializer/write. Never conflate same-spelling bindings. Fresh
  // names are globally collision-free, and every reference is checked against
  // both the lexical binder and luaparse's local flag before making edits.
  const facts=new Map();
  const addWrite=(node,value)=>{const sym=bindings.nodeSymbol.get(node);if(!sym)return; if(!facts.has(sym.id))facts.set(sym.id,[]);facts.get(sym.id).push(value);};
  walk(ast,node=>{
    if(node.type==='LocalStatement'||node.type==='AssignmentStatement') {
      node.variables.forEach((v,i)=>{
        if(v.type!=='Identifier'||(node.type==='LocalStatement'&&!node.init.length))return;
        addWrite(v,node.variables.length===node.init.length ? node.init[i] : null);
      });
    }
    if(node.type==='FunctionDeclaration'&&node.identifier?.type==='Identifier') addWrite(node.identifier,null);
  });
  for(const binding of bindings.symbols) {
    const name=binding.name, aggregate=scopes.symbols.get(name), values=facts.get(binding.id)??[];
    if(!generated.test(name)||!aggregate||aggregate.declarations.length<2||values.length!==1) continue;
    const hint=infer(values[0]);if(!hint||reserved.has(hint)||!/^[A-Za-z_][A-Za-z0-9_]*$/.test(hint))continue;
    const nodes=[binding.node,...binding.references.map(r=>r.node)];
    if(nodes.some(n=>n?.type!=='Identifier'||n.isLocal!==true||bindings.nodeSymbol.get(n)!==binding))continue;
    let fresh=hint,n=nextSuffix.get(hint)??2;while(scopes.used.has(fresh))fresh=hint+n++;
    nextSuffix.set(hint,n);scopes.used.add(fresh);
    const locations=[];
    for(const node of nodes){const [start,end]=node.range;edits.push({start,end,text:fresh});locations.push({start,end,line:node.loc.start.line,column:node.loc.start.column});}
    renamed.push({from:name,to:fresh,symbolId:binding.id,reason:'inferred from explicit source usage in this lexical binding; not original-name recovery',locations});
  }
  return {edits,renamed};
}
export function applyEdits(source,edits) {
  const parts=[];let last=0;
  for(const edit of [...edits].sort((a,b)=>a.start-b.start)) {
    if(edit.start<last||edit.end<edit.start||edit.end>source.length) throw new Error('overlapping edit');
    parts.push(source.slice(last,edit.start),edit.text);last=edit.end;
  }
  parts.push(source.slice(last));return parts.join('');
}
