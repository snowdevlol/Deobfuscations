'use strict';
const {cleanPsuLua52,readablePsuLua52}=require('./arena-cleaner');
async function cleanAndRead(source,root,timeoutMs) {
  const start=Date.now();
  const literal=await cleanPsuLua52(source,root,timeoutMs);
  const prior=literal?.ok?literal.code:source;
  const timeLeft=timeoutMs-(Date.now()-start);
  if(timeLeft<=0)return literal;
  const readable=await readablePsuLua52(prior,root,timeLeft);
  if(!readable?.ok)return literal;
  return {...readable,summary:{changes:(literal?.ok?literal.summary.changes:0)+readable.summary.changes}};
}
const {classifyPsuRaw}=require('./psu-raw');
// Optional static stage: retain the original bytes on any worker or validation
// failure. The worker is resource-limited, not a Lua execution sandbox.
async function improvePsuLua52(data, root, timeoutMs, maxBytes, cleaner=cleanAndRead) {
  try {
    const result=await cleaner(data.toString('utf8'),root,timeoutMs);
    if(!result?.ok||typeof result.code!=='string'||!Number.isSafeInteger(result.summary?.changes)||result.summary.changes<1) return null;
    const output=Buffer.from(result.code,'utf8');
    if(output.length>maxBytes||classifyPsuRaw(output).syntax!=='lua52')return null;
    return {data:output,changes:result.summary.changes};
  } catch {return null;}
}
module.exports={improvePsuLua52};
