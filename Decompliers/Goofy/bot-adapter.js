'use strict';
// Offline source-to-source reading aid. Never evaluates the input or output.
const fs = require('node:fs');
const path = require('node:path');
const luaparse = require(require.resolve('luaparse', {paths: [__dirname, path.resolve(__dirname, '../../DiscordBot'), '/app']}));
const MAX_INPUT = 512 * 1024;
const HEADER = '-- UNVERIFIED GOOFY READING CANDIDATE; NOT THE ORIGINAL PROGRAM.\n';
const parse = source => luaparse.parse(source, {luaVersion:'5.3', ranges:true, comments:true, encodingMode:'pseudo-latin1'});

// Patterns do not prove that guards, helper bindings, errors or effects are inert.
// Until validated, return the input unchanged after bounded parsing.
function transform(source) {
  if (Buffer.byteLength(source)>MAX_INPUT || source.includes('\0')) throw new Error('input limit');
  parse(source);
  return {mode:'formatted',source};
}
if (require.main===module) {
  try {
    if(process.argv.length!==4 || path.resolve(process.argv[2])===path.resolve(process.argv[3])) throw new Error('usage');
    const stat=fs.lstatSync(process.argv[2]);
    if(!stat.isFile() || stat.size===0 || stat.size>MAX_INPUT) throw new Error('input limit');
    const source=new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(process.argv[2]));
    const result=transform(source);
    fs.writeFileSync(process.argv[3],result.source,{encoding:'utf8',mode:0o600});
    process.stdout.write(`DECOMPLIER_V1:MODE=${result.mode}\n`);
  } catch { try { if(process.argv[3] && path.resolve(process.argv[2])!==path.resolve(process.argv[3])) fs.rmSync(process.argv[3],{force:true}); } catch {} process.exitCode=1; }
}
module.exports={transform,HEADER,MAX_INPUT};
