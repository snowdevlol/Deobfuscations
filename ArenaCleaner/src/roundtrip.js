// Ensure the reparsed candidate differs only by the intended identifier edits.
// This is a structural guard, not behavioral equivalence proof.
export function verifyRenames(original, output, edits, compactedTables = new Set()) {
  const byStart=new Map(edits.map(e=>[e.start,e.text]));
  const skip=new Set(['loc','range','comments','globals','tokens']);
  const stack=[[original,output]];
  while(stack.length) {
    const [a,b]=stack.pop();
    if(a===null||b===null||typeof a!=='object'||typeof b!=='object') {if(a!==b)return false;continue;}
    if(Array.isArray(a)||Array.isArray(b)) {
      if(!Array.isArray(a)||!Array.isArray(b)||a.length!==b.length)return false;
      for(let i=0;i<a.length;i++)stack.push([a[i],b[i]]);continue;
    }
    const ka=Object.keys(a).filter(k=>!skip.has(k)).sort(),kb=Object.keys(b).filter(k=>!skip.has(k)).sort();
    if(ka.length!==kb.length||ka.some((k,i)=>k!==kb[i]))return false;
    for(const key of ka) {
      if(a.type==='TableConstructorExpression'&&key==='fields'&&compactedTables.has(a.range?.[0])) {
        if(!Array.isArray(b.fields)||b.fields.length!==0)return false;
      } else if(a.type==='Identifier'&&key==='name'&&byStart.has(a.range?.[0])) {
        if(b.name!==byStart.get(a.range[0]))return false;
      } else stack.push([a[key],b[key]]);
    }
  }
  return true;
}
