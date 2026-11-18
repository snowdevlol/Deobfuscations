#!/usr/bin/env node
'use strict';

/* Hercules Toolkit By Arena Devs.
 * Static pipeline only: it never executes submitted Lua/Luau.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');

const ROOT = __dirname;
const ADAPTER = path.join(ROOT, 'deobfuscator', 'bot_adapter.py');
const DECOMPILER = path.join(ROOT, 'decompiler', 'hercules-decompiler.js');
const PYTHON = process.env.PYTHON_BIN || 'python3';
const NODE = process.env.NODE_BIN || process.execPath;

function help() {
  console.log(`Hercules Toolkit By Arena Devs
Usage: node toolkit.js <file.lua|folder> [options]
  -o, --out <file|dir>  output file or directory
  -r, --report          print and collect a report
      --deobf-only      run Hercules Deobfuscation only
      --decomp-only     run the bundled JavaScript Decompiler only
      --keep-tamper     keep anti-tamper code
      --prefix <names>   register prefixes, e.g. Arena,Reg,Register
      --no-rename        keep generated register names
      --empty <nil|str>  replacement for ambiguous empty values
      --indent <n|tab>   output indentation
`);
}

function parseArgs(argv) {
  const files = []; const opt = { report: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') { help(); process.exit(0); }
    if (a === '-o' || a === '--out') { opt.out = argv[++i]; continue; }
    if (a === '-r' || a === '--report') { opt.report = true; continue; }
    if (a === '--deobf-only') { opt.deobfOnly = true; continue; }
    if (a === '--decomp-only') { opt.decompOnly = true; continue; }
    if (a === '--keep-tamper') { opt.keepTamper = true; continue; }
    if (a === '--no-rename') { opt.noRename = true; continue; }
    if (a === '--prefix') { opt.prefix = argv[++i]; continue; }
    if (a === '--empty') { opt.empty = argv[++i]; continue; }
    if (a === '--indent') { opt.indent = argv[++i]; continue; }
    if (a.startsWith('-')) throw new Error(`Unknown option: ${a}`);
    files.push(a);
  }
  if (!files.length) throw new Error('Input file or folder is required.');
  if (opt.deobfOnly && opt.decompOnly) throw new Error('--deobf-only and --decomp-only cannot be combined.');
  return { inputs: files, opt };
}

function collect(inputs) {
  const out = [];
  for (const input of inputs) {
    const absolute = path.resolve(input);
    if (!fs.existsSync(absolute)) throw new Error(`Not found: ${input}`);
    const stat = fs.statSync(absolute);
    if (stat.isDirectory()) {
      for (const name of fs.readdirSync(absolute).sort()) {
        if (/\.(lua|luau|txt)$/i.test(name) && !/(?:\.restored|\.deobfuscated)\./i.test(name)) out.push(path.join(absolute, name));
      }
    } else out.push(absolute);
  }
  if (!out.length) throw new Error('No .lua, .luau, or .txt inputs found.');
  return out;
}

function outputPath(input, all, requested) {
  if (requested && all.length === 1 && (!fs.existsSync(requested) || !fs.statSync(requested).isDirectory())) return path.resolve(requested);
  const dir = path.resolve(requested || path.dirname(input));
  fs.mkdirSync(dir, { recursive: true });
  const base = path.basename(input).replace(/\.(lua|luau|txt)$/i, '');
  return path.join(dir, `${base}.restored.lua`);
}

function decompilerArgs(input, output, opt) {
  const args = [DECOMPILER, input, '-o', output];
  if (opt.report) args.push('-r');
  if (opt.keepTamper) args.push('--keep-tamper');
  if (opt.noRename) args.push('--no-rename');
  if (opt.prefix) args.push('--prefix', opt.prefix);
  if (opt.empty) args.push('--empty', opt.empty);
  if (opt.indent) args.push('--indent', opt.indent);
  return args;
}

function run(command, args, env) {
  return cp.spawnSync(command, args, {
    cwd: ROOT, env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 2 * 1024 * 1024,
  });
}

function one(input, output, opt) {
  const report = [`INPUT=${input}`, `OUTPUT=${output}`];
  fs.mkdirSync(path.dirname(output), { recursive: true });
  if (opt.decompOnly) {
    const result = run(NODE, decompilerArgs(input, output, opt));
    report.push('STAGE=decompiler', (result.stdout || '').trim(), (result.stderr || '').trim());
    return { code: result.status ?? 1, report };
  }
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'hercules-toolkit-'));
  const recovered = path.join(work, 'deobfuscated.lua');
  try {
    const env = { HERCULES_SKIP_DECOMPILER: '1' };
    const result = run(PYTHON, [ADAPTER, input, recovered], env);
    report.push('STAGE=deobfuscation', (result.stdout || '').trim(), (result.stderr || '').trim());
    if (result.status !== 0 || !fs.existsSync(recovered)) return { code: result.status || 2, report };
    if (opt.deobfOnly) {
      fs.copyFileSync(recovered, output);
      return { code: 0, report };
    }
    const decomp = run(NODE, decompilerArgs(recovered, output, opt));
    report.push('STAGE=decompiler', (decomp.stdout || '').trim(), (decomp.stderr || '').trim());
    return { code: decomp.status ?? 1, report };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

function main() {
  try {
    const { inputs, opt } = parseArgs(process.argv.slice(2));
    const files = collect(inputs); let status = 0; const reports = [];
    for (const input of files) {
      const output = outputPath(input, files, opt.out);
      const result = one(input, output, opt);
      status = Math.max(status, result.code);
      reports.push(...result.report);
      console.error(`[${input}] -> ${output} ${result.code === 0 ? 'OK' : 'FAILED'}`);
    }
    if (opt.report) {
      const text = reports.filter(Boolean).join('\n');
      console.log(text);
      if (opt.out && files.length === 1 && (!fs.existsSync(opt.out) || !fs.statSync(opt.out).isDirectory())) {
        fs.writeFileSync(`${opt.out}.report.txt`, `${text}\n`, { mode: 0o600 });
      }
    }
    return status;
  } catch (error) {
    console.error(`HERCULES_TOOLKIT:ERROR=${error.message}`);
    return 2;
  }
}

process.exitCode = main();
