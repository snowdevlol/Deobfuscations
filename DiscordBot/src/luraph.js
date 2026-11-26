'use strict';
// Formatting is not devirtualization. Never execute uploaded Lua or Luau.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {runProcess} = require('./process-runner');
const fail = code => Object.assign(new Error(code), {code});

// StyLua's --verify checks its output AST. Also retain literal URL spellings
// and all LPH payloads: do not silently discard links or encoded data.
function preserved(source, candidate) {
  const urls = text => (text.match(/https?:\/\/[^\s"'<>\])}]+/gi) || []).sort();
  function payloads(text) {
    const values = [], opener = /\[(={0,8})\[(?:\r\n|\r|\n)?LPH/y;
    let at = 0;
    while ((at = text.indexOf('[', at)) !== -1) {
      opener.lastIndex = at;
      const match = opener.exec(text);
      if (!match) { at++; continue; }
      const start = opener.lastIndex - 3;
      const end = text.indexOf(']' + match[1] + ']', opener.lastIndex);
      if (end < 0) return null;
      const value = text.slice(start, end);
      if (/[\r\n]/.test(value)) return null;
      values.push(value);
      at = end + match[1].length + 2;
    }
    return values.sort();
  }
  const before = payloads(source), after = payloads(candidate);
  return before !== null && after !== null
    && JSON.stringify(urls(source)) === JSON.stringify(urls(candidate))
    && JSON.stringify(before) === JSON.stringify(after);
}

function formatterPath(options) {
  if (options.paths?.styluaExecutable) return options.paths.styluaExecutable;
  const pkg = process.platform === 'linux' && process.arch === 'x64' ? '@johnnymorganz/stylua-bin-linux-x64'
    : process.platform === 'linux' && process.arch === 'arm64' ? '@johnnymorganz/stylua-bin-linux-arm64' : null;
  if (!pkg) return null;
  try { return path.join(path.dirname(require.resolve(`${pkg}/package.json`)), 'stylua'); }
  catch { return null; }
}

async function runLuraph(inputPath, outputPath, options = {}) {
  if (path.resolve(inputPath) === path.resolve(outputPath) || fs.existsSync(outputPath)) throw fail('LURAPH_FAILED');
  const maxInput = Math.min(options.maxInputBytes || 4*1024*1024, 4*1024*1024);
  const maxOutput = Math.min(options.maxOutputBytes || 8*1024*1024, 8*1024*1024);
  const stat = await fs.promises.stat(inputPath);
  if (!stat.size || stat.size > maxInput) throw fail('INPUT_LIMIT');
  const data = await fs.promises.readFile(inputPath);
  if (!data.length || data.length > maxInput) throw fail('INPUT_LIMIT');
  let source;
  try { source = new TextDecoder('utf-8', {fatal:true}).decode(data); }
  catch { throw fail('INVALID_UTF8'); }
  if (data.includes(0)) throw fail('INVALID_SOURCE');
  const work = await fs.promises.mkdtemp(path.join(options.tmpDir || os.tmpdir(), 'luraph-'));
  let created = false;
  try {
    let output = data, mode = 'unchanged';
    const formatter = formatterPath(options);
    // Avoid huge formatting jobs and preserve an exact fallback on every error.
    if (/^\s*--\s*This file was protected using Luraph Obfuscator v14\.7(?:\s|\[)/i.test(source.slice(0, 8192))
        && data.length <= 512*1024 && process.platform === 'linux' && fs.existsSync('/usr/bin/prlimit') && formatter && fs.existsSync(formatter)) {
      const timeoutMs = Math.max(1000, Math.min(options.timeoutMs || 12000, 15000));
      try {
        const result = await (options.runProcess || runProcess)('/usr/bin/prlimit', [
          '--as=536870912', '--fsize=8388608', '--nofile=64', `--cpu=${Math.ceil(timeoutMs/1000)+1}`,
          '--', formatter, '--verify', '--syntax', 'Luau', '--indent-type', 'Spaces', '--indent-width', '2',
          '--line-endings', 'Unix', '--call-parentheses', 'Input', '-'
        ], {cwd:work, timeoutMs, maxOutputBytes:maxOutput, cleanupProcessGroup:true, input:source,
          env:{PATH:'/usr/bin:/bin', HOME:work, TMPDIR:work, LANG:'C.UTF-8'}});
        const text = String(result.stdout || '');
        const candidate = Buffer.from(text, 'utf8');
        if (!text.trim() || candidate.length > maxOutput || !preserved(source, text)) throw new Error('Unsafe formatter output');
        if (!candidate.equals(data)) { output = candidate; mode = 'formatted_wrapper'; }
      } catch { /* The original input is delivered unchanged, never failed output. */ }
    }
    if (output.length > maxOutput) throw fail('OUTPUT_LIMIT');
    const file = await fs.promises.open(outputPath, 'wx', 0o600); created = true;
    try { await file.writeFile(output); } finally { await file.close(); }
    return {outputPath, size:output.length, provider:'local', inspectionOnly:true, reviewWarning:true, luraphMode:mode};
  } catch (error) {
    if (created) await fs.promises.rm(outputPath, {force:true}).catch(()=>{});
    throw error;
  } finally { await fs.promises.rm(work, {recursive:true, force:true}).catch(()=>{}); }
}
module.exports = {runLuraph, preserved};
