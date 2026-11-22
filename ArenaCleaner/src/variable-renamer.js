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
export function rename(scopes,bindings) {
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
