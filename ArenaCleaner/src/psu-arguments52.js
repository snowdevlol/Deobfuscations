import {walk} from './ast.js';
import {blockLiveness} from './psu-liveness52.js';
const generated=/^(?:[LAB]\d+_\d+|v\d+|var_\d+|value\d+)$/;
const literal=n=>['NumericLiteral','BooleanLiteral','NilLiteral'].includes(n?.type)||(n?.type==='UnaryExpression'&&n.operator==='-'&&n.argument?.type==='NumericLiteral');
const one=s=>s?.type==='AssignmentStatement'&&s.variables.length===1&&s.init.length===1;
// Inline explicit numeric/boolean/nil arguments following a consecutive run
// of literal writes. No facts are carried across calls or control flow.
export function inlineLiteralArguments(ast,bindings,source) {
  const edits=[],removals=[],sym=n=>n?.type==='Identifier'?bindings.nodeSymbol.get(n):null,blockDead=blockLiveness(ast,bindings);
  walk(ast,block=>{
    if(!Array.isArray(block.body))return;
    for(let i=0;i<block.body.length;i++) {
      let j=i;const defs=new Map();
      for(;j<block.body.length;j++) {
        const st=block.body[j];if(!one(st)||!literal(st.init[0]))break;
        const s=sym(st.variables[0]);
        if(!s||s.captured||!generated.test(st.variables[0].name)||defs.has(s))break;
        defs.set(s,{stmt:st,value:st.init[0],index:j,reads:new Set()});
      }
      if(!defs.size)continue;
      const callStmt=block.body[j],call=callStmt?.type==='CallStatement'?callStmt.expression:one(callStmt)?callStmt.init[0]:null;
      if(call?.type!=='CallExpression'){i=Math.max(i,j-1);continue;}
      for(let k=0;k<call.arguments.length;k++) {
        const arg=call.arguments[k],def=defs.get(sym(arg));if(!def)continue;
        def.reads.add(arg);edits.push({start:arg.range[0],end:arg.range[1],text:source.slice(...def.value.range)});call.arguments[k]=def.value;
      }
      for(const [s,def] of defs) {
        if(!def.reads.size)continue;
        // Any unmodified read in the call statement still needs the write.
        const refs=s.references.filter(r=>r.location&&r.location.start>=callStmt.range[0]&&r.location.end<=callStmt.range[1]);
        if(refs.some(r=>r.role==='read'&&!def.reads.has(r.node)))continue;
        let killed=one(callStmt)&&sym(callStmt.variables[0])===s;
        if(!killed)for(let n=j+1;n<block.body.length;n++) {
          const next=block.body[n];if(!['AssignmentStatement','LocalStatement','CallStatement'].includes(next.type))break;
          const rs=s.references.filter(r=>r.location&&r.location.start>=next.range[0]&&r.location.end<=next.range[1]);
          if(rs.some(r=>r.role==='read'))break;
          if(rs.some(r=>r.role==='write')){killed=one(next)&&sym(next.variables[0])===s;break;}
        }
        if(!killed&&!blockDead(block,j,s))continue;
        const stmt=def.stmt,line=source.lastIndexOf('\n',stmt.range[0]-1)+1,end=source.indexOf('\n',stmt.range[1]);
        if(!/^[\t ]*$/.test(source.slice(line,stmt.range[0]))||!/^\s*$/.test(source.slice(stmt.range[1],end<0?source.length:end)))continue;
        removals.push({block,index:def.index,edit:{start:line,end:end<0?source.length:end+1,text:''}});
      }
      i=j;
    }
  });
  for(const x of [...removals].reverse()){x.block.body.splice(x.index,1);edits.push(x.edit);}
  return edits;
}
