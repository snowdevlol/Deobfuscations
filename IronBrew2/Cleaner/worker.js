'use strict';
// Bounded worker: inferred local/parameter roles only, no Lua execution.
const {parentPort,workerData}=require('node:worker_threads');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
(async()=>{
  const {renameRegistersSemantically}=require(workerData.renamer);
  const root=workerData.cleanerRoot;
  const [{parse},{analyzeBindings}]=await Promise.all([
    import(pathToFileURL(path.join(root,'parser.js')).href),
    import(pathToFileURL(path.join(root,'binding-analyzer.js')).href),
  ]);
  const source=workerData.source;
  let original, dialect;
  for (const version of ['lua51','lua52']) {
    const parsed=parse(source,version);
    if(parsed.ok) {original=parsed.ast;dialect=version;break;}
  }
  if(!original) return parentPort.postMessage({ok:false});
  const renamed=renameRegistersSemantically(source,{f77:dialect==='lua52',ironbrewNames:true});
  if(renamed===source) return parentPort.postMessage({ok:true,code:source,changes:0});
  const result=parse(renamed,dialect);
  if(!result.ok) return parentPort.postMessage({ok:false});
  const a=analyzeBindings(original), b=analyzeBindings(result.ast);
  const ignore=new Set(['loc','range','comments','globals','tokens']);
  const stack=[[original,result.ast]];
  let changes=0; const edits=[];
  while(stack.length) {
    const [x,y]=stack.pop();
    if(x===null||y===null||typeof x!=='object'||typeof y!=='object') {if(x!==y)return parentPort.postMessage({ok:false});continue;}
    if(Array.isArray(x)||Array.isArray(y)) {
      if(!Array.isArray(x)||!Array.isArray(y)||x.length!==y.length)return parentPort.postMessage({ok:false});
      for(let i=0;i<x.length;i++)stack.push([x[i],y[i]]);continue;
    }
    const kx=Object.keys(x).filter(k=>!ignore.has(k)).sort(), ky=Object.keys(y).filter(k=>!ignore.has(k)).sort();
    if(kx.length!==ky.length||kx.some((k,i)=>k!==ky[i]))return parentPort.postMessage({ok:false});
    if(x.type==='Identifier') {
      const left=a.nodeSymbol.get(x),right=b.nodeSymbol.get(y);
      // Non-bound identifiers include globals, fields, and labels: never rename.
      if((left?.id??null)!==(right?.id??null))return parentPort.postMessage({ok:false});
      if(x.name!==y.name) {if(!left||!right||x.isLocal!==true||y.isLocal!==true)return parentPort.postMessage({ok:false});changes++;edits.push({start:x.range[0],end:x.range[1],text:y.name});}
    }
    for(const key of kx) {
      if(x.type==='Identifier'&&key==='name'&&x.name!==y.name) continue;
      stack.push([x[key],y[key]]);
    }
  }
  let verified=source;
  for(const edit of edits.sort((a,b)=>b.start-a.start)) verified=verified.slice(0,edit.start)+edit.text+verified.slice(edit.end);
  if(verified!==renamed) return parentPort.postMessage({ok:false});
  parentPort.postMessage({ok:true,code:renamed,changes});
})().catch(()=>parentPort.postMessage({ok:false}));
