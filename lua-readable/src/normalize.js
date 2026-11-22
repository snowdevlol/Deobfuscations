import {walk} from './walk.js';
export function normalize(ir) {
  let count=0;
  walk(ir.ast,node=>{
    if (!Array.isArray(node.body)) return;
    node.body=node.body.filter(s=>{
      if (s.type!=='AssignmentStatement'||s.variables.length!==1||s.init.length!==1) return true;
      const a=s.variables[0], b=s.init[0];
      if (a.type==='Identifier'&&b.type==='Identifier'&&a.isLocal===true&&b.isLocal===true&&a.name===b.name) {count++;return false;}
      return true;
    });
  });
  return count;
}
