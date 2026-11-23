'use strict';
// Follow only syntactically proven instruction boundaries. Unknown instructions
// reachable from an entry point still fail closed. This is static analysis; no
// Lua code, handler, or submitted program is executed.
const TERMINAL = new Set(['returnNone','returnTop','tailFixed']);
const CONDITIONAL = new Set(['test','testTrue','testSet','eq','eqKR','forPrep','forLoop']);

function traceReachable(root, handlerFor) {
  const paths=new Map(), opcodeMap={}, prototypeQueue=[{proto:root,path:'0'}];
  let captureLocalOp=null;
  while (prototypeQueue.length) {
    const {proto,path}=prototypeQueue.pop();
    if (paths.has(path)) continue;
    const code=proto.instructions, starts=new Set(), owners=new Map(), queue=[1];
    paths.set(path,starts);
    while (queue.length) {
      const start=queue.pop();
      if (!Number.isInteger(start) || start<1 || start>=code.length) throw Error('invalid reachable instruction pointer');
      if (starts.has(start)) continue;
      if (owners.has(start)) throw Error('branch into superinstruction');
      const first=code[start], handler=handlerFor(first.op);
      if (!handler?.operations?.length) throw Error(`unsupported VM handler ${first.op}`);
      const operations=handler.operations;
      opcodeMap[first.op]=operations;
      let cursor=start, last=null;
      for (let j=0;j<operations.length;j++) {
        const kind=operations[j],inst=code[cursor];
        if (!inst) throw Error('truncated superinstruction');
        if (owners.has(cursor)) throw Error('overlapping superinstruction');
        owners.set(cursor,start);cursor++;last={kind,inst,index:cursor-1};
        if ((TERMINAL.has(kind) || CONDITIONAL.has(kind) || kind==='jump') && j!==operations.length-1) throw Error('unsupported VM control flow');
        if (kind==='closure') {
          if (j!==operations.length-1 || !Number.isInteger(handler.localCaptureOpcode)) throw Error('unsupported closure handler');
          if (captureLocalOp!==null && captureLocalOp!==handler.localCaptureOpcode) throw Error('inconsistent capture handlers');
          captureLocalOp=handler.localCaptureOpcode;
          if ((inst.kFlags & 6) || !Number.isInteger(inst.b) || !proto.prototypes[inst.b] ||
              !Number.isInteger(inst.c) || inst.c<0 || inst.c>64) throw Error('unsupported closure captures');
          for (let k=0;k<inst.c;k++) {
            const capture=code[cursor];
            if (!capture || capture.kFlags!==0) throw Error('unsupported closure captures');
            if (owners.has(cursor)) throw Error('overlapping superinstruction');
            owners.set(cursor,start);cursor++;
          }
          prototypeQueue.push({proto:proto.prototypes[inst.b],path:`${path}.${inst.b}`});
        }
      }
      starts.add(start);
      if (TERMINAL.has(last.kind)) continue;
      if (last.kind==='jump' || CONDITIONAL.has(last.kind)) {
        const inst=last.inst;
        if ((inst.kFlags & 2) || !Number.isInteger(inst.b) || inst.b<0 || inst.b>=code.length-1) throw Error('invalid jump');
        queue.push(inst.b+1);
        if (CONDITIONAL.has(last.kind)) {
          // Tests skip the next instruction on their true arm; numeric loops
          // instead fall through to the next instruction when not branching.
          queue.push(last.kind==='forPrep' || last.kind==='forLoop' ? cursor : last.index+2);
        }
      } else queue.push(cursor);
    }
  }
  return {paths,opcodeMap,captureLocalOp};
}
module.exports={traceReachable};
