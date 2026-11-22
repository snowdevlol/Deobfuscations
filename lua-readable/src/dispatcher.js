import {walk} from './walk.js';
const id=name=>({type:'Identifier',name,isLocal:true});
const number=value=>({type:'NumericLiteral',value,raw:String(value)});
const setState=(name,value)=>({type:'AssignmentStatement',variables:[id(name)],init:[number(value)]});
const label=s=>s?.type==='LabelStatement'?s.label.name:null;
const jump=s=>s?.type==='GotoStatement'?s.label.name:null;

// Nested function scopes are independent; don't conflate their labels with
// this function. Reject other embedded transfers we cannot translate safely.
function containsUnsafeTransfer(root) {
  let unsafe=false;
  const stack=[root];
  while(stack.length) {
    const node=stack.pop();
    if(!node||typeof node!=='object') continue;
    if(Array.isArray(node)) {for(const child of node) stack.push(child);continue;}
    if(node.type==='FunctionDeclaration') continue;
    if(['GotoStatement','LabelStatement','BreakStatement'].includes(node.type)) {unsafe=true;continue;}
    for(const [key,value] of Object.entries(node)) {
      if(['loc','range','comments','globals','tokens'].includes(key)) continue;
      if(value&&typeof value==='object') stack.push(value);
    }
  }
  return unsafe;
}

// A branch may transfer to an outer label only as the last statement of a
// clause. Any more deeply nested transfer or break remains unsupported.
function branchInfo(statement,indices) {
  if(statement?.type!=='IfStatement') return null;
  const targets=[]; let any=false;
  for(const clause of statement.clauses) {
    let target=null;
    for(let i=0;i<clause.body.length;i++) {
      const item=clause.body[i], dest=jump(item);
      if(dest) {
        if(i!==clause.body.length-1||!indices.has(dest)) return {invalid:true};
        target=dest; any=true;
      } else if(containsUnsafeTransfer(item)||(item.type==='ReturnStatement'&&i!==clause.body.length-1)) {
        return {invalid:true};
      }
    }
    targets.push(target);
  }
  return any?{targets}:null;
}

// Overestimate active locals across all blocks in this function; this can
// reject safe regions, but avoids pushing Lua 5.1 over its 200-local limit.
// Count the hidden control locals a for loop may allocate as well.
function scopeLocalUpperBound(scope) {
  let count=(scope.parameters||[]).length;
  const stack=[scope.body];
  while(stack.length) {
    const node=stack.pop();
    if(!node||typeof node!=='object') continue;
    if(Array.isArray(node)) {for(const child of node) stack.push(child);continue;}
    if(node.type==='FunctionDeclaration') {
      if(node.isLocal&&node.identifier) count++;
      continue;
    }
    if(node.type==='LocalStatement') count+=node.variables.length;
    if(node.type==='ForNumericStatement') count+=4;
    if(node.type==='ForGenericStatement') count+=3+node.variables.length;
    for(const [key,value] of Object.entries(node)) {
      if(['loc','range','comments','globals','tokens'].includes(key)) continue;
      if(value&&typeof value==='object') stack.push(value);
    }
  }
  return count;
}

function convertScope(scope,used) {
  if(!Array.isArray(scope.body)) return false;
  const input=scope.body;
  // Only declarations before executable statements can be kept in their
  // original function scope. Never move an in-scope local into one state.
  let prefixLength=0;
  while(input[prefixLength]?.type==='LocalStatement') prefixLength++;
  const prefix=input.slice(0,prefixLength), code=input.slice(prefixLength);
  if(!code.some(s=>s.type==='GotoStatement'||s.type==='LabelStatement'||containsUnsafeTransfer(s))) return false;
  if(scopeLocalUpperBound(scope)>=200) return false;
  const states=[{code:[],next:-1}], indices=new Map();
  let labels=0;
  for(const s of code) {
    const name=label(s);
    if(name) {
      if(indices.has(name)||++labels>256) return false;
      indices.set(name,states.length);
      states.push({code:[],next:-1});
    } else states.at(-1).code.push(s);
  }
  if(labels===0||states.length>257) return false;
  for(let i=0;i<states.length;i++) states[i].next=i+1<states.length?i+1:-1;
  // Split each state at its first branching jump; the remaining statements
  // become a continuation state. Original label indices remain unchanged.
  for(let i=0;i<states.length;i++) {
    const state=states[i];
    for(let j=0;j<state.code.length;j++) {
      const s=state.code[j], target=jump(s);
      if(s.type==='LocalStatement'||(s.type==='FunctionDeclaration'&&s.isLocal)) return false;
      if(target) {
        if(!indices.has(target)) return false;
        if(j+1<state.code.length) {
          if(states.length>=512) return false;
          states.push({code:state.code.slice(j+1),next:state.next});
          state.code=state.code.slice(0,j+1);
        }
        break;
      } else {
        const info=branchInfo(s,indices);
        if(info?.invalid) return false;
        if(info) {
          if(j+1<state.code.length) {
            if(states.length>=512) return false;
            const continuation=states.length;
            states.push({code:state.code.slice(j+1),next:state.next});
            state.code=state.code.slice(0,j+1);
            state.next=continuation;
          }
          break;
        }
        if(containsUnsafeTransfer(s)) return false;
        if(s.type==='ReturnStatement'&&j!==state.code.length-1) return false;
      }
    }
  }
  let name='__lr_pc', suffix=0;
  while(used.has(name)) name=`__lr_pc_${++suffix}`;
  used.add(name);
  const clauses=states.map((state,index)=>{
    const last=state.code.at(-1), target=jump(last), info=branchInfo(last,indices);
    let output=state.code.slice();
    if(target) output=[...state.code.slice(0,-1),setState(name,indices.get(target))];
    else if(info) {
      const branchClauses=last.clauses.map((clause,clauseIndex)=>{
        const destination=info.targets[clauseIndex];
        const contents=destination?clause.body.slice(0,-1):clause.body.slice();
        if(contents.at(-1)?.type!=='ReturnStatement') contents.push(setState(name,destination?indices.get(destination):state.next));
        return {...clause,body:contents};
      });
      if(!branchClauses.some(clause=>clause.type==='ElseClause')) branchClauses.push({type:'ElseClause',body:[setState(name,state.next)]});
      output=[...state.code.slice(0,-1),{type:'IfStatement',clauses:branchClauses}];
    } else if(last?.type!=='ReturnStatement') output.push(setState(name,state.next));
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
