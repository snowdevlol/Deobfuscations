'use strict';
// This worker only parses emitted source; it never executes Lua.
const {parentPort,workerData}=require('node:worker_threads');
try {
  const {cleanDecodedSource}=require('./decoded-source-cleanup');
  const luaparse=require('luaparse');
  let syntax=null;
  for (const [name,version] of [['lua51','5.1'],['lua52','5.2'],['lua53','5.3']]) {
    try {luaparse.parse(workerData.source,{luaVersion:version});syntax=name;break;} catch {}
  }
  const result=syntax==='lua51'||syntax==='lua52' ? cleanDecodedSource(workerData.source,syntax) : {source:workerData.source,changes:0};
  const named=require('./xhider-names').inferXHiderNames(result.source,syntax);
  parentPort.postMessage({source:named.source,changes:result.changes+named.changes,valid:syntax!==null});
} catch { parentPort.postMessage(null); }
