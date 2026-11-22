import {walk} from './walk.js';
import {functionOwners} from './function-owners.js';

const generated=/^(?:L\d+_\d+|A\d+_\d+|r\d+|v\d+)$/;
const literalTypes=new Set(['StringLiteral','NumericLiteral','BooleanLiteral','NilLiteral']);
const localId=node=>node?.type==='Identifier'&&node.isLocal===true;
const decl=(parent,key)=>
  (parent?.type==='LocalStatement'&&key==='variables') ||
  (parent?.type==='FunctionDeclaration'&&key==='parameters') ||
  (parent?.type==='FunctionDeclaration'&&key==='identifier'&&parent.isLocal) ||
  (parent?.type==='ForNumericStatement'&&key==='variable') ||
  (parent?.type==='ForGenericStatement'&&key==='variables');
const nonValue=(parent,key)=>
  (parent?.type==='MemberExpression'&&key==='identifier') ||
  (parent?.type==='TableKeyString'&&key==='key') ||
  parent?.type==='GotoStatement'||parent?.type==='LabelStatement';

// Propagate explicit literals only. Assignments remain in place; this does not
// reconstruct constants that are absent from the input. Facts do not cross
// control-flow boundaries, and captured/shadowed/upvalue locals are excluded.
export function propagateValues(ir) {
  const owners=functionOwners(ir.ast), stats=new WeakMap();
  function isSafeLocal(scope,name) {
    let byName=stats.get(scope);
    if(!byName) {
      byName=new Map();
      const prelude=new Set();
      for(const statement of scope.body) {
        if(statement.type!=='LocalStatement') break;
        prelude.add(statement);
      }
      walk(scope,(node,parent,key)=>{
        if(!localId(node)||!generated.test(node.name)||nonValue(parent,key)) return;
        let entry=byName.get(node.name);
        if(!entry) {entry={declarations:0,unsafe:false,dominating:false};byName.set(node.name,entry);}
        if(owners.get(node)!==scope) entry.unsafe=true;
        if(decl(parent,key)) {
          entry.declarations++;
          if((parent?.type==='LocalStatement'&&key==='variables'&&prelude.has(parent)) ||
             (parent===scope&&key==='parameters')) entry.dominating=true;
        }
      });
      stats.set(scope,byName);
    }
    const info=byName.get(name);
    return !!info&&!info.unsafe&&info.dominating&&info.declarations===1;
  }
  let count=0;
  walk(ir.ast,block=>{
    if(!Array.isArray(block.body)) return;
    const scope=owners.get(block);
    if(!scope) return;
    const known=new Map();
    function read(node) {
      walk(node,(item,parent,key)=>{
        if(!localId(item)||nonValue(parent,key)||!known.has(item.name)) return;
        if(['CallExpression','TableCallExpression','StringCallExpression','MemberExpression','IndexExpression'].includes(parent?.type)&&key==='base') return;
        const literal=known.get(item.name);
        delete item.name; delete item.isLocal;
        Object.assign(item,literal);
        count++;
      });
    }
    for(const statement of block.body) {
      if(statement.type==='AssignmentStatement') {
        for(const target of statement.variables) if(target.type!=='Identifier') read(target);
        read(statement.init);
        for(const target of statement.variables) if(localId(target)) known.delete(target.name);
        if(statement.variables.length===statement.init.length) {
          statement.variables.forEach((variable,index)=>{
            const value=statement.init[index];
            if(localId(variable)&&generated.test(variable.name)&&literalTypes.has(value?.type)&&isSafeLocal(scope,variable.name)) known.set(variable.name,value);
          });
        }
      } else if(statement.type==='LocalStatement') {
        read(statement.init);
        for(const variable of statement.variables) known.delete(variable.name);
        if(statement.variables.length===statement.init.length) {
          statement.variables.forEach((variable,index)=>{
            const value=statement.init[index];
            if(localId(variable)&&generated.test(variable.name)&&literalTypes.has(value?.type)&&isSafeLocal(scope,variable.name)) known.set(variable.name,value);
          });
        }
      } else if(statement.type==='CallStatement') read(statement.expression);
      else if(statement.type==='ReturnStatement') read(statement.arguments);
      else known.clear();
    }
  });
  return count;
}
