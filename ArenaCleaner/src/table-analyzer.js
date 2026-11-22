// Recognize an exact syntactic cycle in sequential explicit numeric keys or
// array fields. This is a report only: repeated expressions are never removed,
// evaluated, or assumed to have equal runtime values.
function fingerprint(value) {
  if(value?.type==='Identifier') return `id:${value.name}:${value.isLocal}`;
  if(['StringLiteral','NumericLiteral','BooleanLiteral','NilLiteral'].includes(value?.type)) return `${value.type}:${value.raw}`;
  return null;
}
export function tableInfo(node) {
  const signature=[]; let supported=true,sequential=true;
  let stringValues=0,numericValues=0,explicitNumericKeys=0;const counts=new Map();
  for(let i=0;i<node.fields.length;i++) {
    const field=node.fields[i];
    if(field.type==='TableKey'&&field.key?.type==='NumericLiteral') explicitNumericKeys++;
    if(field.type==='TableKey' && (field.key?.type!=='NumericLiteral'||field.key.value!==i+1)) sequential=false;
    if(!['TableKey','TableValue'].includes(field.type)) sequential=false;
    if(field.value?.type==='StringLiteral') stringValues++;
    if(field.value?.type==='NumericLiteral') numericValues++;
    const key=fingerprint(field.value);
    if(key===null) supported=false;
    else counts.set(key,(counts.get(key)||0)+1);
    signature.push(key);
  }
  const details={fields:node.fields.length,sequential,period:null,stringValues,numericValues,explicitNumericKeys,repeatedSyntaxGroups:[...counts.values()].filter(n=>n>1).length};
  if(!sequential||!supported||signature.length<2) return details;
  const prefix=new Array(signature.length).fill(0);
  for(let i=1;i<signature.length;i++) {
    let j=prefix[i-1];while(j>0&&signature[i]!==signature[j]) j=prefix[j-1];
    if(signature[i]===signature[j]) j++;prefix[i]=j;
  }
  const candidate=signature.length-prefix.at(-1);
  details.period=candidate*2<=signature.length?candidate:null;
  return details;
}

// Associate constructor bindings and lexical references without claiming that
// a reference is safe, dead, or necessarily observes the original table.
export function attachTableUsage(ast,details,bindings,walk) {
  const byOffset=new Map(details.map(x=>[x.start,x]));
  walk(ast,(n,parent)=>{
    if(n.type!=='TableConstructorExpression'||!parent||!['LocalStatement','AssignmentStatement'].includes(parent.type)) return;
    const detail=byOffset.get(n.range[0]);if(!detail)return;
    const i=parent.init.indexOf(n),variable=parent.variables[i];
    if(parent.init.length!==parent.variables.length||variable?.type!=='Identifier')return;
    const symbol=bindings.nodeSymbol.get(variable);if(!symbol)return;
    detail.binding={id:symbol.id,name:symbol.name,readCount:symbol.references.filter(r=>r.role==='read').length,writeCount:symbol.references.filter(r=>r.role==='write').length,
      references:symbol.references.slice(0,100).map(r=>({role:r.role,location:r.location})),truncated:symbol.references.length>100};
  });
}
