'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { deobf } = require('./deobf');

function main(argv) {
  const [, , inputPath, outputPath] = argv;
  if (!inputPath || !outputPath) throw new Error('expected input and output paths');
  const source = fs.readFileSync(path.resolve(inputPath), 'utf8');
  let result;
  try { result = deobf(source, { log: false }); }
  catch (error) {
    // Never present an analysis report as recovered Lua source. Only known
    // unsupported-format errors are eligible; unexpected failures remain errors.
    if (!/^(?:det:|unsupported |invalid jump|invalid reachable instruction pointer|branch into (?:unsupported instruction|superinstruction)|overlapping superinstruction|truncated superinstruction|missing next instruction)/.test(String(error?.message || ''))) throw error;
    let report;
    try { report = require('./inspect').inspect(source); } catch { throw error; }
    const partial=path.resolve(outputPath)+'.partial.txt';
    if (partial===path.resolve(inputPath)) throw error;
    fs.writeFileSync(partial,'LUAOBF STATIC ANALYSIS ONLY — NOT DECOMPILED SOURCE\n'+JSON.stringify(report,null,2)+'\n',{mode:0o600});
    process.stderr.write('LUAOBF_V1:ERROR=ANALYSIS_ONLY\n');
    process.exitCode=2;
    return;
  }
  fs.writeFileSync(path.resolve(outputPath), result.reconstructed, { mode: 0o600 });
  if (result.detection?.family === 'luaobfuscator-structural-assumed-vm') process.stdout.write('LUAOBF_V1:MODE=ASSUMED_SERIALIZER\n');
}

try {
  main(process.argv);
} catch (error) {
  process.stderr.write(`LuaObfuscator deobfuscation failed: ${String(error?.message || 'unsupported input').slice(0, 240)}\n`);
  process.exitCode = 1;
}
