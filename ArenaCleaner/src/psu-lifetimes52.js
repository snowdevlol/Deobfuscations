import {walk} from './ast.js';
const reserved=new Set(['and','break','do','else','elseif','end','false','for','function','if','in','local','nil','not','or','repeat','return','then','true','until','while','goto']);
const generated=/^(?:[LAB]\d+_\d+|v\d+|var_\d+|value\d+)$/;
const one=s=>s?.type==='AssignmentStatement'&&s.variables.length===1&&s.init.length===1;
const primitive=n=>['StringLiteral','NumericLiteral','BooleanLiteral','NilLiteral'].includes(n?.type);
const className=n=>n?.type==='StringLiteral'?/^['"]([A-Za-z][A-Za-z0-9_]*)['"]$/.exec(n.raw)?.[1]:null;
const instanceNew=n=>n?.type==='MemberExpression'&&n.indexer==='.'&&n.identifier.name==='new'&&
  n.base?.type==='Identifier'&&n.base.name==='Instance'&&n.base.isLocal===false;
// Introduce a new local only for the final lifetime of an existing register:
// an explicit constructor, known property, or service/child role is visible,
// and the write is in the function's
// outer body, and there are no later writes or earlier closure references.
// Disallow every goto/label in that function, even in nested blocks, so the new
// declaration cannot be jumped over or entered out of scope. Nested functions
// are checked separately. Never split a lifetime around unproven values.
export function splitRoleLifetimes(ast,bindings,source) {
  const used=new Set(),edits=[],identifierEdits=[];
  walk(ast,n=>{if(n.type==='Identifier')used.add(n.name);});
  const sym=n=>n?.type==='Identifier'?bindings.nodeSymbol.get(n):null;
  const functions=[ast];walk(ast,n=>{if(n.type==='FunctionDeclaration')functions.push(n);});
  const banned=n=>{
    if(!n||typeof n!=='object')return false;
    if(Array.isArray(n))return n.some(banned);
    if(n.type==='FunctionDeclaration')return false;
    if(n.type==='GotoStatement'||n.type==='LabelStatement')return true;
    return Object.entries(n).some(([k,v])=>!['loc','range','comments','globals','tokens'].includes(k)&&v&&typeof v==='object'&&banned(v));
  };
  for(const fn of functions) {
    if(banned(fn.body))continue;
    const declarations=new Set(fn.body.filter(n=>n.type==='LocalStatement'&&n.init.length===0).flatMap(n=>n.variables));
    let owner=null;
    // Every statement here belongs to this function; derive its function id
    // from any direct-body declaration rather than guessing scope numbering.
    for(const d of declarations){const s=sym(d);if(s){owner=s.ownerFunction;break;}}
    if(owner===null)continue;
    let localCount=bindings.symbols.filter(s=>s.ownerFunction===owner).length;
    for(let i=0;i<fn.body.length;i++) {
      const st=fn.body[i];if(!one(st))continue;
      const target=st.variables[0],s=sym(target),value=st.init[0];
      if(!s||!generated.test(target.name)||!declarations.has(s.node)||s.ownerFunction!==owner)continue;
      let cls=null;
      const next=fn.body[i+1];
      // Name a final empty-table lifetime only from an explicit immediately
      // following field key; no table construction or store is added or moved.
      if(value.type==='TableConstructorExpression'&&value.fields.length===0&&one(next)&&
        next.variables[0].type==='MemberExpression'&&next.variables[0].indexer==='.'&&
        sym(next.variables[0].base)===s) {
        cls=next.variables[0].identifier.name+'Entries';
      } else if(value.type==='MemberExpression'&&value.indexer==='.'&&
         ['LocalPlayer','Character','Humanoid','HumanoidRootPart','Players'].includes(value.identifier.name)) {
        cls=value.identifier.name;
      } else if(value.type==='CallExpression'&&value.arguments.length>=1) {
        const literal=className(value.arguments[0]);if(!literal)continue;
        if(value.arguments.length===1&&value.base?.type==='MemberExpression'&&value.base.indexer===':'&&
          ['GetService','WaitForChild','FindFirstChild','FindFirstChildOfClass'].includes(value.base.identifier.name)) {
          cls=literal;
        } else if(instanceNew(value.base)) {
          cls=literal;
        } else if(sym(value.base)===s) {
          let found=false;
          for(let j=i-1;j>=0;j--) {
            const prior=fn.body[j];if(!one(prior))break;
            if(sym(prior.variables[0])===s) {
              found=instanceNew(prior.init[0]);
              if(!found&&prior.init[0]?.type==='MemberExpression'&&prior.init[0].indexer==='.'&&
                prior.init[0].identifier.name==='new'&&sym(prior.init[0].base)===s&&j>0) {
                const root=fn.body[j-1];
                found=one(root)&&sym(root.variables[0])===s&&root.init[0]?.type==='Identifier'&&
                  root.init[0].name==='Instance'&&root.init[0].isLocal===false;
              }
              break;
            }
            if(!sym(prior.variables[0])||!primitive(prior.init[0]))break;
          }
          if(found)cls=literal;
        }
      }
      if(!cls)continue;
      if(localCount>=180||s.references.some(r=>r.role==='write'&&r.node!==target&&r.location.start>=st.range[0])||
         // A closure inside the initializer can observe the old binding *after*
         // assignment, so it is as unsafe as a closure created earlier.
         s.references.some(r=>r.functionId!==owner&&r.location.start<st.range[1]))continue;
      const later=s.references.filter(r=>r.location.start>=st.range[1]);
      if(!later.length||later.some(r=>r.node.isLocal!==true))continue;
      // Do not touch comments inside the statement, or comments that might
      // document the register's old role at the assignment itself.
      if((ast.comments??[]).some(c=>c.range[0]<st.range[1]&&c.range[1]>st.range[0]))continue;
      let name=cls.replace(/^[A-Z]+(?=[A-Z][a-z]|$)/,x=>x.toLowerCase());
      if(name===cls)name=cls[0].toLowerCase()+cls.slice(1);
      if(reserved.has(name))name+='Instance';
      let fresh=name,n=2;
      while(used.has(fresh))fresh=name+n++;
      used.add(fresh);localCount++;
      edits.push({start:st.range[0],end:st.range[0],text:'local '});
      edits.push({start:target.range[0],end:target.range[1],text:fresh});
      identifierEdits.push({start:target.range[0],end:target.range[1],text:fresh});
      for(const ref of later) {const e={start:ref.node.range[0],end:ref.node.range[1],text:fresh};edits.push(e);identifierEdits.push(e);}
      st.type='LocalStatement';target.name=fresh;
    }
  }
  return {edits,identifierEdits};
}
