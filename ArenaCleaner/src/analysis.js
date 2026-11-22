import {walk,isLabel} from './ast.js';
import {tableInfo} from './table-analyzer.js';
const unknown=/^(?:unresolved_\d+|UNKNOWN_(?:VALUE|CALL|ENV)(?:_\w+)?)$/i;
export function analyze(ast) {
  let nodes=0,statements=0,functions=0,tables=0,loops=0,branches=0,largestTable=0,unresolvedCount=0;
  const unresolved=[],tableDetails=[]; let truncated=false, tablesTruncated=false;
  walk(ast,(n,p,k)=>{
    nodes++;
    if(n.type.endsWith('Statement')) statements++;
    if(n.type==='FunctionDeclaration') functions++;
    if(n.type==='TableConstructorExpression') {
      tables++;largestTable=Math.max(largestTable,n.fields.length);
      if(tableDetails.length<128) tableDetails.push({line:n.loc.start.line,column:n.loc.start.column,start:n.range[0],...tableInfo(n)}); else tablesTruncated=true;
    }
    if(['ForNumericStatement','ForGenericStatement','WhileStatement','RepeatStatement'].includes(n.type)) loops++;
    if(n.type==='IfStatement') branches++;
    if(n.type==='Identifier'&&!isLabel(p,k)&&unknown.test(n.name)) {
      unresolvedCount++;
      if(unresolved.length<1000) unresolved.push({name:n.name,line:n.loc.start.line,column:n.loc.start.column}); else truncated=true;
    }
  });
  return {nodes,statements,functions,tables,largestTable,loops,branches,unresolvedCount,unresolved,truncated,tableDetails,tablesTruncated};
}
