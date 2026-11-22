import {parentPort,workerData} from 'node:worker_threads';
import {clean} from './cleaner.js';
import {cleanPsuLua52} from './psu-lua52.js';
try {
  const result=workerData.mode==='psu-lua52' ? cleanPsuLua52(workerData.source) : clean(workerData.source,workerData.options);
  if(result.ok&&workerData.summaryOnly&&workerData.mode!=='psu-lua52') {
    parentPort.postMessage({ok:true,code:result.code,summary:{changes:result.report.transformations.reduce((sum,item)=>sum+(item.count??1),0),renamed:result.report.renamedVariables.length,unresolved:result.report.cleaned.unresolvedCount,confidence:result.report.confidence,emptyTableEliminated:result.report.transformations.some(item=>item.kind==='eliminate-empty-table'),nilLoopBounds:result.report.registerDiagnostics?.issues?.length??0}});
  } else parentPort.postMessage(result);
} catch { parentPort.postMessage({ok:false,code:'PROCESSING_FAILED'}); }
