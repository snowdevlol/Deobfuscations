'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {dumpEnvironment} = require('../src/dumper');
const identities=['Delta','Solara','Xeno','Hydrogen','Opiumware'];
const script = `
local who, version = identifyexecutor()
print('identity',who,version)
local decoded=crypt.base64.decode('aGVsbG8=')
print('base64', decoded, base64.decode(crypt.base64encode(decoded)))
setclipboard('memory-only'); print('clipboard',getclipboard())
makefolder('dir'); makefolder('dir/sub'); writefile('dir/a','x'); writefile('dir/sub/b','y')
local listing=listfiles('dir'); print('list',#listing,listing[1],listing[2])
local ui=gethui(); local gui=Instance.new('ScreenGui',ui); gui.Name='TestGui'
print('ui',ui==gethui(),gui.Parent==ui,ui:FindFirstChild('TestGui')==gui)
local response=http.request({Url='https://example.org/no-network'})
print('network',response.Success,response.StatusCode)
loadstring('print("simulated payload reached")')()
`;
for (const name of identities) test(`${name} shared simulated API runs in isolation`,async()=>{
 const r=JSON.parse((await dumpEnvironment(script,{executor:name,trace:true,timeoutMs:15000})).source);
 assert.equal(r.diagnostics.status,'completed', JSON.stringify(r.diagnostics));
 assert.deepEqual(r.trace.executor,{name,simulated:true});
 for(const args of [`"identity", "${name}", "1.0.0"`,'"base64", "hello", "hello"','"clipboard", "memory-only"','"list", 2, "dir/a", "dir/sub"','"ui", true, true, true','"network", false, 0','"simulated payload reached"'])
   assert.ok(r.trace.events.some(e=>e.type==='invoke'&&e.args===args),`${name}: ${args}`);
 assert.ok(r.trace.events.some(e=>e.type==='executor_call'&&e.name==='request'));
 assert.ok(!r.trace.events.some(e=>e.type==='executor_call'&&e.name==='setclipboard'&&e.args.includes('memory-only')));
});
test('clipboard state is fresh and bounded for every run',async()=>{
 const source=`print('initial',getclipboard()=='');local ok=pcall(setclipboard,string.rep('x',65537));print('bounded',ok,getclipboard()=='')`;
 const r=JSON.parse((await dumpEnvironment(source,{executor:'Delta',trace:true,timeoutMs:15000})).source);
 assert.equal(r.diagnostics.status,'completed');
 for(const args of ['"initial", true','"bounded", false, true'])assert.ok(r.trace.events.some(e=>e.type==='invoke'&&e.args===args));
});
test('automatic candidates include Xeno and the surface remains opt-in', async()=>{
 const {resolveExecutorCandidates}=require('../../Env/executor-profile');
 assert.ok(resolveExecutorCandidates({executor:'auto'}).list.some(e=>e.name==='Xeno'));
 const r=JSON.parse((await dumpEnvironment('print(crypt==nil, gethui==nil)',{executor:'off',trace:true,timeoutMs:15000})).source);
 assert.equal(r.trace.executor,null);
 assert.ok(r.trace.events.some(e=>e.type==='invoke'&&e.args==='true, true'));
});
