'use strict';
// Optional offline test helper: executes only the byte-for-byte pinned upstream
// generator in Lua WASM, with fixed benign inputs. It never executes the
// generated wrappers or protected programs. No uploaded inputs are accepted.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {LuaFactory}=require('wasmoon');
async function main(){
  if(process.argv.length!==4)throw new Error('usage: node generate-phs1xo-matrix.cjs <pinned-generator.lua> <output-directory>');
  const bytes=fs.readFileSync(process.argv[2]);
  const sha=crypto.createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  if(sha!=='00232e170bd21748922d7e88e8b30d277d529009')throw new Error('Unexpected upstream generator blob');
  const source=bytes.toString('utf8'),dir=process.argv[3];
  await fs.promises.mkdir(dir,{recursive:true});
  const lua=await new LuaFactory().createEngine();let output;
  try {
    lua.global.set('print',x=>{output=x;});
    await lua.doString('io=nil;os=nil;require=nil;package=nil;dofile=nil;loadfile=nil');
    const inputs=['print("hi")','local a = 42\nreturn a','-- عربي\nprint("مرحبا")',
      'local t = {1, 2, 3}\nreturn t','', 'print("never executed")\nreturn function(x) return x end'];
    for(let i=0;i<30;i++) {
      const input=inputs[i%inputs.length];output=null;
      await lua.doString(`math.randomseed(${i+1})\n`+source.replace('--SCRIPT\n',`--SCRIPT\n${input}\n`));
      if(typeof output!=='string')throw new Error('Generator did not produce a wrapper');
      await fs.promises.writeFile(path.join(dir,`matrix-${i}.lua`),output+'\n',{flag:'wx'});
      await fs.promises.writeFile(path.join(dir,`matrix-${i}.expected`),`--// Decompiled Code. \n--SCRIPT\n${input}\n`,{flag:'wx'});
    }
  } finally {lua.global.close();}
  console.log('Generated 30 trusted synthetic cases. The generated wrappers were not executed.');
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
