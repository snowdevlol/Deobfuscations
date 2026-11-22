import {walk} from './ast.js';
const unknown=/^(?:unresolved_\d+|UNKNOWN_(?:VALUE|CALL|ENV)(?:_\w+)?)$/i;
// A narrowly bounded rewrite for a fresh, non-escaping empty table. Only
// unconditional top-level initialization or simple declaration is eligible,
// and the only allowed reads are length or indexing by an inert local/literal. This describes the
// supplied source, not data that a prior decompiler may have failed to recover.
export function eliminateEmptyTable(ast,bindings,source) {
  let gotoSeen=false;
  const parents=new WeakMap();
  walk(ast,(node,parent,key)=>{parents.set(node,{parent,key});if(node.type==='GotoStatement'||node.type==='LabelStatement')gotoSeen=true;});
  if(gotoSeen)return [];
  for(const stmt of ast.body) {
    if(!['AssignmentStatement','LocalStatement'].includes(stmt.type)||stmt.variables.length!==1||stmt.init.length!==1)continue;
    const target=stmt.variables[0],table=stmt.init[0];
    if(target.type!=='Identifier'||target.isLocal!==true||table.type!=='TableConstructorExpression'||table.fields.length)continue;
    const sym=bindings.nodeSymbol.get(target);
    const declarationRemoved=stmt.type==='LocalStatement';
    const expectedWrites=declarationRemoved?0:1;
    if(!sym||sym.kind!=='local'||sym.captured||unknown.test(sym.name)||sym.references.filter(r=>r.role==='write').length!==expectedWrites)continue;
    const reads=sym.references.filter(r=>r.role==='read');
    if(reads.some(ref=>ref.node.range[0]<stmt.range[1]))continue;
    const replacements=[];let unsafe=false;
    for(const ref of reads) {
      const node=ref.node,{parent,key}=parents.get(node)??{};
      let replacement,raw;
      if(parent?.type==='UnaryExpression'&&parent.operator==='#'&&key==='argument') {replacement=parent;raw='0';}
      else if(parent?.type==='IndexExpression'&&key==='base') {
        const index=parent.index;
        const simple=['StringLiteral','NumericLiteral','BooleanLiteral','NilLiteral'].includes(index.type)||
          (index.type==='Identifier'&&!unknown.test(index.name)&&!!bindings.nodeSymbol.get(index));
        if(!simple){unsafe=true;break;}
        replacement=parent;raw='nil';
      } else {unsafe=true;break;}
      // An index anywhere inside an assignment target may mutate the table.
      let cursor=replacement;
      while(parents.has(cursor)) {
        const step=parents.get(cursor);
        if(step.parent?.type==='AssignmentStatement'&&step.key==='variables'){unsafe=true;break;}
        if(/Statement$/.test(step.parent?.type??''))break;
        cursor=step.parent;
      }
      if(unsafe||(ast.comments??[]).some(c=>c.range[0]<replacement.range[1]&&c.range[1]>replacement.range[0])){unsafe=true;break;}
      const container=parents.get(replacement);
      if(!container?.parent){unsafe=true;break;}
      replacements.push({node:replacement,container,raw,edit:{start:replacement.range[0],end:replacement.range[1],text:raw}});
    }
    if(unsafe||(ast.comments??[]).some(c=>c.range[0]<stmt.range[1]&&c.range[1]>stmt.range[0]))continue;
    let end=stmt.range[1],p=end;
    while(source[p]===' '||source[p]==='\t')p++;
    if(source[p]===';')end=p+1;
    const edit={start:stmt.range[0],end,text:''};
    const index=ast.body.indexOf(stmt);
    // Update the intended AST for reparse validation; comments remain untouched.
    for(const r of replacements) {
      const literal=r.raw==='0'?{type:'NumericLiteral',value:0,raw:'0'}:{type:'NilLiteral',value:null,raw:'nil'};
      const {parent,key}=r.container;
      if(Array.isArray(parent[key])) {const at=parent[key].indexOf(r.node);if(at<0)throw new Error('INVALID_AST');parent[key][at]=literal;}
      else parent[key]=literal;
    }
    ast.body.splice(index,1);
    return [{name:sym.name,declarationStart:sym.declaration.start,declarationRemoved,reads:replacements.length,edits:[edit,...replacements.map(r=>r.edit)],
      location:{start:stmt.range[0],end:stmt.range[1],line:stmt.loc.start.line,column:stmt.loc.start.column}}];
  }
  return [];
}
