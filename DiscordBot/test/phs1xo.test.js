'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const luaparse=require('luaparse');
const {decode,decodeFields,MAX_INPUT,MAX_PAYLOAD}=require('../src/phs1xo-decoder');
const {runPhs1xo}=require('../src/phs1xo');
const {analyze}=require('../src/detect');
const {parseCommand}=require('../src/commands');
const field=v=>({type:'TableValue',value:{type:'StringLiteral',value:v}});
async function withFiles(fn){
  const dir=await fs.promises.mkdtemp(path.join(os.tmpdir(),'phs1xo-'));
  try{const input=path.join(dir,'in.lua'),output=path.join(dir,'out.lua');await fs.promises.writeFile(input,'return 1');return await fn({dir,input,output});}
  finally{await fs.promises.rm(dir,{recursive:true,force:true});}
}
const valid=(b=Buffer.from('hello'))=>JSON.stringify({kind:'phs1xo-static-payload',base64:b.toString('base64'),size:b.length});

test('byte table decoding preserves every possible byte without evaluating expressions',()=>{
  assert.deepEqual(decodeFields(Array.from({length:256},(_,i)=>field(String.fromCharCode(i)))),Buffer.from(Array.from({length:256},(_,i)=>i)));
  for(const fields of [[],[field('')],[field('ab')],[field('\u0100')],[{type:'TableKey',value:{type:'StringLiteral',value:'x'}}],[{type:'TableValue',value:{type:'CallExpression'}}]])
    assert.throws(()=>decodeFields(fields),{code:'PHS1XO_UNSUPPORTED'});
  assert.throws(()=>decodeFields(Array(MAX_PAYLOAD+1)),{code:'PHS1XO_UNSUPPORTED'});
});
test('invalid and oversized input fails closed; command is registered',()=>{
  for(const s of ['','return 1','--// Obfuscated Code\nreturn 1','IlIlIlIlIlIlIlIlII=1; os.execute("NO")'])
    assert.throws(()=>decode(Buffer.from(s)),{code:'PHS1XO_UNSUPPORTED'});
  assert.throws(()=>decode(Buffer.alloc(MAX_INPUT+1)),{code:'PHS1XO_UNSUPPORTED'});
  assert.equal(parseCommand('.phs https://example.org/test.lua').tool.key,'phs1xo');
  assert.equal(analyze('--// Obfuscated Code\nreturn 1').candidates.some(x=>x.family==='PHS1XO'),false);
});
test('adapter bounds the worker, clears secrets and preserves bytes',async()=>withFiles(async({dir,input,output})=>{
  let call;const bytes=Buffer.from([0,65,255,10]);
  const result=await runPhs1xo(input,output,{tmpDir:dir,maxOutputBytes:4096,timeoutMs:30000,runProcess:async(cmd,args,opts)=>{
    call={cmd,args,opts};return {stdout:valid(bytes)};
  }});
  assert.equal(call.cmd,'/usr/bin/prlimit');assert.ok(call.args.includes('--cpu=16'));assert.ok(call.args.includes('--max-old-space-size=192'));
  assert.equal(call.opts.timeoutMs,15000);assert.equal(call.opts.env.DISCORD_TOKEN,undefined);assert.equal(call.opts.env.NODE_OPTIONS,undefined);
  assert.equal(result.partialKind,'phs1xo-payload');assert.equal(result.inspectionOnly,true);assert.equal(result.binary,true);
  assert.deepEqual(fs.readFileSync(output),bytes);
}));
test('adapter rejects malformed worker replies and leaves no output',async()=>{
  for(const stdout of ['', 'not json','{}',JSON.stringify({kind:'phs1xo-static-payload',size:1,base64:'YQ'}),
    JSON.stringify({kind:'phs1xo-static-payload',size:2,base64:'YQ=='})])
    await withFiles(async({dir,input,output})=>{
      await assert.rejects(runPhs1xo(input,output,{tmpDir:dir,runProcess:async()=>({stdout})}),{code:'PHS1XO_FAILED'});
      assert.equal(fs.existsSync(output),false);
    });
});
test('adapter rejects unsupported input, timeouts, stale files and output races',async()=>withFiles(async({dir,input,output})=>{
  await assert.rejects(runPhs1xo(input,output,{tmpDir:dir}),{code:'PHS1XO_UNSUPPORTED'});
  await assert.rejects(runPhs1xo(input,output,{tmpDir:dir,runProcess:async()=>{throw Object.assign(Error('timeout'),{code:'ETIMEDOUT'});}}),{code:'ETIMEDOUT'});
  assert.equal(fs.existsSync(output),false);
  await fs.promises.writeFile(output,'old');await assert.rejects(runPhs1xo(input,output,{tmpDir:dir}),{code:'PHS1XO_FAILED'});
  assert.equal(fs.readFileSync(output,'utf8'),'old');await fs.promises.rm(output);
  await fs.promises.symlink(input,output);
  await assert.rejects(runPhs1xo(input,output,{tmpDir:dir}),{code:'PHS1XO_FAILED'});
  assert.equal(fs.readFileSync(input,'utf8'),'return 1');await fs.promises.rm(output);
  await fs.promises.symlink(path.join(dir,'missing'),output);
  await assert.rejects(runPhs1xo(input,output,{tmpDir:dir,runProcess:async()=>({stdout:valid()})}),{code:'PHS1XO_FAILED'});
  assert.equal((await fs.promises.lstat(output)).isSymbolicLink(),true);await fs.promises.rm(output);
  await assert.rejects(runPhs1xo(input,input,{tmpDir:dir}),{code:'PHS1XO_FAILED'});
  await assert.rejects(runPhs1xo(input,output,{tmpDir:dir,runProcess:async()=>{fs.writeFileSync(output,'race');return {stdout:valid()};}}),{code:'PHS1XO_FAILED'});
  assert.equal(fs.readFileSync(output,'utf8'),'race');
}));

test('upstream generator matrix: exact recovered bytes, cosmetic changes and rejected code changes', {skip:!process.env.PHS1XO_SAMPLES},()=>{
  for(let i=0;i<30;i++){
    const input=fs.readFileSync(path.join(process.env.PHS1XO_SAMPLES,`matrix-${i}.lua`));
    const expected=fs.readFileSync(path.join(process.env.PHS1XO_SAMPLES,`matrix-${i}.expected`));
    assert.deepEqual(decode(input),expected);
    const text=input.toString('latin1');
    const pretty=Buffer.from(text.replace(/^--[^\n]*/, '-- changed comment').replace('local ', 'local\n'),'latin1');
    assert.deepEqual(decode(pretty),expected);
    assert.equal(analyze(text).candidates.some(c=>c.family==='PHS1XO'),true);
    assert.throws(()=>decode(Buffer.from(text+'\nprint("unexpected")','latin1')),{code:'PHS1XO_UNSUPPORTED'});
    assert.throws(()=>decode(Buffer.from(text.replace('table.concat','table.sort'),'latin1')),{code:'PHS1XO_UNSUPPORTED'});
  }
  const source=fs.readFileSync(path.join(process.env.PHS1XO_SAMPLES,'matrix-0.lua'),'latin1');
  const conflict=analyze('-- This file was generated using Luraph Obfuscator v1 by memcorrupt.\n'+source);
  assert.equal(conflict.status,'conflict');
  assert.ok(conflict.candidates.some(c=>c.family==='PHS1XO'));
  assert.ok(conflict.candidates.some(c=>c.family==='Luraph'));
  const ast=luaparse.parse(source,{luaVersion:'5.1',encodingMode:'pseudo-latin1',ranges:true});
  const [start,end]=ast.body[9].init[0].range;
  const bytes=Buffer.from(Array.from({length:256},(_,i)=>i));
  const table='{'+Array.from(bytes,b=>`'\\${String(b).padStart(3,'0')}'`).join(',')+'}';
  assert.deepEqual(decode(Buffer.from(source.slice(0,start)+table+source.slice(end),'latin1')),bytes);
  const injected=source.slice(0,start)+"{'a',os.execute('bad')}"+source.slice(end);
  assert.throws(()=>decode(Buffer.from(injected,'latin1')),{code:'PHS1XO_UNSUPPORTED'});
});

test('upstream sample is extracted by a real limited worker', {skip:!process.env.PHS1XO_SAMPLES},async()=>withFiles(async({dir,input,output})=>{
  const fixture=path.join(process.env.PHS1XO_SAMPLES,'matrix-0.lua');await fs.promises.copyFile(fixture,input);
  const before=await fs.promises.readFile(input);const result=await runPhs1xo(input,output,{tmpDir:dir});
  assert.equal(result.partialKind,'phs1xo-payload');
  assert.deepEqual(await fs.promises.readFile(output),await fs.promises.readFile(path.join(process.env.PHS1XO_SAMPLES,'matrix-0.expected')));
  assert.deepEqual(await fs.promises.readFile(input),before);
}));

test('large supported literal table is bounded and output limit fails without an artifact', {skip:!process.env.PHS1XO_SAMPLES},async()=>withFiles(async({dir,input,output})=>{
  const source=fs.readFileSync(path.join(process.env.PHS1XO_SAMPLES,'matrix-0.lua'),'latin1');
  const ast=luaparse.parse(source,{luaVersion:'5.1',encodingMode:'pseudo-latin1',ranges:true});
  const [start,end]=ast.body[9].init[0].range;
  const big='{'+Array(65000).fill("'\\065'").join(',')+'}';
  await fs.promises.writeFile(input,source.slice(0,start)+big+source.slice(end),'latin1');
  const result=await runPhs1xo(input,output,{tmpDir:dir});
  assert.equal(result.size,65000);assert.deepEqual(await fs.promises.readFile(output),Buffer.alloc(65000,65));
  await fs.promises.rm(output);
  await assert.rejects(runPhs1xo(input,output,{tmpDir:dir,maxOutputBytes:1000}),{code:'OUTPUT_LIMIT'});
  assert.equal(fs.existsSync(output),false);
}));
