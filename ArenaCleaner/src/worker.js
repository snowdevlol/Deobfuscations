import {parentPort,workerData} from 'node:worker_threads';
try {
  const result=workerData.mode==='psu-readable52' ? (await import('./psu-readable52.js')).readablePsuLua52(workerData.source) : workerData.mode==='psu-runtime' ? (await import('./psu-runtime-evidence.js')).applyPsuRuntimeEvidence(workerData.source,workerData.dialect,workerData.events) : workerData.mode==='psu-lua52' ? (await import('./psu-lua52.js')).cleanPsuLua52(workerData.source) : (await import('./cleaner.js')).clean(workerData.source,workerData.options);
  if(result.ok&&workerData.summaryOnly&&!['psu-lua52','psu-runtime','psu-readable52'].includes(workerData.mode)) {
    parentPort.postMessage({ok:true,code:result.code,summary:{changes:result.report.transformations.reduce((sum,item)=>sum+(item.count??1),0),renamed:result.report.renamedVariables.length,unresolved:result.report.cleaned.unresolvedCount,confidence:result.report.confidence,emptyTableEliminated:result.report.transformations.some(item=>item.kind==='eliminate-empty-table'),nilLoopBounds:result.report.registerDiagnostics?.issues?.length??0}});
  } else parentPort.postMessage(result);
} catch { parentPort.postMessage({ok:false,code:'PROCESSING_FAILED'}); }
