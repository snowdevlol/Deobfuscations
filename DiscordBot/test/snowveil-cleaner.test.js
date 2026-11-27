'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {HEADER,cleanSnowveilTrace}=require('../src/snowveil-trace-cleaner');
const {runDump}=require('../src/tools');

test('cleaner preserves literal text, diagnostics, important comments and executable statements',async()=>{
 const src=HEADER+'\nlocal x="☃ --[[ simulated return ]]" --[[ simulated return ]]\n-- Arena Env: Path2D uses a simulated two-point offset-only cubic curve\n-- Arena Env: runtime error: important\n-- user comment\nprint(x)\n';
 const out=await cleanSnowveilTrace(src,{timeoutMs:20000});
 assert.match(out,/☃ --\[\[ simulated return \]\]/);assert.match(out,/runtime error: important/);assert.match(out,/-- user comment/);
 assert.doesNotMatch(out,/Path2D uses a simulated/);assert.match(out,/print\(x\)/);assert.ok(out.startsWith(HEADER));
 const {LuauState}=await import('luau-web');let st=await LuauState.createAsync();try{st.loadstring(out,'=cleaned',true);}finally{st.destroy();}
});

test('only recognized traces are cleaned, without executing existing traces',async t=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'snv-clean-'));t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
 const src=HEADER+'\nerror("should never execute") --[[ simulated return ]]\n';
 const input=path.join(tmp,'input.lua'),out=path.join(tmp,'out.luau');fs.writeFileSync(input,src);
 const result=await runDump(input,out,{snowveilClean:true,runtime:'luau',timeoutMs:20000});
 assert.equal(result.snowveilCleaner,'completed');assert.equal(result.existingTrace,true);
 assert.match(fs.readFileSync(out,'utf8'),/error\("should never execute"\)/);
 await assert.rejects(cleanSnowveilTrace('print(1)'),{code:'INVALID_SOURCE'});
});

test('large trace can be formatted within the configured output budget', {timeout:60000},async()=>{
 const text=HEADER+'\nlocal x=0\n'+('x=x+1 --[[ simulated return ]]\n'.repeat(28000))+'print(x)\n';
 assert.ok(Buffer.byteLength(text)>800000);
 const out=await cleanSnowveilTrace(text,{timeoutMs:45000,maxOutputBytes:4*1024*1024});
 assert.ok(Buffer.byteLength(out)>200000);assert.doesNotMatch(out,/\[\[ simulated return \]\]/);assert.match(out,/print\(x\)/);
});

test('submitted dudid trace can be cleaned without executing it', {skip:!process.env.TAMPER_SAMPLE_DIR,timeout:30000},async()=>{
 const input=path.join(process.env.TAMPER_SAMPLE_DIR,'dudid.txt');const data=fs.readFileSync(input);
 assert.equal(crypto.createHash('sha256').update(data).digest('hex'),'c019f8916724482adc8fd47d5ff7cf17fc8817ee60974f8585583d39fe857d09');
 const cleaned=await cleanSnowveilTrace(data.toString('utf8'),{timeoutMs:20000});
 assert.match(cleaned,/print\("test"\)/);assert.match(cleaned,/simulated Path2D result/);assert.doesNotMatch(cleaned,/\[\[ simulated return \]\]/);
 const {LuauState}=await import('luau-web');const vm=await LuauState.createAsync();try{vm.loadstring(cleaned,'=dudid',true);}finally{vm.destroy();}
});

test('invalid trace remains unchanged when cleanup cannot be verified',async t=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'snv-invalid-'));t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
 const source=HEADER+'\nlocal x = (\n';const input=path.join(tmp,'input.lua'),output=path.join(tmp,'out.lua');fs.writeFileSync(input,source);
 const result=await runDump(input,output,{snowveilClean:true,runtime:'luau',timeoutMs:10000});
 assert.equal(result.snowveilCleaner,'failed');assert.equal(fs.readFileSync(output,'utf8'),source);
});
