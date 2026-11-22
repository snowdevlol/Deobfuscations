// Recognize an exact syntactic cycle in sequential explicit numeric keys or
// array fields. This is a report only: repeated expressions are never removed,
// evaluated, or assumed to have equal runtime values.
function fingerprint(value) {
  if(value?.type==='Identifier') return `id:${value.name}:${value.isLocal}`;
  if(['StringLiteral','NumericLiteral','BooleanLiteral','NilLiteral'].includes(value?.type)) return `${value.type}:${value.raw}`;
  return null;
}
export function tableInfo(node) {
  const signature=[]; let supported=true;
  for(let i=0;i<node.fields.length;i++) {
    const field=node.fields[i];
    if(field.type==='TableKey' && (field.key?.type!=='NumericLiteral'||field.key.value!==i+1)) return {fields:node.fields.length,sequential:false,period:null};
    if(!['TableKey','TableValue'].includes(field.type)) return {fields:node.fields.length,sequential:false,period:null};
    const key=fingerprint(field.value);
    if(key===null) supported=false;
    signature.push(key);
  }
  if(!supported||signature.length<2) return {fields:node.fields.length,sequential:true,period:null};
  const prefix=new Array(signature.length).fill(0);
  for(let i=1;i<signature.length;i++) {
    let j=prefix[i-1];while(j>0&&signature[i]!==signature[j]) j=prefix[j-1];
    if(signature[i]===signature[j]) j++;prefix[i]=j;
  }
  const candidate=signature.length-prefix.at(-1);
  return {fields:node.fields.length,sequential:true,period:candidate*2<=signature.length?candidate:null};
}
