'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {runExfuscatorEnv} = require('../../ExFuscatorEnv');
const {runProcess} = require('../src/process-runner');
const {parseCommand} = require('../src/commands');
const {runTool} = require('../src/tools');

const root = path.resolve(__dirname, '../..');
function temp(t) { const dir=fs.mkdtempSync(path.join(os.tmpdir(), 'exf-env-test-')); t.after(()=>fs.rmSync(dir,{recursive:true,force:true})); return dir; }

test('ExFuscator Env is a separate command from the original Env', () => {
  assert.equal(parseCommand('.exfenv').tool.key, 'exfenv');
  assert.equal(parseCommand('.dump').tool.key, 'dump');
  assert.equal(parseCommand('.exf').tool.key, 'exfuscator');
});

test('separate logger records synthetic PlayerGui and TweenInfo without inventing callback bodies', {timeout:30000}, async t => {
  const dir=temp(t), input=path.join(dir,'input.lua'), output=path.join(dir,'result.luau');
  fs.writeFileSync(input, `local players = game:GetService('Players')
local gui = players.LocalPlayer:WaitForChild('PlayerGui')
local screen = Instance.new('ScreenGui')
screen.Parent = gui
local ts = game:GetService('TweenService')
local info = TweenInfo.new(0.25, Enum.EasingStyle.Quart, Enum.EasingDirection.Out)
local tw = ts:Create(screen, info, {Name='demo'})
tw:Play()
screen.Activated:Connect(function() print('hidden callback') end)
return true, 65\n`);
  const r=await runTool('exfenv',input,output,{timeoutMs:20000});
  assert.equal(r.diagnostic.status,'completed');
  assert.equal(r.diagnostic.taskErrors,0);
  const source=fs.readFileSync(output,'utf8');
  assert.match(source,/partial behavioral trace/);
  assert.match(source,/WaitForChild\("PlayerGui"\)/);
  assert.match(source,/TweenInfo\.new\(0\.25, Enum\.EasingStyle\.Quart, Enum\.EasingDirection\.Out\)/);
  assert.match(source,/function body not captured/);
  assert.doesNotMatch(source,/hidden callback/);
  assert.match(source,/return true, 65/);
});

test('logger preserves incomplete runtime errors and refuses output overwrite', {timeout:30000}, async t => {
  const dir=temp(t), input=path.join(dir,'input.lua'), output=path.join(dir,'result.luau');
  fs.writeFileSync(input, 'print("before") error("deliberate")');
  const r=await runExfuscatorEnv(input,output,{timeoutMs:20000});
  assert.equal(r.diagnostic.status,'runtime_error');
  assert.match(fs.readFileSync(output,'utf8'),/Runtime error/);
  const existing=fs.readFileSync(output,'utf8');
  await assert.rejects(runExfuscatorEnv(input,output,{timeoutMs:20000}), e=>e.code==='EEXIST');
  assert.equal(fs.readFileSync(output,'utf8'),existing);
});

test('missing sandbox marker fails closed and leaves no output', {timeout:20000}, async t => {
  const dir=temp(t), input=path.join(dir,'input.lua'), output=path.join(dir,'result.luau');
  fs.writeFileSync(input,'print(1)');
  await assert.rejects(runExfuscatorEnv(input,output,{runProcess:async()=>({stdout:'{}',stderr:''})}), e=>e.code==='EXF_ENV_UNAVAILABLE');
  assert.equal(fs.existsSync(output),false);
});

test('nonterminating input times out and cannot leave an output', {timeout:20000}, async t => {
  const dir=temp(t), input=path.join(dir,'input.lua'), output=path.join(dir,'result.luau');
  fs.writeFileSync(input,'while true do end');
  await assert.rejects(runExfuscatorEnv(input,output,{timeoutMs:3000}), e=>e.code==='ETIMEDOUT');
  assert.equal(fs.existsSync(output),false);
});

test('isolation denies host files, network and subprocess creation', {timeout:20000}, async t => {
  const dir=temp(t);
  fs.writeFileSync(path.join(dir,'runner.mjs'), `import fs from 'node:fs'; import net from 'node:net'; import {spawnSync} from 'node:child_process';
let file=false,child=false;
try { fs.readFileSync('/etc/passwd'); } catch { file=true; }
let netBlocked = await new Promise(resolve => {
  try { const s=net.connect({host:'127.0.0.1',port:9}); s.on('error', e=>resolve(e.code==='EPERM')); s.on('connect',()=>{s.destroy();resolve(false)}); }
  catch (e) { resolve(e.code==='EPERM'); }
});
try { const r=spawnSync('/usr/bin/id'); child=!!r.error; } catch { child=true; }
fs.writeSync(1,JSON.stringify({file,netBlocked,child}));`);
  const result=await runProcess('/usr/bin/python3',[path.join(root,'ExFuscatorEnv/sandbox.py'),dir,process.execPath],{timeoutMs:10000, maxOutputBytes:10000});
  assert.match(result.stderr,/EXF_ENV_SANDBOX_READY/);
  assert.deepEqual(JSON.parse(result.stdout),{file:true,netBlocked:true,child:true});
});

test('submitted sample records simulated top-level UI in isolated ExFuscator Env',
  {skip:!process.env.EXF_USER_SAMPLE, timeout:60000}, async t => {
  const input=process.env.EXF_USER_SAMPLE;
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'),
    'a15d4f4e090c18906ef0b8e3b6a4b62925867cb385eff4491071bb3c3a0085ea');
  const output=path.join(temp(t),'result.luau');
  const r=await runExfuscatorEnv(input,output,{timeoutMs:45000});
  assert.equal(r.diagnostic.status,'completed');
  assert.equal(r.diagnostic.taskErrors,0);
  const text=fs.readFileSync(output,'utf8');
  assert.match(text,/SkyHub/);
  assert.match(text,/TweenInfo\.new/);
  assert.match(text,/function body not captured/);
  assert.match(text,/return true, "exfuscator", 65/);
});
