import {parentPort,workerData} from 'node:worker_threads';
import {decompileCore} from './core.js';
try { parentPort.postMessage(decompileCore(workerData.source,workerData.options)); }
catch { parentPort.postMessage({ok:false,code:'PROCESSING_FAILED',report:null,diagnostics:{}}); }
