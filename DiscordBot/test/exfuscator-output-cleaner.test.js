'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {cleanFields,cleanExfuscatorOutput}=require('../src/exfuscator-output-cleaner');

test('cleaner rewrites literal field indexes only in code, preserving comments and data',()=>{
  const input=`-- keep obj["Fake"] and UNRESOLVED\nlocal a = obj["Name"]\n;(a)["Parent"] = other['Value']\nlocal b = obj["end"]\nlocal c = {["Name"] = "obj[\\"Name\\"]"}\nlocal d = [=[obj["Fake"]]=]\n--[=[ obj["Fake"] ]=]\nlocal e = x[1]["Value"]\n`;
  const r=cleanFields(input);
  assert.equal(r.refused,false); assert.equal(r.changes,4);
  assert.equal(r.source,`-- keep obj["Fake"] and UNRESOLVED\nlocal a = obj.Name\n;(a).Parent = other.Value\nlocal b = obj["end"]\nlocal c = {["Name"] = "obj[\\"Name\\"]"}\nlocal d = [=[obj["Fake"]]=]\n--[=[ obj["Fake"] ]=]\nlocal e = x[1].Value\n`);
  assert.deepEqual(cleanFields(r.source),{source:r.source,changes:0,refused:false});
});

test('cleaner refuses malformed literals, unsupported backticks and resource limits',()=>{
  for (const text of ['x["a"]\n--[=[ open', 'x["a"]\n"unterminated', 'x["a"]\n`interpolated`', 'x\0']) {
    const r=cleanFields(text); assert.equal(r.refused,true); assert.equal(r.source,text); assert.equal(r.changes,0);
  }
});

test('cleaned field accesses retain lookup and write metamethod behavior in isolation', {timeout:30000}, async t=>{
  const {runExfuscatorEnv}=require('../../ExFuscatorEnv');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'exf-clean-semantics-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const source=`local t=setmetatable({}, {__index=function(_,k) print('get',k) return 7 end, __newindex=function(_,k,v) print('set',k,v) end})
print(t["read"])
t["write"] = 42
return true`;
  const cleaned=cleanFields(source);
  assert.equal(cleaned.changes,2);
  const traces=[];
  for (const [i,text] of [source,cleaned.source].entries()) {
    const input=path.join(dir,`input-${i}.lua`), output=path.join(dir,`trace-${i}.luau`);
    fs.writeFileSync(input,text);
    const r=await runExfuscatorEnv(input,output,{timeoutMs:20000});
    assert.equal(r.diagnostic.status,'completed'); traces.push(fs.readFileSync(output,'utf8'));
  }
  assert.equal(traces[0],traces[1]);
  assert.match(traces[0],/print\("get", "read"\)/);
  assert.match(traces[0],/print\("set", "write", 42\)/);
});

test('output cleaner preserves existing output on refusal and keeps safety barrier',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'exf-field-clean-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const out=path.join(dir,'out.lua');
  const source='-- UNRESOLVED\nerror("UNRESOLVED: runtime guards and environment have not been recovered")\nlocal x = obj["Name"]\n';
  fs.writeFileSync(out,source);
  let result=await cleanExfuscatorOutput({outputPath:out,size:Buffer.byteLength(source)});
  assert.deepEqual(result.outputCleaner,{status:'completed',changes:1});
  assert.equal(fs.readFileSync(out,'utf8'),source.replace('obj["Name"]','obj.Name'));
  fs.writeFileSync(out,'obj["Name"]\n"unclosed');
  result=await cleanExfuscatorOutput({outputPath:out});
  assert.deepEqual(result.outputCleaner,{status:'skipped',changes:0});
  assert.equal(fs.readFileSync(out,'utf8'),'obj["Name"]\n"unclosed');
});
