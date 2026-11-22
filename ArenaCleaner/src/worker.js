import {parentPort,workerData} from 'node:worker_threads';
import {clean} from './cleaner.js';
try { parentPort.postMessage(clean(workerData.source,workerData.options)); }
catch { parentPort.postMessage({ok:false,code:'PROCESSING_FAILED'}); }
