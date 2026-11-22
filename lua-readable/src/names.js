import {walk} from './walk.js';
const generated=/^(?:L\d+_\d+|A\d+_\d+)$/;
const reserved=new Set(['and','break','do','else','elseif','end','false','for','function','if','in','local','nil','not','or','repeat','return','then','true','until','while']);
const simpleString=node=>{
  if(node?.type!=='StringLiteral') return null;
  return /^['"]([A-Za-z][A-Za-z0-9_]*)['"]$/.exec(node.raw)?.[1]??null;
};
const globalId=(node,name)=>node?.type==='Identifier'&&node.name===name&&node.isLocal===false;
const lowerFirst=value=>value[0].toLowerCase()+value.slice(1);
function inferredName(expression) {
  if(expression?.type==='MemberExpression'&&expression.identifier?.name==='LocalPlayer') return 'localPlayer';
  if(expression?.type!=='CallExpression') return null;
  const base=expression.base, arg=simpleString(expression.arguments[0]);
  if(base?.type==='MemberExpression'&&base.indexer===':'&&globalId(base.base,'game')&&base.identifier.name==='GetService'&&arg) return lowerFirst(arg);
  if(base?.type==='MemberExpression'&&base.indexer==='.'&&globalId(base.base,'Instance')&&base.identifier.name==='new'&&arg) return lowerFirst(arg);
  if(globalId(base,'require')) return 'module';
  if((base?.type==='Identifier'&&base.name==='CreateWindow') || (base?.type==='MemberExpression'&&base.identifier.name==='CreateWindow')) return 'window';
  return null;
}
export function names(ir) {
  const used=new Set(), declarations=new Map(), writes=new Map();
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
  });
  const replacements=new Map(); let num=1;
  for(const [name,count] of declarations) if(count===1) {
    const values=writes.get(name)??[];
    let candidate=values.length===1?inferredName(values[0]):null;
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
  return replacements.size;
}
