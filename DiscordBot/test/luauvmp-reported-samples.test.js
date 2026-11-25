'use strict';
// Optional static regressions: supply a local corpus directory, never execute Lua.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {spawnSync}=require('node:child_process');
const samples=process.env.LUAUVMP_REPORTED_SAMPLES;
const root=path.resolve(__dirname,'../..','LuauVMP');
const env={PATH:'/usr/bin:/bin',LANG:'C.UTF-8',PYTHONDONTWRITEBYTECODE:'1',PYTHONPATH:[root,process.env.LUAUVMP_DEPS||''].filter(Boolean).join(':')};
const sha=(algorithm,data)=>crypto.createHash(algorithm).update(data).digest('hex');
const blob=data=>sha('sha1',Buffer.concat([Buffer.from(`blob ${data.length}\0`),data]));
function python(args,expected=0){const r=spawnSync('/usr/bin/python3.11',['-m','luauvmp',...args],{env,encoding:'utf8',timeout:30000,maxBuffer:4*1024*1024});assert.equal(r.status,expected,r.stderr);return r.stdout;}
const cases=[
 ['0117c58ad59a8954','d658455c8bac02a6f6ecbb7b6dff7fb445ac4be3','0b9cb070a440be0cd52b83b58c250d2328e7b1eb61953a15ae0f94c85df11347',19],
 ['0aef49f3f3ef8bc8','7cd522feb7a354e6bea3436e70d240e6b1b06d13','3be1062a3a33f1cfe5badf90286fed86208cda79f961e26209298a903ffdaed3',971]
];
for(const [name,inputHash,outputHash,unhandled] of cases)test(`reported MoonVeil ${name}: incomplete upstream result is reproduced statically`,{skip:!samples},t=>{
 const input=path.join(samples,`${name}.lua`),bytes=fs.readFileSync(input);assert.equal(blob(bytes),inputHash);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'moonveil-corpus-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const output=path.join(dir,'out');python(['deobf',input,'-o',output]);const result=fs.readFileSync(output+'.deobf.lua');
 assert.equal(sha('sha256',result),outputHash);assert.equal((result.toString('utf8').match(/-- unhandled OP\d+ at \d+/g)||[]).length,unhandled);
});
test('reported Luraph v14.7 wrapper is rejected by upstream static detector', {skip:!samples},()=>{
 const input=path.join(samples,'01385d4abb32dd0a.lua'),bytes=fs.readFileSync(input);
 assert.equal(blob(bytes),'8a649db6be6aaa2446c831b83590c3fadd77b393');
 const report=JSON.parse(python(['luraph-diagnose',input,'--json'],1));
 assert.equal(report.detected,false);assert.equal(report.raw_lph_streams,0);assert.equal(report.layout,'not-luraph');
});
