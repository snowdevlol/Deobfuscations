import {test} from 'node:test';
import assert from 'node:assert/strict';
import {writeLua51Chunk} from '../src/bytecode/lua51Writer.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const chunk = () => ({upvalueCount:0, parameterCount:0, stackSize:2, isVararg:false,
  constants:[], protos:[], instructions:[{mode:'ABC',opcode:30,a:0,b:1,c:0}]});

test('writer preserves byte-string constants, including NUL and non-UTF-8', () => {
  const p=chunk(); p.constants=[Buffer.from([0,255,128,65]), '\xff\0A'];
  const bytes=writeLua51Chunk(p);
  assert.notEqual(bytes.indexOf(Buffer.from([0,255,128,65,0])), -1);
  assert.notEqual(bytes.indexOf(Buffer.from([255,0,65,0])), -1);
});
test('writer refuses malformed instructions instead of silently wrapping them', () => {
  for (const instruction of [
    {mode:'ABC',opcode:0,a:256,b:0,c:0}, {mode:'ABC',opcode:0,a:0,b:512,c:0},
    {mode:'ABC',opcode:0,a:0,b:0,c:-1}, {mode:'ABC',opcode:63,a:0,b:0,c:0},
    {mode:'ABC',opcode:1,a:0,b:0,c:0}, {mode:'AsBx',opcode:22,a:0,sbx:131072},
    {mode:'AsBx',opcode:22,a:0,sbx:1}, {mode:'ABC',opcode:34,a:0,b:1,c:0},
  ]) {const p=chunk();p.instructions=[instruction]; assert.throws(()=>writeLua51Chunk(p));}
});
test('writer refuses invalid header and unsupported constants', () => {
  for (const mutate of [p=>p.stackSize=251,p=>p.parameterCount=3,p=>p.isVararg=1,
    p=>p.constants=[{}],p=>p.constants=[undefined],p=>p.constants=['\u0100']]) {
    const p=chunk();mutate(p);assert.throws(()=>writeLua51Chunk(p));
  }
});

// This decompiles a synthetic chunk as data; it does not execute the chunk.
test('real unluac reads a synthetic chunk emitted by the writer', {skip:!process.env.JAVA_BIN}, () => {
  const p=chunk();p.constants=['writer smoke'];p.instructions=[
    {mode:'ABx',opcode:1,a:0,bx:0}, {mode:'ABC',opcode:30,a:0,b:2,c:0},
    {mode:'ABC',opcode:30,a:0,b:1,c:0}];
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'psu-writer-'));
  try {
    const file=path.join(dir,'test.luac');fs.writeFileSync(file,writeLua51Chunk(p));
    const jar=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../DiscordBot/vendor/unluac-2025-10-20.jar');
    const result=spawnSync(process.env.JAVA_BIN,['-jar',jar,file],{encoding:'utf8',timeout:15000});
    assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/L0_1 = "writer smoke"/);assert.match(result.stdout,/return L0_1/);
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
