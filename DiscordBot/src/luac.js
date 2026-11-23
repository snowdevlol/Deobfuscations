'use strict';

// Static bytecode parsing only: neither the submitted chunk nor output is run.
const fs = require('node:fs/promises');
const path = require('node:path');
const { runProcess } = require('./process-runner');
const MAGIC = Buffer.from([0x1b, 0x4c, 0x75, 0x61]);
function isLuaBytecode(bytes) {
  return bytes.length >= 4 && bytes.subarray(0, 4).equals(MAGIC);
}
async function decompileBytecode(inputPath, outputPath, options = {}) {
  const maxBytes = options.maxOutputBytes || 8 * 1024 * 1024;
  const started = Date.now();
  const budget = Math.min(options.timeoutMs || 90000, 30000);
  const left = () => {
    const remaining = budget - (Date.now() - started);
    if (remaining <= 0) throw new Error('decompilation timeout');
    return remaining;
  };
  try {
    if (path.resolve(inputPath) === path.resolve(outputPath)) throw new Error('input and output must differ');
    const stat = await fs.stat(inputPath);
    if (!stat.isFile() || stat.size < 5 || stat.size > (options.maxInputBytes || maxBytes)) throw new Error('invalid bytecode size');
    const chunk = await fs.readFile(inputPath);
    if (!isLuaBytecode(chunk) || ![0x50, 0x51, 0x52, 0x53, 0x54].includes(chunk[4])) throw new Error('unsupported bytecode');
    const tmpDir = path.resolve(options.tmpDir || path.dirname(outputPath));
    const env = { PATH: process.env.PATH || '/usr/bin:/bin', HOME: tmpDir, TMPDIR: tmpDir, LANG: 'C.UTF-8' };
    const jar = options.jar || require('./tools').paths().unluacJar;
    const execute = options.runProcess || runProcess;
    const { stdout } = await execute(process.env.JAVA_BIN || 'java', ['-Xmx128m', '-XX:ActiveProcessorCount=2', '-jar', path.resolve(jar), path.resolve(inputPath)],
      { cwd: tmpDir, env, timeoutMs: left(), maxOutputBytes: maxBytes });
    if (!stdout.trim() || stdout.includes('\0') || Buffer.byteLength(stdout) > maxBytes) throw new Error('invalid source');
    // Parse in a bounded child, so hostile/large decompiler output cannot block
    // the bot. luaparse covers 5.1-5.3; 5.0 uses a conservative 5.1 parser.
    let syntax = `lua${chunk[4].toString(16)}`;
    if (chunk[4] === 0x54) {
      const temporary = path.join(tmpDir, `luac-validation-${require('node:crypto').randomBytes(8).toString('hex')}.lua`);
      try {
        await fs.writeFile(temporary, stdout, { mode: 0o600, flag: 'wx' });
        await execute(process.env.LUA54C_EXECUTABLE || 'luac5.4', ['-p', temporary], { cwd: tmpDir, env, timeoutMs: left(), maxOutputBytes: 65536 });
      } finally { await fs.rm(temporary, { force: true }); }
    } else {
      const version = chunk[4] === 0x53 ? '5.3' : chunk[4] === 0x52 ? '5.2' : '5.1';
      const parser = require.resolve('luaparse');
      const script = "const fs=require('fs');const p=require(process.argv[1]);const src=fs.readFileSync(0,'utf8');try{p.parse(src,{luaVersion:process.argv[2]});process.stdout.write(process.argv[2]);}catch(e){if(process.argv[2]!=='5.1')throw e;p.parse(src,{luaVersion:'5.2'});process.stdout.write('5.2');}";
      const checked = await execute(process.execPath, ['--max-old-space-size=128', '-e', script, parser, version],
        { cwd: tmpDir, env, timeoutMs: left(), maxOutputBytes: 65536, input: stdout });
      syntax = `lua${checked.stdout.replace('.', '')}`;
    }
    // The reading aid is optional: never lose a syntax-validated unluac result.
    let source = stdout, cleanupChanges = 0;
    const remaining = budget - (Date.now() - started);
    const cleaned = await require('./decoded-source').cleanDecodedSourceAsync(stdout, syntax, remaining);
    if (cleaned && Number.isSafeInteger(cleaned.changes) && cleaned.changes > 0 && typeof cleaned.source === 'string' && cleaned.source.trim() &&
        ['lua51','lua52'].includes(cleaned.syntax) && Buffer.byteLength(cleaned.source) <= maxBytes) {
      source = cleaned.source; syntax = cleaned.syntax; cleanupChanges = cleaned.changes;
    }
    await fs.writeFile(outputPath, source, { mode: 0o600 });
    return { size: Buffer.byteLength(source), syntax, provider: 'unluac', cleanupChanges };
  } catch (cause) {
    throw Object.assign(new Error('Unable to decompile supported Lua bytecode.'), {code:'LUAC_FAILED', cause});
  }
}
module.exports = { isLuaBytecode, decompileBytecode };
