import {walk} from './walk.js';
const generated=/^(?:L\d+_\d+|A\d+_\d+)$/;
export function names(ir) {
  const used=new Set(), declarations=new Map();
  walk(ir.ast,(n,p,k)=>{
    if(n.type!=='Identifier') return;
    used.add(n.name);
    const decl=(p?.type==='LocalStatement'&&k==='variables') || (p?.type==='FunctionDeclaration'&&k==='parameters') || (p?.type==='FunctionDeclaration'&&k==='identifier'&&p.isLocal) || (p?.type==='ForNumericStatement'&&k==='variable') || (p?.type==='ForGenericStatement'&&k==='variables');
    if(decl&&generated.test(n.name)) declarations.set(n.name,(declarations.get(n.name)||0)+1);
  });
  const replacements=new Map(); let num=1;
  for(const [name,count] of declarations) if(count===1) {
    while(used.has(`v${num}`)) num++;
    const fresh=`v${num++}`; used.add(fresh); replacements.set(name,fresh);
  }
  walk(ir.ast,(n,p,k)=>{
    if(n.type!=='Identifier'||!replacements.has(n.name)) return;
    if ((p?.type==='MemberExpression'&&k==='identifier')||(p?.type==='TableKeyString'&&k==='key')||(p?.type==='LabelStatement')||(p?.type==='GotoStatement')) return;
    if(n.isLocal===true) n.name=replacements.get(n.name);
  });
  return replacements.size;
}
