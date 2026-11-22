import {walk} from './walk.js';
import {functionOwners} from './function-owners.js';
const generated=/^(?:L\d+_\d+|A\d+_\d+)$/;
const reserved=new Set(['and','break','do','else','elseif','end','false','for','function','if','in','local','nil','not','or','repeat','return','then','true','until','while']);
const simpleString=node=>{
  if(node?.type!=='StringLiteral') return null;
  return /^['"]([A-Za-z][A-Za-z0-9_]*)['"]$/.exec(node.raw)?.[1]??null;
};
const globalId=(node,name)=>node?.type==='Identifier'&&node.name===name&&node.isLocal===false;
const lowerFirst=value=>value[0].toLowerCase()+value.slice(1);
function inferredName(expression) {
  if(expression?.type==='MemberExpression'&&expression.indexer==='.'&&['LocalPlayer','Character','Humanoid','HumanoidRootPart'].includes(expression.identifier?.name)) return lowerFirst(expression.identifier.name);
  if(expression?.type!=='CallExpression') return null;
  const base=expression.base, arg=simpleString(expression.arguments[0]);
  if(base?.type==='MemberExpression'&&base.indexer===':'&&globalId(base.base,'game')&&base.identifier.name==='GetService'&&arg) return lowerFirst(arg);
  if(base?.type==='MemberExpression'&&base.indexer==='.'&&globalId(base.base,'Instance')&&base.identifier.name==='new'&&arg) return lowerFirst(arg);
  if(base?.type==='MemberExpression'&&base.indexer===':'&&['WaitForChild','FindFirstChild','FindFirstChildOfClass'].includes(base.identifier.name)&&arg) return lowerFirst(arg);
  if(globalId(base,'require')) return 'module';
  if((base?.type==='Identifier'&&base.name==='CreateWindow') || (base?.type==='MemberExpression'&&base.identifier.name==='CreateWindow')) return 'window';
  return null;
}
export function names(ir) {
  const used=new Set(), declarations=new Map(), writes=new Map(), parameters=new Set(), parameterUses=new Map();
  walk(ir.ast,(n,p,k)=>{
    if((n.type==='LocalStatement'||n.type==='AssignmentStatement')&&n.variables.length===1&&n.init.length===1) {
      const variable=n.variables[0];
      if(variable.type==='Identifier'&&variable.isLocal===true&&generated.test(variable.name)) {
        const candidates=writes.get(variable.name)||[]; candidates.push(n.init[0]); writes.set(variable.name,candidates);
      }
    } else if(n.type==='AssignmentStatement' && n.variables.length>1) {
      for(const variable of n.variables) if(variable.type==='Identifier'&&variable.isLocal===true&&generated.test(variable.name)) {
        const candidates=writes.get(variable.name)||[]; candidates.push(null); writes.set(variable.name,candidates);
      }
    }
    if(n.type!=='Identifier') return;
    used.add(n.name);
    const decl=(p?.type==='LocalStatement'&&k==='variables') || (p?.type==='FunctionDeclaration'&&k==='parameters') || (p?.type==='FunctionDeclaration'&&k==='identifier'&&p.isLocal) || (p?.type==='ForNumericStatement'&&k==='variable') || (p?.type==='ForGenericStatement'&&k==='variables');
    if(decl&&generated.test(n.name)) declarations.set(n.name,(declarations.get(n.name)||0)+1);
    if(n.isLocal===true&&/^A\d+_\d+$/.test(n.name)) {
      if(p?.type==='FunctionDeclaration'&&k==='parameters') parameters.add(n.name);
      else if(!decl) {
        const uses=parameterUses.get(n.name)||[];
        if(uses.length<2) uses.push({parent:p,key:k});
        parameterUses.set(n.name,uses);
      }
    }
  });
  // A unique generated parameter used solely as a property value can take a
  // descriptive label. This is a usage hint, not the original parameter name.
  const parameterHints=new Map();
  for(const name of parameters) {
    if(declarations.get(name)!==1) continue;
    const uses=parameterUses.get(name)??[];
    if(uses.length!==1) continue;
    const {parent,key}=uses[0],target=parent?.variables?.[0];
    if(parent?.type==='AssignmentStatement'&&key==='init'&&parent.variables.length===1&&parent.init.length===1&&target?.type==='MemberExpression'&&target.indexer==='.') {
      const field=target.identifier.name;
      if(/^[A-Za-z][A-Za-z0-9_]*$/.test(field)) parameterHints.set(name,lowerFirst(field));
    }
  }
  const replacements=new Map(); let num=1;
  for(const [name,count] of declarations) if(count===1) {
    const values=writes.get(name)??[];
    let candidate=values.length===1?inferredName(values[0]):parameterHints.get(name)??null;
    if(candidate && (reserved.has(candidate)||!/^[A-Za-z_][A-Za-z0-9_]*$/.test(candidate))) candidate=null;
    let fresh;
    if(candidate) {
      fresh=candidate; let suffix=2;
      while(used.has(fresh)) fresh=`${candidate}${suffix++}`;
    } else {
      while(used.has(`v${num}`)) num++;
      fresh=`v${num++}`;
    }
    used.add(fresh); replacements.set(name,fresh);
  }
  walk(ir.ast,(n,p,k)=>{
    if(n.type!=='Identifier'||!replacements.has(n.name)) return;
    if ((p?.type==='MemberExpression'&&k==='identifier')||(p?.type==='TableKeyString'&&k==='key')||(p?.type==='LabelStatement')||(p?.type==='GotoStatement')) return;
    if(n.isLocal===true) n.name=replacements.get(n.name);
  });
  // Distinct callback scopes often reuse A0_2. Such parameters are bound for
  // the whole function, but shadowing and nested captures are deliberately
  // excluded rather than guessed. Names are positional or derived from a
  // sole property assignment; they are not evidence of the original names.
  let scoped=0;
  const owners=functionOwners(ir.ast);
  walk(ir.ast,fn=>{
    if(fn.type!=='FunctionDeclaration') return;
    for(let index=0;index<fn.parameters.length;index++) {
      const param=fn.parameters[index], original=param.name;
      if(param.type!=='Identifier'||!/^A\d+_\d+$/.test(original)||declarations.get(original)===1) continue;
      let unsafe=false;
      const identifiers=[], uses=[];
      walk(fn,(node,parent,key)=>{
        if(node.type!=='Identifier'||node.isLocal!==true||node.name!==original) return;
        if(owners.get(node)!==fn) {unsafe=true;return;}
        const declaration=(parent?.type==='LocalStatement'&&key==='variables') ||
          (parent?.type==='FunctionDeclaration'&&key==='parameters') ||
          (parent?.type==='FunctionDeclaration'&&key==='identifier'&&parent.isLocal) ||
          (parent?.type==='ForNumericStatement'&&key==='variable') ||
          (parent?.type==='ForGenericStatement'&&key==='variables');
        if(declaration&&node!==param) unsafe=true;
        if((parent?.type==='MemberExpression'&&key==='identifier') || (parent?.type==='TableKeyString'&&key==='key')) return;
        identifiers.push(node);
        if(node!==param) uses.push({parent,key});
      });
      if(unsafe) continue;
      let hint=null;
      if(uses.length===1) {
        const {parent,key}=uses[0], target=parent?.variables?.[0];
        if(parent?.type==='AssignmentStatement'&&key==='init'&&parent.variables.length===1&&parent.init.length===1&&
           target?.type==='MemberExpression'&&target.indexer==='.') {
          const field=target.identifier.name;
          if(/^[A-Za-z][A-Za-z0-9_]*$/.test(field)) hint=lowerFirst(field);
          if(reserved.has(hint)) hint=null;
        }
      }
      let suffix=index+1, fresh=hint||`arg${suffix}`;
      if(hint) {let n=2; while(used.has(fresh)) fresh=`${hint}${n++}`;}
      else while(used.has(fresh)) fresh=`arg${++suffix}`;
      used.add(fresh);
      for(const node of identifiers) node.name=fresh;
      scoped++;
    }
  });
  return replacements.size+scoped;
}
