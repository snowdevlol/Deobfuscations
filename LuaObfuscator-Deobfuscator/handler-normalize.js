'use strict';
// Conservative syntactic normalization of handler bodies. No Lua is executed.
const {parse} = require('luaparse');

function staticNumber(node) {
  if (!node || typeof node !== 'object') return null;
  if (node.type === 'NumericLiteral') return Number.isSafeInteger(node.value) ? node.value : null;
  if (node.type === 'UnaryExpression' && node.operator === '-') {
    const x=staticNumber(node.argument); return x!==null && Number.isSafeInteger(-x) ? -x : null;
  }
  if (node.type !== 'BinaryExpression') return null;
  const x=staticNumber(node.left),y=staticNumber(node.right);
  if (x===null || y===null) return null;
  const r=node.operator==='+' ? x+y : node.operator==='-' ? x-y : node.operator==='*' ? x*y : null;
  return r!==null && Number.isSafeInteger(r) ? r : null;
}
function fold(node, inCondition=false) {
  if (Array.isArray(node)) return node.map(n=>fold(n));
  if (!node || typeof node !== 'object') return node;
  const value=staticNumber(node);
  if (value!==null && node.type!=='NumericLiteral') return {type:'NumericLiteral',value,raw:String(value)};
  const out={};
  for (const [key,val] of Object.entries(node)) {
    if (['range','loc'].includes(key)) continue;
    out[key]=fold(val,(node.type==='IfClause'||node.type==='ElseifClause') && key==='condition');
  }
  // These rewrites are valid for truth testing but not generally for values:
  // nil or false yields false, whereas nil alone yields nil.
  if (inCondition && out.type==='LogicalExpression') {
    const l=out.left;
    if (l?.type==='BooleanLiteral' && ((out.operator==='and' && l.value) || (out.operator==='or' && !l.value))) return out.right;
    if (l?.type==='BinaryExpression') {
      const x=staticNumber(l.left),y=staticNumber(l.right);
      if (x!==null && y!==null) {
        const b={'<':x<y,'<=':x<=y,'>':x>y,'>=':x>=y,'==':x===y,'~=':x!==y}[l.operator];
        if (b!==undefined && ((out.operator==='and' && b) || (out.operator==='or' && !b))) return out.right;
      }
    }
    const r=out.right;
    if (r?.type==='BooleanLiteral' && ((out.operator==='or' && !r.value) || (out.operator==='and' && r.value))) return out.left;
    if (r?.type==='BinaryExpression') {
      const x=staticNumber(r.left),y=staticNumber(r.right);
      if (x!==null && y!==null) {
        const b={'<':x<y,'<=':x<=y,'>':x>y,'>=':x>=y,'==':x===y,'~=':x!==y}[r.operator];
        if (b!==undefined && ((out.operator==='or' && !b) || (out.operator==='and' && b))) return out.left;
      }
    }
  }
  return out;
}
function hasName(node, names) {
  if (!node || typeof node!=='object') return false;
  if (Array.isArray(node)) return node.some(n=>hasName(n,names));
  if (node.type==='Identifier' && names.has(node.name)) return true;
  return Object.entries(node).some(([k,v])=>!['range','loc'].includes(k) && hasName(v,names));
}
function normalizeLocals(body, hoisted=[]) {
  const temps=new Set(hoisted), statements=[];
  for (const n of body) {
    if (n.type==='LocalStatement') {
      if (!n.variables.every(x=>x.type==='Identifier')) throw Error('invalid local');
      const names=new Set(n.variables.map(x=>x.name));
      if (n.init.some(x=>hasName(x,names))) throw Error('self-referencing local initializer');
      for (const name of names) { if (temps.has(name)) throw Error('duplicate local'); temps.add(name); }
      if (n.init.length) statements.push({type:'AssignmentStatement',variables:n.variables,init:n.init});
    } else statements.push(n);
  }
  // Alpha-renaming order follows first reference, not declaration order.
  const order=[],seen=new Set();
  function scan(n,parent,key) {
    if (!n || typeof n!=='object') return;
    if (Array.isArray(n)) { n.forEach(x=>scan(x,parent,key)); return; }
    if (n.type==='Identifier' && temps.has(n.name) && !(parent?.type==='MemberExpression' && key==='identifier') && !(parent?.type==='TableKeyString' && key==='key')) {
      if (!seen.has(n.name)) {seen.add(n.name); order.push(n.name);}
    }
    for (const k of Object.keys(n).sort()) if (!['range','loc','raw'].includes(k)) scan(n[k],n,k);
  }
  scan(statements);
  const decl=order.length ? [{type:'LocalStatement',variables:order.map(name=>({type:'Identifier',name})),init:[]}] : [];
  return [...decl,...statements];
}
// Only simplify +0 for the program counter and temporaries directly loaded
// from operand A. Lifting validates A as a bounded nonnegative integer.
function simplifyNumericTemps(node, roles, numericOperandFields = [2]) {
  const known=new Set(Object.keys(roles).filter(k=>roles[k]==='$PC' || roles[k]==='$NUMERIC'));
  const boundedRegisters=new Set();
  function collect(n) {
    if (!n || typeof n!=='object') return;
    if (Array.isArray(n)) {n.forEach(collect);return;}
    if ((n.type==='AssignmentStatement' || n.type==='LocalStatement') && n.variables.length===1 && n.init.length===1 && n.variables[0].type==='Identifier') {
      const x=n.init[0], index=staticNumber(x?.index);
      if (x?.type==='IndexExpression' && x.base?.type==='Identifier' && roles[x.base.name]==='$I' && numericOperandFields.includes(index)) {
        known.add(n.variables[0].name);
        if (index===2) boundedRegisters.add(n.variables[0].name);
      }
    }
    for (const v of Object.values(n)) collect(v);
  }
  collect(node);
  function safe(n,depth=0) {
    if (!n || depth>32) return false;
    if (n.type==='Identifier') return known.has(n.name);
    const k=staticNumber(n);if (k!==null) return Math.abs(k)<=65536;
    return n.type==='BinaryExpression' && (n.operator==='+' || n.operator==='-') && safe(n.left,depth+1) && safe(n.right,depth+1);
  }
  function rewrite(n) {
    if (Array.isArray(n)) return n.map(rewrite);
    if (!n || typeof n!=='object') return n;
    const x={};for(const [k,v] of Object.entries(n)) x[k]=rewrite(v);
    if (x.type==='BinaryExpression' && x.operator==='+') {
      if (staticNumber(x.right)===0 && safe(x.left)) return x.left;
      if (staticNumber(x.left)===0 && safe(x.right)) return x.right;
      // Operand A is validated as a bounded integer register before lifting.
      // Only reassociate its literal integer offsets, never arbitrary Lua values.
      const left=x.left, first=staticNumber(left?.right), second=staticNumber(x.right);
      if (left?.type==='BinaryExpression' && left.operator==='+' && left.left?.type==='Identifier' &&
          boundedRegisters.has(left.left.name) && first!==null && second!==null &&
          Math.abs(first)<=65536 && Math.abs(second)<=65536 && Math.abs(first+second)<=65536) {
        return {type:'BinaryExpression',operator:'+',left:left.left,right:{type:'NumericLiteral',value:first+second,raw:String(first+second)}};
      }
    }
    return x;
  }
  return rewrite(node);
}
// Unroll only literal-state while/if scaffolding. Conditions must be pure and
// decidable; no emitted statement may read/write the state, declare locals or
// break out of the loop. Anything ambiguous is left untouched.
function unflatten(node, evaluate) {
  let budget=128;
  function hasBreak(n) {
    if (!n || typeof n!=='object') return false;
    if (Array.isArray(n)) return n.some(hasBreak);
    if (n.type==='FunctionDeclaration') return false;
    return n.type==='BreakStatement' || Object.values(n).some(hasBreak);
  }
  function runLoop(loop,state,initial) {
    if (loop.type!=='WhileStatement' || loop.condition?.type!=='BooleanLiteral' || !loop.condition.value || loop.body.some(s=>s.type!=='IfStatement')) return null;
    let value=initial;const output=[];let steps=0;
    while (++steps<=128) {
      const before=value;let progressed=false;
      for (const condition of loop.body) {
        let chosen=null;
        for (const clause of condition.clauses) {
          if (clause.type==='ElseClause') {chosen=clause;break;}
          const result=evaluate(clause.condition,state,value);
          if (typeof result!=='boolean' && typeof result!=='number') return null;
          if (result!==false) {chosen=clause;break;}
        }
        if (!chosen) continue;
        for (const statement of chosen.body) {
          if (statement.type==='BreakStatement') return output;
          if (statement.type==='AssignmentStatement' && statement.variables.length===1 && statement.init.length===1 && statement.variables[0]?.type==='Identifier' && statement.variables[0].name===state) {
            const next=staticNumber(statement.init[0]); if (next===null || Math.abs(next)>1000000) return null;
            value=next;progressed=true;continue;
          }
          if (statement.type==='LocalStatement' || hasBreak(statement) || hasName(statement,new Set([state]))) return null;
          output.push(statement); if (output.length>4096) return null;
          if (statement.type==='ReturnStatement' || (statement.type==='DoStatement' && statement.body.at(-1)?.type==='ReturnStatement')) return output;
        }
      }
      if (!progressed || value===before) return null;
    }
    return null;
  }
  function visit(n) {
    if (Array.isArray(n)) {
      let block=n.map(visit);
      for (let i=0;i<block.length && budget>0;i++) {
        const decl=block[i];
        if (decl?.type!=='LocalStatement' || decl.variables.length!==1 || decl.init.length!==1 || decl.variables[0].type!=='Identifier') continue;
        const initial=staticNumber(decl.init[0]);if (initial===null) continue;
        let j=i+1;
        while (block[j]?.type==='LocalStatement' && block[j].init.length===0) j++;
        const loop=block[j],state=decl.variables[0].name;
        if (!loop || block.slice(i+1,j).some(s=>hasName(s,new Set([state]))) || block.slice(j+1).some(s=>hasName(s,new Set([state])))) continue;
        const flat=runLoop(loop,state,initial);if (!flat) continue;
        block=[...block.slice(0,i),...block.slice(i+1,j),...flat,...block.slice(j+1)];budget--;i--;
      }
      return block;
    }
    if (!n || typeof n!=='object') return n;
    const out={};for(const [k,v] of Object.entries(n)) out[k]=visit(v);return out;
  }
  return visit(node);
}
module.exports={fold,normalizeLocals,staticNumber,simplifyNumericTemps,unflatten,parse};
