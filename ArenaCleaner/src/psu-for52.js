import {walk} from './ast.js';
const generated=/^(?:[LAB]\d+_\d+|v\d+|var_\d+|value\d+)$/;
const one=s=>s?.type==='AssignmentStatement'&&s.variables.length===1&&s.init.length===1;
// Inline a straight-line set of local snapshots/numeric constants into a
// numeric-for header. Do not remove a write needed by the loop body or later;
// do not cross a goto or an effectful bounds expression.
export function inlineNumericForBounds(ast,bindings,source) {
  const edits=[],removals=[],sym=n=>n?.type==='Identifier'?bindings.nodeSymbol.get(n):null;
  const simple=n=>n?.type==='NumericLiteral'||!!sym(n)||
    (n?.type==='UnaryExpression'&&n.operator==='-'&&n.argument?.type==='NumericLiteral');
  const jump=n=>{
    if(!n||typeof n!=='object')return false;
    if(Array.isArray(n))return n.some(jump);
    if(n.type==='FunctionDeclaration')return false;
    if(n.type==='GotoStatement'||n.type==='LabelStatement')return true;
    return Object.entries(n).some(([k,v])=>!['loc','range','comments','globals','tokens'].includes(k)&&v&&typeof v==='object'&&jump(v));
  };
  walk(ast,block=>{
    if(!Array.isArray(block.body))return;
    for(let i=0;i<block.body.length;i++) {
      let j=i;const defs=new Map();
      for(;j<block.body.length;j++) {
        const st=block.body[j];if(!one(st)||!simple(st.init[0]))break;
        const target=st.variables[0],s=sym(target),from=sym(st.init[0]);
        if(!s||s.captured||!generated.test(target.name)||defs.has(s)||from===s)break;
        defs.set(s,{stmt:st,value:st.init[0],from,index:j,reads:new Set()});
      }
      const loop=block.body[j];if(!defs.size)continue;
      if(loop?.type!=='ForNumericStatement'||jump(loop.body)||
        ![loop.start,loop.end,...(loop.step?[loop.step]:[])].every(simple)){i=Math.max(i,j-1);continue;}
      for(const key of ['start','end','step']) {
        const node=loop[key],def=defs.get(sym(node));if(!def)continue;
        // A source local snapshotted by a later assignment cannot be read at
        // the loop header instead, because its value may have changed.
        if(def.from&&[...defs.entries()].some(([s,d])=>s===def.from&&d.index>def.index))continue;
        def.reads.add(node);edits.push({start:node.range[0],end:node.range[1],text:source.slice(...def.value.range)});loop[key]=def.value;
      }
      for(const [s,def] of defs) {
        if(!def.reads.size||s.references.some(r=>r.role==='read'&&r.location&&r.location.start>=def.stmt.range[1]&&r.location.end<=loop.range[0])||
          [...defs.values()].some(other=>other.from===s))continue;
        const refs=s.references.filter(r=>r.location&&r.location.start>=loop.range[0]&&r.location.end<=loop.range[1]);
        if(refs.some(r=>r.role!=='read'||!def.reads.has(r.node)))continue;
        let killed=false;
        for(let k=j+1;k<block.body.length;k++) {
          const st=block.body[k];if(!['AssignmentStatement','LocalStatement','CallStatement'].includes(st.type))break;
          const rs=s.references.filter(r=>r.location&&r.location.start>=st.range[0]&&r.location.end<=st.range[1]);
          if(rs.some(r=>r.role==='read'))break;
          if(rs.some(r=>r.role==='write')){killed=one(st)&&sym(st.variables[0])===s;break;}
        }
        if(!killed)continue;
        const st=def.stmt,line=source.lastIndexOf('\n',st.range[0]-1)+1,end=source.indexOf('\n',st.range[1]);
        if(!/^[\t ]*$/.test(source.slice(line,st.range[0]))||!/^\s*$/.test(source.slice(st.range[1],end<0?source.length:end)))continue;
        removals.push({block,index:def.index,edit:{start:line,end:end<0?source.length:end+1,text:''}});
      }
      i=j;
    }
  });
  for(const x of [...removals].reverse()){x.block.body.splice(x.index,1);edits.push(x.edit);}
  return edits;
}

// Inline the explicit iterator/state/control triple emitted for generic for.
// All snapshots must be removable, and iterators remain in their original
// order; no change is made to the iterator protocol or returned values.
export function inlineGenericForSetup(ast,bindings,source) {
  const edits=[],removals=[],sym=n=>n?.type==='Identifier'?bindings.nodeSymbol.get(n):null;
  const safeValue=n=>n?.type==='Identifier'||['StringLiteral','NumericLiteral','BooleanLiteral','NilLiteral'].includes(n?.type);
  const hasJump=n=>{
    if(!n||typeof n!=='object')return false;
    if(Array.isArray(n))return n.some(hasJump);
    if(n.type==='FunctionDeclaration')return false;
    if(n.type==='GotoStatement'||n.type==='LabelStatement')return true;
    return Object.entries(n).some(([k,v])=>!['loc','range','comments','globals','tokens'].includes(k)&&v&&typeof v==='object'&&hasJump(v));
  };
  walk(ast,block=>{
    if(!Array.isArray(block.body))return;
    for(let i=0;i+3<block.body.length;i++) {
      const defs=block.body.slice(i,i+3),loop=block.body[i+3];
      if(!defs.every(one)||loop.type!=='ForGenericStatement'||loop.iterators.length!==3||hasJump(loop.body))continue;
      const syms=defs.map(d=>sym(d.variables[0]));
      if(syms.some((s,j)=>!s||s.captured||!generated.test(defs[j].variables[0].name)||!safeValue(defs[j].init[0])||sym(loop.iterators[j])!==s)||new Set(syms).size!==3)continue;
      if(defs.some(d=>d.init[0].type==='Identifier'&&syms.includes(sym(d.init[0]))))continue;
      let unsafe=false;
      for(let j=0;j<3;j++) {
        const s=syms[j],refs=s.references.filter(r=>r.location&&r.location.start>=loop.range[0]&&r.location.end<=loop.range[1]);
        if(refs.some(r=>r.role!=='read'||r.node!==loop.iterators[j])){unsafe=true;break;}
        let killed=false;
        for(let k=i+4;k<block.body.length;k++) {
          const st=block.body[k];if(!['AssignmentStatement','LocalStatement','CallStatement','FunctionDeclaration'].includes(st.type))break;
          const rs=s.references.filter(r=>r.location&&r.location.start>=st.range[0]&&r.location.end<=st.range[1]);
          if(rs.some(r=>r.role==='read'))break;
          if(rs.some(r=>r.role==='write')) {
            killed=(one(st)&&sym(st.variables[0])===s)||(st.type==='FunctionDeclaration'&&!st.isLocal&&sym(st.identifier)===s);break;
          }
        }
        if(!killed){unsafe=true;break;}
      }
      if(unsafe)continue;
      const ranges=[];
      for(const st of defs) {
        const line=source.lastIndexOf('\n',st.range[0]-1)+1,end=source.indexOf('\n',st.range[1]);
        if(!/^[\t ]*$/.test(source.slice(line,st.range[0]))||!/^\s*$/.test(source.slice(st.range[1],end<0?source.length:end))){unsafe=true;break;}
        ranges.push({start:line,end:end<0?source.length:end+1,text:''});
      }
      if(unsafe)continue;
      for(let j=0;j<3;j++) {
        const arg=loop.iterators[j],value=defs[j].init[0];
        edits.push({start:arg.range[0],end:arg.range[1],text:source.slice(...value.range)});loop.iterators[j]=value;
        edits.push(ranges[j]);removals.push({block,index:i+j});
      }
      i+=3;
    }
  });
  for(const x of [...removals].reverse())x.block.body.splice(x.index,1);
  return edits;
}
