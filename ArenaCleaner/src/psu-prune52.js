import {walk} from './ast.js';
const generated=/^(?:[LAB]\d+_\d+|v\d+|var_\d+|value\d+|parameter\d+)$/;
// Unconditional reads/writes of the same local cannot change its value.
// Global self-assignments, comments and parallel assignments are retained.
export function removeSelfAssignments(ast,bindings,source) {
  const changes=[];
  walk(ast,block=>{
    if(!Array.isArray(block.body))return;
    for(let i=0;i<block.body.length;i++) {
      const st=block.body[i];if(st.type!=='AssignmentStatement'||st.variables.length!==1||st.init.length!==1)continue;
      const a=st.variables[0],b=st.init[0];
      if(a.type!=='Identifier'||b.type!=='Identifier'||!generated.test(a.name)||!bindings.nodeSymbol.get(a)||bindings.nodeSymbol.get(a)!==bindings.nodeSymbol.get(b))continue;
      if((ast.comments??[]).some(c=>c.range[0]<st.range[1]&&c.range[1]>st.range[0]))continue;
      changes.push({block,index:i,edit:{start:st.range[0],end:st.range[1],text:''}});
    }
  });
  for(const x of [...changes].reverse())x.block.body.splice(x.index,1);
  return changes;
}
// Prune only uninitialized generated locals with no lexical references.
// This does not alter initializer evaluation or global _ENV resolution.
export function pruneUnusedRegisters(ast,bindings,source) {
  const edits=[],remove=[];
  walk(ast,block=>{
    if(!Array.isArray(block.body))return;
    for(let i=0;i<block.body.length;i++) {
      const st=block.body[i];if(st.type!=='LocalStatement'||st.init.length)continue;
      const raw=source.slice(...st.range);if(raw.includes('--')||/[\r\n]/.test(raw))continue;
      const keep=st.variables.filter(n=>{
        const s=bindings.nodeSymbol.get(n);return !generated.test(n.name)||!s||s.references.length!==0;
      });
      if(keep.length===st.variables.length)continue;
      if(keep.length) {edits.push({start:st.range[0],end:st.range[1],text:'local '+keep.map(n=>n.name).join(', ')});st.variables=keep;}
      else {edits.push({start:st.range[0],end:st.range[1],text:''});remove.push({block,index:i});}
    }
  });
  for(const x of [...remove].reverse())x.block.body.splice(x.index,1);
  return edits;
}
