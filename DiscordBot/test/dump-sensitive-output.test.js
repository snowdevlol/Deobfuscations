'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {containsConfiguredSecret}=require('../src/sensitive-output');
const {runDump}=require('../src/tools');
const {dumpEnvironment}=require('../src/dumper');
const secret='sentinel-secret-1594287-not-a-real-token';
test('tripwire detects direct, base64 and hex forms without disclosing the value',()=>{
 const env={DISCORD_TOKEN:secret};
 for(const value of [secret,Buffer.from(secret).toString('base64'),Buffer.from(secret).toString('base64url'),Buffer.from(secret).toString('hex')]) assert.equal(containsConfiguredSecret('x'+value+'y',env),true);
 assert.equal(containsConfiguredSecret(secret,{NOT_SENSITIVE:secret}),false);
 assert.equal(containsConfiguredSecret('normal output',env),false);
});
test('dump and JSON with an exact configured credential are withheld', {timeout:15000},async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dump-secret-')); t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const old=process.env.DISCORD_TOKEN;process.env.DISCORD_TOKEN=secret;t.after(()=>{if(old===undefined)delete process.env.DISCORD_TOKEN;else process.env.DISCORD_TOKEN=old;});
 for(const [i,options] of [{runtime:'legacy'},{runtime:'luau'},{trace:true},{snowveilClean:true,runtime:'luau'}].entries()){
  const input=path.join(dir,`in${i}.lua`),output=path.join(dir,`out${i}.lua`);fs.writeFileSync(input,`print(${JSON.stringify(secret)})`);
  await assert.rejects(runDump(input,output,{...options,timeoutMs:5000}),{code:'DUMPER_SENSITIVE_OUTPUT'});
  assert.equal(fs.existsSync(output),false);
 }
});
test('legacy and Luau workers do not expose sentinel parent environment or host file through common APIs', {timeout:15000},async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dump-host-secret-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const host=path.join(dir,'secret.txt');fs.writeFileSync(host,secret);
 process.env.ARENA_TEST_SECRET=secret;t.after(()=>delete process.env.ARENA_TEST_SECRET);
 const source=`local function try(f) local ok,v=pcall(f); if ok then print(v) else print('blocked') end end\ntry(function() return os.getenv('ARENA_TEST_SECRET') end)\ntry(function() local f=io.open(${JSON.stringify(host)},'r'); return f and f:read('*a') end)\ntry(function() return readfile(${JSON.stringify(host)}) end)`;
 for(const runtime of ['legacy','luau']){
  const result=await dumpEnvironment(source,{runtime,timeoutMs:5000});
  assert.doesNotMatch(result.source,new RegExp(secret));
 }
});

// A credential does not have to be the configured one to be a credential. The
// case that matters is the one the input scan cannot see: a token assembled at
// run time, the way one falls out of a decoded payload, printed into the trace.
const assembled = ['MTIzNDU2Nzg5MDEyMzQ1Njc4', 'GaBcDe', 'abcdEFGHijklMNOPqrstuvwxyz0123456789'].join('.');
test('a token assembled at run time is removed from the delivered trace', {timeout:30000}, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dump-scrub-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const [id, stamp, hmac] = assembled.split('.');
  const input = path.join(dir, 'in.lua');
  fs.writeFileSync(input, [
    `local id = "${id}"`,
    `local stamp = "${stamp}"`,
    `local hmac = "${hmac}"`,
    'print("captured", id .. "." .. stamp .. "." .. hmac)',
  ].join('\n'));
  // The input carries no token shape, so this is not the hostile-file path: it
  // is the delivered text that has to be clean.
  assert.equal(require('../src/credential-scrub').hasCredential(fs.readFileSync(input, 'utf8')), false);
  const output = path.join(dir, 'out.luau');
  let result;
  try { result = await runDump(input, output, { runtime: 'luau', timeoutMs: 20000 }); } catch (error) {
    if (error.code === 'DUMPER_UNAVAILABLE' || /wasmoon|not installed/i.test(error.message)) return t.skip('the Luau runtime is not installed here');
    throw error;
  }
  assert.ok(result.size > 0);
  const delivered = fs.readFileSync(output, 'utf8');
  assert.ok(!delivered.includes(assembled), 'the trace does not carry the token');
  assert.match(delivered, /\[credential removed\]/, 'and it says so in place');
});
