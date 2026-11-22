import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,link,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {runCli} from '../bin/lua-readable.js';

async function workspace(t) {
  const dir=await mkdtemp(path.join(tmpdir(),'lua-readable-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  return {input:path.join(dir,'input.lua'),output:path.join(dir,'output.lua'),dir};
}
function capture(){let text='';return {write(value){text+=value},get text(){return text}};}
test('CLI writes a static Lua candidate and a JSON report', async t=>{
  const {input,output}=await workspace(t),err=capture();
  await writeFile(input,'local L1_1=1\nreturn L1_1');
  assert.equal(await runCli([input,'-o',output,'--target','lua51','--names','off','--report'],err),0);
  assert.match(await readFile(output,'utf8'),/^-- reading aid, equivalence not proven/);
  const report=JSON.parse(err.text);assert.equal(report.ok,true);assert.equal(report.report.family,'unluac');
});
test('CLI options disable passes and invalid flags are fixed errors', async t=>{
  const {input,output}=await workspace(t),err=capture();
  await writeFile(input,'local x\nx=x\nreturn x');
  assert.equal(await runCli([input,'-o',output,'--no-normalize'],err),0);
  assert.match(await readFile(output,'utf8'),/x = x/);
  assert.equal(await runCli([input,'-o',output,'--no-not-a-pass'],err),2);
  assert.match(err.text,/INVALID_OPTIONS/);
  assert.doesNotMatch(err.text,/not-a-pass|input\.lua/);
});
test('CLI parse errors contain code and numeric location only, leaving output unchanged', async t=>{
  const {input,output}=await workspace(t),err=capture();
  await writeFile(input,'local secret_token = (');await writeFile(output,'unchanged');
  assert.equal(await runCli([input,'-o',output],err),1);
  assert.equal(await readFile(output,'utf8'),'unchanged');
  assert.match(err.text,/PARSE_FAILED/);assert.doesNotMatch(err.text,/secret_token/);
});
test('CLI refuses input/output alias, symlink and hardlink without damaging input', async t=>{
  const {input,dir}=await workspace(t),err=capture();
  await writeFile(input,'return 1');
  const hard=path.join(dir,'hard.lua'),sym=path.join(dir,'sym.lua');
  await link(input,hard);await symlink(input,sym);
  for(const out of [input,hard,sym]) assert.notEqual(await runCli([input,'-o',out],err),0);
  assert.equal(await readFile(input,'utf8'),'return 1');
});
test('CLI rejects input size before reading or writing output', async t=>{
  const {input,output}=await workspace(t),err=capture();
  await writeFile(input,'x'.repeat(1024*1024+1));
  assert.equal(await runCli([input,'-o',output],err),1);
  assert.match(err.text,/INPUT_LIMIT/);
});
test('CLI rejects FIFO inputs and outputs without blocking', {skip:process.platform==='win32'}, async t=>{
  const {input,output,dir}=await workspace(t);
  const {execFileSync,spawnSync}=await import('node:child_process');
  const fifo=path.join(dir,'fifo'); execFileSync('mkfifo',[fifo]);
  const cli=new URL('../bin/lua-readable.js',import.meta.url).pathname;
  await writeFile(input,'return 1');
  for(const args of [[fifo,'-o',output],[input,'-o',fifo]]) {
    const result=spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:1500});
    assert.equal(result.error,undefined);
    assert.equal(result.status,1);
    assert.match(result.stderr,/^(?:INPUT_FAILED|OUTPUT_FAILED)\n$/);
  }
});
test('CLI supports disabling literal value propagation', async t=>{
  const {input,output}=await workspace(t),err=capture();
  await writeFile(input,'function cb() local L0_2 L0_2="Players" print(L0_2) end');
  assert.equal(await runCli([input,'-o',output,'--names','off','--no-values'],err),0);
  assert.match(await readFile(output,'utf8'),/print\(L0_2\)/);
});
