import {walk} from './walk.js';
const id=name=>({type:'Identifier',name,isLocal:true});
const number=value=>({type:'NumericLiteral',value,raw:String(value)});
const setState=(name,value)=>({type:'AssignmentStatement',variables:[id(name)],init:[number(value)]});
const label=s=>s?.type==='LabelStatement'?s.label.name:null;
const jump=s=>s?.type==='GotoStatement'?s.label.name:null;
function conditionalJump(s) {
  if(s?.type!=='IfStatement'||s.clauses.length!==1) return null;
  const c=s.clauses[0];
  if(c.type!=='IfClause'||c.body.length!==1) return null;
  const target=jump(c.body[0]);
  return target?{target,condition:c.condition}:null;
}

// Nested function scopes are independent; don't conflate their labels with
// this function. Reject other embedded transfers we cannot translate safely.
function containsUnsafeTransfer(root) {
  let unsafe=false;
  const stack=[root];
  while(stack.length) {
    const node=stack.pop();
    if(!node||typeof node!=='object') continue;
    if(Array.isArray(node)) {stack.push(...node);continue;}
    if(node.type==='FunctionDeclaration') continue;
    if(['GotoStatement','LabelStatement','BreakStatement'].includes(node.type)) {unsafe=true;continue;}
    for(const [key,value] of Object.entries(node)) {
      if(['loc','range','comments','globals','tokens'].includes(key)) continue;
      if(value&&typeof value==='object') stack.push(value);
    }
  }
  return unsafe;
}

function convertScope(scope,used) {
  if(!Array.isArray(scope.body)) return false;
  const input=scope.body;
  // Only declarations before executable statements can be kept in their
  // original function scope. Never move an in-scope local into one state.
  let prefixLength=0;
  while(input[prefixLength]?.type==='LocalStatement') prefixLength++;
  const prefix=input.slice(0,prefixLength), code=input.slice(prefixLength);
  if(!code.some(s=>s.type==='GotoStatement'||s.type==='LabelStatement'||conditionalJump(s))) return false;
  const params=(scope.parameters||[]).filter(p=>p.type==='Identifier').length;
  const localCount=params+prefix.reduce((sum,s)=>sum+s.variables.length,0);
  if(localCount>=200) return false;
  const states=[[]], indices=new Map();
  let labels=0;
  for(const s of code) {
    const name=label(s);
    if(name) {
      if(indices.has(name)||++labels>256) return false;
      indices.set(name,states.length);
      states.push([]);
    } else states.at(-1).push(s);
  }
  if(labels===0||states.length>257) return false;
  for(const state of states) {
    let conditions=0;
    for(let i=0;i<state.length;i++) {
      const s=state[i], target=jump(s), conditional=conditionalJump(s);
      if(s.type==='LocalStatement'||(s.type==='FunctionDeclaration'&&s.isLocal)) return false;
      if(target) {
        if(!indices.has(target)||i!==state.length-1) return false;
      } else if(conditional) {
        if(!indices.has(conditional.target)||++conditions>64) return false;
      } else {
        if(containsUnsafeTransfer(s)) return false;
        if(s.type==='ReturnStatement'&&i!==state.length-1) return false;
      }
    }
  }
  let name='__lr_pc', suffix=0;
  while(used.has(name)) name=`__lr_pc_${++suffix}`;
  used.add(name);
  const clauses=states.map((state,index)=>{
    let output=[setState(name,index+1<states.length?index+1:-1)];
    for(let i=state.length-1;i>=0;i--) {
      const s=state[i], target=jump(s), conditional=conditionalJump(s);
      if(target) output=[setState(name,indices.get(target))];
      else if(conditional) output=[{type:'IfStatement',clauses:[
        {type:'IfClause',condition:conditional.condition,body:[setState(name,indices.get(conditional.target))]},
        {type:'ElseClause',body:output}
      ]}];
      else if(s.type==='ReturnStatement') output=[s];
      else output.unshift(s);
    }
    return {type:index===0?'IfClause':'ElseifClause',
      condition:{type:'BinaryExpression',operator:'==',left:id(name),right:number(index)},body:output};
  });
  clauses.push({type:'ElseClause',body:[{type:'BreakStatement'}]});
  scope.body=[...prefix,{type:'LocalStatement',variables:[id(name)],init:[number(0)]},
    {type:'WhileStatement',condition:{type:'BooleanLiteral',value:true,raw:'true'},body:[{type:'IfStatement',clauses}]}];
  return true;
}

export function dispatcher(ir) {
  const used=new Set();
  walk(ir.ast,node=>{if(node.type==='Identifier') used.add(node.name);});
  let count=0;
  walk(ir.ast,node=>{
    if((node.type==='Chunk'||node.type==='FunctionDeclaration')&&convertScope(node,used)) count++;
  });
  return count;
}
