'use strict';
const {parentPort,workerData} = require('node:worker_threads');
try {
  const clean=require('./decoded-source-cleanup').cleanDecodedSource;
  const first=clean(workerData.source,workerData.syntax);
  const second=first.changes ? clean(first.source,first.syntax) : first;
  parentPort.postMessage(second===first ? first : {...second,changes:first.changes+second.changes});
}
catch {parentPort.postMessage(null);}
