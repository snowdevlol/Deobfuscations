import {walk} from './walk.js';
const generated=/^(?:L\d+_\d+|A\d+_\d+|r\d+)$/;
const literals=new Set(['StringLiteral','NumericLiteral','BooleanLiteral','NilLiteral']);
const control=new Set(['IfStatement','WhileStatement','RepeatStatement','DoStatement',
  'ForNumericStatement','ForGenericStatement','FunctionDeclaration','GotoStatement','LabelStatement']);

// Only adjacent literal definitions in straight-line chunks. We do not move
// indexing, calls, table creation, arithmetic or any expression with effects.
export function exprs(ir) {
  let complex=false;
  walk(ir.ast,node=>{if(control.has(node.type)) complex=true;});
  if(complex) return 0;
  let changed=0;
  const body=ir.ast.body;
  for(let i=0;i+1<body.length;i++) {
    const definition=body[i], next=body[i+1];
    if(!['LocalStatement','AssignmentStatement'].includes(definition.type)||definition.variables.length!==1||definition.init.length!==1) continue;
    const variable=definition.variables[0], value=definition.init[0];
    if(variable?.type!=='Identifier'||!variable.isLocal||!generated.test(variable.name)||!literals.has(value?.type)) continue;
    if(!['CallStatement','ReturnStatement','AssignmentStatement','LocalStatement'].includes(next.type)) continue;
    let declarations=0, writes=0, uses=[], unsafe=false;
    walk(ir.ast,(node,parent,key)=>{
      if(node.type!=='Identifier'||node.isLocal!==true||node.name!==variable.name) return;
      if(parent?.type==='LocalStatement'&&key==='variables') {declarations++; if(parent!==definition&&parent.init.length) unsafe=true; return;}
      if(parent?.type==='AssignmentStatement'&&key==='variables') {writes++;return;}
      if((['CallExpression','TableCallExpression','StringCallExpression','MemberExpression','IndexExpression'].includes(parent?.type))&&key==='base') unsafe=true;
      uses.push(node);
    });
    if(declarations!==1||writes!==(definition.type==='AssignmentStatement'?1:0)||uses.length!==1||unsafe) continue;
    let inNext=false; walk(next,node=>{if(node===uses[0]) inNext=true;});
    if(!inNext) continue;
    delete uses[0].name; delete uses[0].isLocal;
    Object.assign(uses[0],value); body.splice(i,1); i--; changed++;
  }
  return changed;
}
