'use strict';
const {cleanPsuLua52}=require('./arena-cleaner');
const {classifyPsuRaw}=require('./psu-raw');
// Optional static stage: retain the original bytes on any worker or validation
// failure. The worker is resource-limited, not a Lua execution sandbox.
async function improvePsuLua52(data, root, timeoutMs, maxBytes, cleaner=cleanPsuLua52) {
  try {
    const result=await cleaner(data.toString('utf8'),root,timeoutMs);
    if(!result?.ok||typeof result.code!=='string'||!Number.isSafeInteger(result.summary?.changes)||result.summary.changes<1) return null;
    const output=Buffer.from(result.code,'utf8');
    if(output.length>maxBytes||classifyPsuRaw(output).syntax!=='lua52')return null;
    return {data:output,changes:result.summary.changes};
  } catch {return null;}
}
module.exports={improvePsuLua52};
