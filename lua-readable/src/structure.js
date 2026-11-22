import {walk} from './walk.js';

function labelName(statement) {
  return statement?.type==='LabelStatement' ? statement.label.name : null;
}
function gotoName(statement) {
  return statement?.type==='GotoStatement' ? statement.label.name : null;
}
function conditionalJump(statement) {
  if(statement?.type!=='IfStatement'||statement.clauses.length!==1) return null;
  const clause=statement.clauses[0];
  if(clause.type!=='IfClause'||clause.body.length!==1) return null;
  const target=gotoName(clause.body[0]);
  return target ? {target,condition:clause.condition} : null;
}
function safeRegion(statements) {
  let safe=true;
  walk(statements,node=>{
    // Moving locals into a nested block changes their scope. Other control
    // transfers and nested closures make entry/exit or captures ambiguous.
    if(['LabelStatement','GotoStatement','LocalStatement','FunctionDeclaration',
      'BreakStatement','ReturnStatement'].includes(node.type)) safe=false;
  });
  return safe;
}
function negated(condition) {
  return {type:'UnaryExpression',operator:'not',argument:condition};
}

// Reconstruct two exact reducible shapes in the same lexical block. Uniqueness
// is conservatively checked over the entire chunk, including nested functions;
// this may reject valid code with shadowed labels but cannot conflate them.
export function structure(ir) {
  const labels=new Map(), jumps=new Map();
  walk(ir.ast,node=>{
    if(node.type==='LabelStatement') labels.set(node.label.name,(labels.get(node.label.name)||0)+1);
    if(node.type==='GotoStatement') jumps.set(node.label.name,(jumps.get(node.label.name)||0)+1);
  });
  const unique=name=>labels.get(name)===1&&jumps.get(name)===1;
  let count=0;
  walk(ir.ast,block=>{
    // Strings and numbers are always truthy in Lua, including empty string
    // and zero. Literal evaluation has no side effects or metamethods.
    if(block.type==='WhileStatement'&&['StringLiteral','NumericLiteral'].includes(block.condition?.type)) {
      block.condition={type:'BooleanLiteral',value:true,raw:'true'};
      count++;
    }
    if(!Array.isArray(block.body)) return;
    const body=block.body;
    for(let i=0;i<body.length;i++) {
      const head=labelName(body[i]), branch=conditionalJump(body[i+1]);
      if(!head||!branch||head===branch.target||!unique(head)||!unique(branch.target)) continue;
      const end=body.findIndex((stmt,index)=>index>i+1 && labelName(stmt)===branch.target);
      if(end<0||gotoName(body[end-1])!==head) continue;
      const region=body.slice(i+2,end-1);
      if(!safeRegion(region)) continue;
      body.splice(i,end-i+1,{type:'WhileStatement',condition:negated(branch.condition),body:region});
      labels.delete(head); jumps.delete(head); labels.delete(branch.target); jumps.delete(branch.target);
      count++;
    }
    // if condition then goto yes end; false-arm; goto end; ::yes::;
    // true-arm; ::end:: is a closed diamond when both labels have exactly
    // one incoming edge and neither arm introduces control or local scopes.
    for(let i=0;i<body.length;i++) {
      const branch=conditionalJump(body[i]);
      if(!branch||!unique(branch.target)) continue;
      const yes=body.findIndex((stmt,index)=>index>i&&labelName(stmt)===branch.target);
      if(yes<0) continue;
      const done=gotoName(body[yes-1]);
      if(!done||done===branch.target||!unique(done)) continue;
      const end=body.findIndex((stmt,index)=>index>yes&&labelName(stmt)===done);
      if(end<0) continue;
      const noArm=body.slice(i+1,yes-1), yesArm=body.slice(yes+1,end);
      if(!safeRegion(noArm)||!safeRegion(yesArm)) continue;
      body.splice(i,end-i+1,{type:'IfStatement',clauses:[
        {type:'IfClause',condition:branch.condition,body:yesArm},
        {type:'ElseClause',body:noArm}
      ]});
      labels.delete(branch.target); jumps.delete(branch.target); labels.delete(done); jumps.delete(done); count++;
    }
    for(let i=0;i<body.length;i++) {
      const branch=conditionalJump(body[i]);
      if(!branch||!unique(branch.target)) continue;
      const end=body.findIndex((stmt,index)=>index>i && labelName(stmt)===branch.target);
      if(end<0) continue;
      const region=body.slice(i+1,end);
      if(!safeRegion(region)) continue;
      body.splice(i,end-i+1,{type:'IfStatement',clauses:[{type:'IfClause',condition:negated(branch.condition),body:region}]});
      labels.delete(branch.target); jumps.delete(branch.target); count++;
    }
  });
  return count;
}

export function countUnstructured(ir) {
  let count=0;
  walk(ir.ast,node=>{if(node.type==='GotoStatement'||node.type==='LabelStatement') count++;});
  return count;
}
