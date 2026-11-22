import {parse} from './parser.js';
import {analyzeBindings} from './binding-analyzer.js';
import {walk} from './ast.js';
import {applyEdits} from './variable-renamer.js';
import {verifyRenames} from './roundtrip.js';

// Straight-line, scope-aware propagation of explicit string values to their
// actual uses. No evaluation of input or inferred runtime values. Calls,
// branches, labels, jumps, escaping tables and unmodelled statements end facts.
// As with source rewrites generally, debug hooks / allocation observers can
// distinguish the result. Dynamic or escaping pools must remain in the output.
export function cleanPsuLua52(source) {
  try {
    const parsed=parse(source,'lua52');if(!parsed.ok)return parsed;
    const bindings=analyzeBindings(parsed.ast), edits=[], replacedReads=new Set();
    const removals=new Set(), parentBodies=new Map(), poolCandidates=new Map(), literalDefs=[];
    const binding=n=>n?.type==='Identifier'?bindings.nodeSymbol.get(n):null;
    const valid=s=>s?.kind==='local'&&!s.captured;
    const string=n=>n?.type==='StringLiteral'&&typeof n.raw==='string'?n:null;
    const index=n=>n?.type==='NumericLiteral'&&Number.isSafeInteger(n.value)&&n.value>=1?n.value:null;
    walk(parsed.ast,block=>{
      if(!Array.isArray(block.body))return;
      const known=new Map(), pools=new Map();
      let adjacent=null;
      const clear=()=>{known.clear();pools.clear();};
      const mark=(pool,node)=>pool.handled.add(node);
      for(const stmt of block.body) {
        const previous=adjacent;adjacent=null;
        parentBodies.set(stmt,block.body);
        // Any alias, length, unknown index or escape makes the pool opaque.
        // A plain constant index is safe until a later barrier; unhandled
        // references still prevent the pool from being deleted.
        walk(stmt,(node,parent,key)=>{
          if(node.type!=='Identifier')return;
          const pool=pools.get(binding(node));
          if(pool&&!(parent?.type==='IndexExpression'&&key==='base'&&index(parent.index)!==null))pools.delete(pool.sym);
        });
        function valueOf(node) {
          if(string(node))return node;
          const sym=binding(node);
          if(valid(sym))return known.get(sym)||null;
          if(node?.type==='IndexExpression'&&node.base.type==='Identifier') {
            const table=binding(node.base),key=index(node.index),pool=pools.get(table);
            if(pool&&key!==null&&pool.values.has(key))return pool.values.get(key);
          }
          return null;
        }
        function replace(container,key,pos,allowAdjacent=false) {
          const original=pos===undefined?container[key]:container[key][pos];
          const value=valueOf(original)||(allowAdjacent&&previous&&binding(original)===previous.sym?previous.value:null);
          if(!value||original===value)return false;
          if(original.type==='Identifier')replacedReads.add(original);
          if(original.type==='IndexExpression') {const pool=pools.get(binding(original.base));mark(pool,original.base);pool.replaced++;}
          edits.push({start:original.range[0],end:original.range[1],text:source.slice(...value.range)});
          if(pos===undefined)container[key]=value;else container[key][pos]=value;
          return true;
        }
        function rewriteValue(node) {
          if(!node)return;
          if(node.type==='IndexExpression') {
            // The base is an arbitrary value; only the proven key is replaced.
            replace(node,'index');
          } else if(node.type==='CallExpression') {
            if(node.base.type==='IndexExpression')replace(node.base,'index');
            const simple=node.base.type==='Identifier'&&node.base.isLocal===true&&node.arguments.every(a=>(a.type==='Identifier'&&a.isLocal===true)||string(a)||['NumericLiteral','BooleanLiteral','NilLiteral'].includes(a.type));
            for(let i=0;i<node.arguments.length;i++)replace(node,'arguments',i,simple);
          }
        }
        if(stmt.type==='AssignmentStatement'&&stmt.variables.length===1&&stmt.init.length===1) {
          const target=stmt.variables[0], value=stmt.init[0], sym=binding(target);
          if(target.type==='Identifier'&&valid(sym)&&value.type==='TableConstructorExpression'&&value.fields.length===0) {
            known.delete(sym);
            const pool={sym,init:stmt,stores:new Set(),handled:new Set(),values:new Map(),replaced:0};
            pools.set(sym,pool);poolCandidates.set(sym,pool);continue;
          }
          if(target.type==='IndexExpression'&&target.base.type==='Identifier') {
            const tsym=binding(target.base), key=index(target.index), pool=pools.get(tsym), literal=valueOf(value);
            if(pool&&key!==null&&literal) {
              // Do not put the literal in this table store: retain it unless
              // all table uses are proven direct and the whole pool is dead.
              pool.values.set(key,literal);pool.stores.add(stmt);mark(pool,target.base);continue;
            }
            clear();continue;
          }
          if(target.type==='Identifier'&&sym?.kind==='local'&&sym.captured&&string(value)) {
            // The next simple call evaluates the argument before it invokes
            // anything. Captured writes themselves are never removed.
            adjacent={sym,value};clear();continue;
          }
          if(target.type==='Identifier'&&sym?.kind==='local'&&sym.captured) {
            rewriteValue(value);clear();continue;
          }
          if(target.type==='Identifier'&&valid(sym)) {
            if(value.type==='Identifier')replace(stmt,'init',0);
            else if(value.type==='IndexExpression') {
              if(!replace(stmt,'init',0))rewriteValue(value);
            } else rewriteValue(value);
            const current=stmt.init[0],fact=string(current);
            if(fact) {
              known.delete(sym);pools.delete(sym);known.set(sym,fact);
              literalDefs.push({sym,stmt});
              continue;
            }
            // Access/call/arithmetic may invoke user code; do not carry facts
            // over it, except for a simple local alias with no known string.
            if(current.type==='Identifier') {known.delete(sym);pools.delete(sym);continue;}
            clear();continue;
          }
          if(target.type==='MemberExpression') {
            replace(stmt,'init',0);clear();continue;
          }
          clear();continue;
        }
        if(stmt.type==='CallStatement'&&stmt.expression.type==='CallExpression') {
          rewriteValue(stmt.expression);clear();continue;
        }
        if(stmt.type==='ReturnStatement') {
          for(let i=0;i<stmt.arguments.length;i++)replace(stmt,'arguments',i);
          clear();continue;
        }
        // Includes all conditional branches, goto/labels, loops and nested
        // functions: no fact is propagated across a control-flow boundary.
        clear();
      }
    });
    function removable(stmt) {
      const lineStart=source.lastIndexOf('\n',stmt.range[0]-1)+1;
      const lineEnd=source.indexOf('\n',stmt.range[1]);
      const before=source.slice(lineStart,stmt.range[0]);
      const after=source.slice(stmt.range[1],lineEnd<0?source.length:lineEnd);
      return /^[\t ]*$/.test(before)&&/^[\t ]*(?:--.*)?$/.test(after);
    }
    // A fresh, non-captured pool can disappear only if every reference is a
    // recognized literal store or a read already replaced in this pass.
    for(const pool of poolCandidates.values()) {
      const refs=pool.sym.references, writes=refs.filter(r=>r.role==='write');
      if(pool.replaced===0||writes.length!==1||writes[0].node!==pool.init.variables[0]||
        refs.some(r=>r.role==='read'&&!pool.handled.has(r.node))||
        ![pool.init,...pool.stores].every(removable))continue;
      removals.add(pool.init);for(const s of pool.stores)removals.add(s);
    }
    function withinRemoved(node) {
      for(const stmt of removals)if(stmt.range[0]<=node.range[0]&&node.range[1]<=stmt.range[1])return true;
      return false;
    }
    // A literal write can disappear when every read was rewritten and either
    // there is just one write or a later unconditional same-block write kills
    // the value. Never cross branches, labels, loops, returns or nested scopes;
    // a write whose own RHS still reads the old value is not a kill.
    for(const {sym,stmt} of literalDefs) {
      if(!removable(stmt))continue;
      const refs=sym.references, writes=refs.filter(r=>r.role==='write');
      if(writes.length===1&&writes[0].node===stmt.variables[0]&&
        refs.some(r=>r.role==='read'&&(replacedReads.has(r.node)||withinRemoved(r.node)))&&
        !refs.some(r=>r.role==='read'&&!replacedReads.has(r.node)&&!withinRemoved(r.node))) {
        removals.add(stmt);continue;
      }
      const body=parentBodies.get(stmt),at=body.indexOf(stmt);let used=false;
      for(let i=at+1;i<body.length;i++) {
        const next=body[i];
        if(!['AssignmentStatement','LocalStatement','CallStatement'].includes(next.type))break;
        const inside=refs.filter(r=>r.location&&r.location.start>=next.range[0]&&r.location.end<=next.range[1]);
        if(inside.some(r=>r.role==='read'&&!replacedReads.has(r.node)&&!withinRemoved(r.node)))break;
        if(inside.some(r=>r.role==='read'&&(replacedReads.has(r.node)||withinRemoved(r.node))))used=true;
        const write=inside.find(r=>r.role==='write');
        if(write) {
          if(used&&next.type==='AssignmentStatement'&&next.variables.length===1&&
             next.variables[0]===write.node)removals.add(stmt);
          break;
        }
      }
    }
    // If an otherwise removable single-write definition supplies a retained
    // pool store, do not delete it. Dead-store elimination above also rejects
    // unrewritten reads before an unconditional overwrite.
    for(const {sym,stmt} of literalDefs)if(removals.has(stmt)&&sym.references.filter(r=>r.role==='write').length===1&&
      sym.references.some(r=>r.role==='read'&&!replacedReads.has(r.node)&&!withinRemoved(r.node)))removals.delete(stmt);
    // Prune unused names only from uninitialized declarations. Do not touch
    // initializers, comments within the declaration, or captured bindings.
    walk(parsed.ast,node=>{
      if(node.type!=='LocalStatement'||node.init.length!==0)return;
      const raw=source.slice(...node.range);
      if(raw.includes('--')||/[\r\n]/.test(raw))return;
      const dead=variable=>{
        const sym=binding(variable);
        return valid(sym)&&sym.references.length>0&&sym.references.every(ref=>withinRemoved(ref.node)||
          (ref.role==='read'&&(replacedReads.has(ref.node)||edits.some(e=>e.start<=ref.node.range[0]&&ref.node.range[1]<=e.end))));
      };
      const keep=node.variables.filter(variable=>!dead(variable));
      if(keep.length===node.variables.length)return;
      if(!keep.length) {if(removable(node))removals.add(node);return;}
      edits.push({start:node.range[0],end:node.range[1],text:`local ${keep.map(n=>n.name).join(', ')}`});
      node.variables=keep;
    });
    // Edits inside a deleted assignment are subsumed by its removal.
    for(let i=edits.length-1;i>=0;i--)if([...removals].some(s=>s.range[0]<=edits[i].start&&edits[i].end<=s.range[1]))edits.splice(i,1);
    for(const stmt of removals) {
      const start=source.lastIndexOf('\n',stmt.range[0]-1)+1;
      const end=source.indexOf('\n',stmt.range[1]);
      const trailing=source.slice(stmt.range[1],end<0?source.length:end);
      // Preserve trailing user comments, otherwise remove the empty line.
      edits.push(trailing.includes('--')?{start:stmt.range[0],end:stmt.range[1],text:''}:
        {start,end:end<0?source.length:end+1,text:''});
    }
    for(const body of new Set([...removals].map(s=>parentBodies.get(s)))) {
      for(let i=body.length-1;i>=0;i--)if(removals.has(body[i]))body.splice(i,1);
    }
    const code=applyEdits(source,edits),check=parse(code,'lua52');
    if(!check.ok||!verifyRenames(parsed.ast,check.ast,[]))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    return {ok:true,code,summary:{changes:edits.length}};
  } catch {return {ok:false,code:'PROCESSING_FAILED'};}
}
