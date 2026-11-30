'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs/promises');const os=require('node:os');const path=require('node:path');
const {BANNER,ENGINES,brandSource,prepareSourceAttachment}=require('../src/output-branding');

test('Goofy candidate keeps its behavior warnings after Arena branding',()=>{
  const source='-- UNVERIFIED GOOFY READING CANDIDATE; NOT THE ORIGINAL PROGRAM.\n-- Heuristic payload view: a matched guard bundle, including calls and early returns, was removed.\n-- This can change errors, side effects and execution paths; the original output is the authoritative reference.\n-- Arena Goofy v11 reconstructed source; behavior not verified.\n\nprint("Hello World")\n';
  const result=brandSource(source,'goofy');
  assert.ok(result.startsWith(BANNER+'\n\n'));
  assert.match(result,/NOT THE ORIGINAL PROGRAM/);
  assert.match(result,/change errors, side effects and execution paths/);
});

test('every source deobfuscator uses the same banner and no duplicate known banner',()=>{
  assert.equal(BANNER, '-- This File Deobfuscation With Arena Devs.');
  assert.ok(ENGINES.has('ironbrew2'));
  for(const engine of ENGINES) {
    const output=brandSource('-- Arena Deobfuscation\n\nreturn 42\n',engine);
    assert.equal(output,`${BANNER}\n\nreturn 42\n`,engine);
    assert.equal(brandSource(output,engine),output,engine);
    assert.equal(brandSource('-- This File Deobfuscation By Arena Devs,\n\nreturn 42\n',engine),output,engine);
  }
});

test('preserves source comments, non-Arena credits, strings, BOM and Luau directives',()=>{
  const source='\ufeff--!strict\n-- Credit To Example\n-- An important payload note\nlocal s = [=[-- Arena Deobfuscation\nexample]=]\nreturn s\n';
  const output=brandSource(source,'moonsec');
  assert.equal(output,'\ufeff--!strict\n'+BANNER+'\n\n-- Credit To Example\n-- An important payload note\nlocal s = [=[-- Arena Deobfuscation\nexample]=]\nreturn s\n');
  assert.ok(brandSource('#!/usr/bin/lua\nprint(1)\n','goofy').startsWith('#!/usr/bin/lua\n'+BANNER));
});

test('only source attachments are copied and branded; traces, downloads and reports stay byte-identical',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'arena-delivery-test-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const file=path.join(dir,'original.lua');await fs.writeFile(file,'print(1)\n');
  const source=await prepareSourceAttachment({path:file,name:'result.lua'},'goofy',dir,0,4096);
  assert.notEqual(source.path,file);assert.equal(await fs.readFile(file,'utf8'),'print(1)\n');
  assert.equal(await fs.readFile(source.path,'utf8'),`${BANNER}\n\nprint(1)\n`);
  for(const [engine,name] of [['dump','trace.luau'],['dump','trace.json'],['get','response.txt'],['hercules','partial.txt'],['format','source.lua']]) {
    const item={path:file,name}; assert.deepEqual(await prepareSourceAttachment(item,engine,dir,1,4096),item);
  }
  await assert.rejects(prepareSourceAttachment({path:file,name:'result.lua'},'goofy',dir,2,12),{code:'OUTPUT_LIMIT'});
  const bytes=Buffer.from([0x70,0x72,0x69,0x6e,0x74,0x28,0x22,0xff,0x22,0x29,0x0a]);
  await fs.writeFile(file,bytes);
  const raw=await prepareSourceAttachment({path:file,name:'raw.lua'},'wearedevs',dir,3,4096);
  assert.deepEqual(await fs.readFile(raw.path),Buffer.concat([Buffer.from(BANNER+'\n\n'),bytes]));
  const bom=Buffer.from([0xef,0xbb,0xbf]);await fs.writeFile(file,Buffer.concat([bom,bytes]));
  const bomRaw=await prepareSourceAttachment({path:file,name:'raw.lua'},'wearedevs',dir,4,4096);
  assert.deepEqual(await fs.readFile(bomRaw.path),Buffer.concat([bom,Buffer.from(BANNER+'\n\n'),bytes]));
});

test('a delivered file carries the strings its own table holds',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'arena-delivery-fold-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const file=path.join(dir,'original.lua');
  const source=['return (function(map, ...)','\tlocal function get(value)','\t\treturn map[value + -100]','\tend','\tprint(get(150))','end)({','\t[50] = "hello"','}, ...)'].join('\n')+'\n';
  await fs.writeFile(file,source);
  const delivered=await prepareSourceAttachment({path:file,name:'result.lua'},'luraph',dir,0,4096);
  const text=await fs.readFile(delivered.path,'utf8');
  assert.equal(text,`${BANNER}\n\nreturn (function()\n\tprint("hello")\nend)()\n`);
  // The file it was read from is untouched: the fold is offered to the delivery.
  assert.equal(await fs.readFile(file,'utf8'),source);
});
