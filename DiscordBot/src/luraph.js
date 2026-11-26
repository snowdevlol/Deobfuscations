'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {runProcess} = require('./process-runner');

async function runLuraph(inputPath, outputPath, options = {}) {
  if (path.resolve(inputPath) === path.resolve(outputPath) || fs.existsSync(outputPath)) throw Object.assign(new Error('Output conflict'), {code:'LURAPH_FAILED'});
  const maxInput = Math.min(options.maxInputBytes || 4*1024*1024, 4*1024*1024);
  const maxOutput = Math.min(options.maxOutputBytes || 8*1024*1024, 8*1024*1024);
  const stat = await fs.promises.stat(inputPath);
  if (!stat.size || stat.size > maxInput) throw Object.assign(new Error('Input limit'), {code:'INPUT_LIMIT'});
  const data = await fs.promises.readFile(inputPath);
  if (!data.length || data.length > maxInput) throw Object.assign(new Error('Input limit'), {code:'INPUT_LIMIT'});
  const root = path.resolve(process.env.TOOLS_ROOT || path.join(__dirname, '../..'));
  const worker = options.paths?.luraphWorker || path.join(root, 'Luraph', 'unpack_147.py');
  const work = await fs.promises.mkdtemp(path.join(options.tmpDir || os.tmpdir(), 'luraph-'));
  let created = false;
  try {
    const src = path.join(work, 'input'), candidate = path.join(work, 'output');
    await fs.promises.writeFile(src, data, {mode:0o600});
    let output = data, mode = 'unchanged';
    if (process.platform === 'linux' && fs.existsSync('/usr/bin/prlimit') && fs.existsSync(worker)) {
      try {
        const timeoutMs = Math.max(1000, Math.min(options.timeoutMs || 20000, 30000));
        const result = await (options.runProcess || runProcess)('/usr/bin/prlimit', [
          '--as=268435456', '--fsize=8388608', '--nofile=64', `--cpu=${Math.ceil(timeoutMs/1000)+1}`,
          '--', '/usr/bin/python3', '-I', worker, src, candidate, '--bundle'
        ], {cwd:work, timeoutMs, maxOutputBytes:4096, cleanupProcessGroup:true,
          env:{PATH:'/usr/bin:/bin', HOME:work, TMPDIR:work, LANG:'C.UTF-8'}});
        const detected = /^LURAPH_MODE=(partial_vm|partial_embedded_vm|partial_encoded_blob)$/m.exec(result.stdout || '');
        if (!detected) throw new Error('Invalid worker result');
        const s = await fs.promises.lstat(candidate);
        if (!s.isFile() || !s.size || s.size > maxOutput) throw new Error('Invalid worker output');
        output = await fs.promises.readFile(candidate);
        if (output.length > maxOutput || !output.subarray(0,4).equals(Buffer.from([0x50,0x4b,0x03,0x04]))) throw new Error('Invalid bundle');
        mode = detected[1];
      } catch { /* Return the unchanged input, never a failed worker's partial file. */ }
    }
    if (output.length > maxOutput) throw Object.assign(new Error('Output limit'), {code:'OUTPUT_LIMIT'});
    const file = await fs.promises.open(outputPath, 'wx', 0o600); created = true;
    try { await file.writeFile(output); } finally { await file.close(); }
    return {outputPath, size:output.length, provider:'local', inspectionOnly:true, reviewWarning:true, luraphMode:mode};
  } catch (error) {
    if (created) await fs.promises.rm(outputPath, {force:true}).catch(()=>{});
    throw error;
  } finally { await fs.promises.rm(work, {recursive:true, force:true}).catch(()=>{}); }
}
module.exports = {runLuraph};
