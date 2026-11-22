'use strict';
const $=id=>document.getElementById(id);
const input=$('input'),output=$('output'),status=$('status');
let result=null, compared=null;
function disable() { result=null; for(const id of ['copy','download','compare','report']) $(id).disabled=true; if(compared) {compared.remove();compared=null;} }
function clearResult() {disable(); for(const id of ['ast-view','mapping-view','table-view','unresolved-view','history-view','flow-view','report-view']) $(id).textContent='Run analysis to view details.'; output.value=''; $('output-size').textContent='0 characters'; for(const id of ['renamed','removed','functions','tables','unresolved','confidence']) $(id).textContent='—';}
function message(text){status.textContent=text;}
function download(name,contents,type) {const blob=new Blob([contents],{type});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
input.addEventListener('input',()=>{$('input-size').textContent=`${input.value.length.toLocaleString()} characters`;clearResult();$('output-status').textContent='INPUT CHANGED';});
$('dialect').addEventListener('change',()=>{clearResult();$('output-status').textContent='DIALECT CHANGED';});
$('strict').addEventListener('change',()=>{clearResult();$('output-status').textContent='MODE CHANGED';});
$('clean').addEventListener('click',async()=>{
  clearResult();$('output-status').textContent='ANALYZING';$('analysis-progress').hidden=false;$('clean').disabled=true;message('Parsing and analyzing source…');
  const source=input.value,dialect=$('dialect').value,strict=$('strict').checked;
  try {
    if(!source.trim()) {$('output-status').textContent='AWAITING INPUT';message('Add source to analyze.');return;}
    const response=await fetch('/api/clean',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({source,dialect,strict})});
    const data=await response.json();
    if(!data.ok) {$('output-status').textContent='ANALYSIS FAILED';message(`${data.code}${data.diagnostics?.line ? ` · line ${data.diagnostics.line}, column ${data.diagnostics.column}` : ''}. Source was not changed.`);return;}
    if(input.value!==source||$('dialect').value!==dialect||$('strict').checked!==strict) {message('Input changed during analysis. Run Clean again.');return;}
    result=data; output.value=data.code; $('output-size').textContent=`${data.code.length.toLocaleString()} characters`; $('output-status').textContent='CANDIDATE READY';
    const r=data.report;
    const show=(id,data)=>{const text=JSON.stringify(data,null,2);$(id).textContent=text.length>1000000?text.slice(0,1000000)+'\n… viewer truncated; download the complete report.':text;};
    show('ast-view',r.ast);show('mapping-view',{renamed:r.renamedVariables,scopeAnalysis:r.scopeAnalysis});show('table-view',{tables:r.original.tableDetails,truncated:r.original.tablesTruncated});show('unresolved-view',r.unresolvedAnalysis);show('history-view',r.transformations);show('flow-view',{controlFlow:r.controlFlow,deadCode:r.deadCode,psuPatterns:r.psuPatterns,tables:r.original.tableDetails,constants:r.constantAnalysis,dataFlow:r.dataFlow,registerOrigins:r.registerOrigins,registerDiagnostics:r.registerDiagnostics});show('report-view',r);
    $('renamed').textContent=r.renamedVariables.length; $('removed').textContent=r.removedStatements.length; $('functions').textContent=r.original.functions; $('tables').textContent=r.original.tables; $('unresolved').textContent=r.original.unresolvedCount; $('confidence').textContent=r.confidence;
    for(const id of ['copy','download','compare','report']) $(id).disabled=false;
    if(compared) {compared.remove();compared=null;}
    message(r.registerDiagnostics?.issues?.length?'Analysis complete · loop bound is nil in this reconstruction · review before use':'Analysis complete · review before use');
  } catch {$('output-status').textContent='SERVICE UNAVAILABLE';message('Could not reach the analysis service.');} finally {$('analysis-progress').hidden=true;$('clean').disabled=false;}
});
$('copy').addEventListener('click',async()=>{if(!result)return;try{await navigator.clipboard.writeText(result.code);message('Output copied.');}catch{output.select();message('Clipboard unavailable; output selected for copying.');}});
$('download').addEventListener('click',()=>{if(result) download('arena-cleaned.lua',result.code,'text/plain;charset=utf-8');});
$('report').addEventListener('click',()=>{if(result) download('arena-cleaner-report.json',JSON.stringify(result.report,null,2)+'\n','application/json');});
$('compare').addEventListener('click',()=>{
  if(!result)return;
  if(compared){compared.remove();compared=null;return;}
  compared=document.createElement('div');compared.className='compare-box';
  const title=document.createElement('strong');title.textContent='Line comparison';
  const note=document.createElement('p');note.textContent='Lines are compared by position, not aligned as a diff. Exact edit locations are in the JSON report.';
  const list=document.createElement('pre');
  const a=input.value.split('\n'),b=result.code.split('\n'),changes=[];
  for(let i=0;i<Math.max(a.length,b.length);i++){if(a[i]!==b[i]){changes.push(`L${i+1}\n- ${a[i]??''}\n+ ${b[i]??''}`);if(changes.length===100){changes.push('… comparison limited to 100 changed lines');break;}}}
  list.textContent=changes.join('\n\n')||'No lines changed.';
  compared.append(title,note,list);document.querySelector('.below').after(compared);
});
