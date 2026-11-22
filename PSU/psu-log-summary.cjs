'use strict';
// This summarizes recorded observations, never static guesses or program-wide
// coverage. Order and firstSequence are retained for correlation with the log.
function summarize(events, maxUnique=256) {
  const groups={missingGlobals:new Map(),rawGlobalReads:new Map(),propertyReads:new Map(),calls:new Map(),environmentCalls:new Map()};
  const omitted={missingGlobals:0,rawGlobalReads:0,propertyReads:0,calls:0,environmentCalls:0};
  function add(group,fields,event) {
    const entries=Object.entries(fields);
    if(entries.some(([,value])=>typeof value!=='string'||value.length>2048)) {omitted[group]++;return;}
    const key=JSON.stringify(entries.map(([,value])=>value));
    const map=groups[group]; let item=map.get(key);
    if(!item) {
      if(map.size>=maxUnique){omitted[group]++;return;}
      item={...fields,count:0,firstSequence:Number.isSafeInteger(event.sequence)?event.sequence:null};map.set(key,item);
    }
    item.count++;
  }
  for(const event of events) {
    if(!event||typeof event!=='object')continue;
    if(event.type==='global_missing')add('missingGlobals',{name:event.name},event);
    else if(event.type==='global_raw_read')add('rawGlobalReads',{name:event.name,state:event.value},event);
    else if(event.type==='property_read')add('propertyReads',{receiver:event.path,name:event.name},event);
    else if(event.type==='call')add('calls',{path:event.path},event);
    else if(event.type==='invoke')add('calls',{path:event.name},event);
    else if(event.type==='environment_call')add('environmentCalls',{name:event.name},event);
  }
  return {basis:'Recorded events only; counts are not full execution coverage. Proxy paths and results may be simulated.',
    names:Object.fromEntries(Object.entries(groups).map(([name,map])=>[name,[...map.values()]])),
    limits:{maxUniquePerCategory:maxUnique,omittedEvents:omitted}};
}
module.exports={summarize};
