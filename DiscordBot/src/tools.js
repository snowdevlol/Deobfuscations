'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { runProcess } = require('./process-runner');
const { simplifyLua } = require('./lua-simplifier');
const { formatLua, improveLuaReadability } = require('./lua-readable');
const { renameWithBetterDecompiler } = require('./betterdecompiler-client');

const REPO_ROOT = path.resolve(__dirname, '../..');
const TOOLS_ROOT = path.resolve(process.env.TOOLS_ROOT || REPO_ROOT);

function paths() {
  return {
    repoRoot: REPO_ROOT,
    toolsRoot: TOOLS_ROOT,
    moonsecExecutable: process.env.MOONSEC_EXECUTABLE || path.join(TOOLS_ROOT, 'moonsec', 'MoonsecDeobfuscator'),
    moonsecProject: path.join(TOOLS_ROOT, 'MoonSec', 'MoonsecDeobfuscator.csproj'),
    unluacJar: process.env.UNLUAC_JAR || path.join(__dirname, '..', 'vendor', 'unluac-2025-10-20.jar'),
    luaObfuscatorDir: process.env.LUAOBFUSCATOR_DIR || path.join(TOOLS_ROOT, 'LuaObfuscator'),
    rbxLolDir: process.env.RBX_LOL_DIR || path.join(TOOLS_ROOT, 'rbx.lol'),
    wearedevsEngineDir: process.env.WEAREDEVS_ENGINE_DIR || path.join(TOOLS_ROOT, 'Wearedevs', 'engine'),
  };
}

function buildInvocation(toolKey, inputPath, outputPath, locations = paths()) {
  switch (toolKey) {
    case 'moonsec':
      if (fs.existsSync(locations.moonsecExecutable)) {
        return { command: locations.moonsecExecutable, args: ['-dev', '-i', inputPath, '-o', outputPath], cwd: locations.toolsRoot };
      }
      if (!fs.existsSync(locations.moonsecProject)) throw new Error('MoonSec CLI is missing. Build it with .NET 9 or use the Docker image.');
      return {
        command: process.env.DOTNET_BIN || 'dotnet',
        args: ['run', '--project', locations.moonsecProject, '-c', 'Release', '--no-launch-profile', '--', '-dev', '-i', inputPath, '-o', outputPath],
        cwd: locations.repoRoot,
      };
    case 'wearedevs':
      return {
        command: process.execPath,
        args: [path.join(__dirname, 'adapters', 'wearedevs.cjs'), inputPath, outputPath],
        cwd: locations.repoRoot,
        engineDir: locations.wearedevsEngineDir,
      };
    case 'rbxlol':
      return {
        command: process.env.PYTHON_BIN || 'python3',
        args: [path.join(locations.rbxLolDir, 'deobfuscate.py'), inputPath, '-o', outputPath],
        cwd: locations.rbxLolDir,
      };
    case 'luaobfuscator':
      return {
        command: process.execPath,
        args: [path.join(locations.luaObfuscatorDir, 'index.js'), inputPath, '--out', outputPath],
        cwd: locations.luaObfuscatorDir,
      };
    default:
      throw new Error('Unknown deobfuscation engine.');
  }
}

function childEnvironment(tmpDir, invocation) {
  const environment = {
    PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin',
    HOME: tmpDir,
    TMPDIR: tmpDir,
    LANG: 'C.UTF-8',
    PYTHONDONTWRITEBYTECODE: '1',
  };
  if (process.env.DOTNET_ROOT) environment.DOTNET_ROOT = process.env.DOTNET_ROOT;
  if (invocation.engineDir) environment.WEAREDEVS_ENGINE_DIR = invocation.engineDir;
  return environment;
}

function processOptions(tmpDir, invocation, options) {
  return {
    cwd: invocation.cwd,
    env: childEnvironment(tmpDir, invocation),
    timeoutMs: options.timeoutMs || 90000,
    maxOutputBytes: options.maxOutputBytes || 1024 * 1024,
  };
}

async function runMoonsec(inputPath, outputPath, options, locations) {
  const tmpDir = options.tmpDir || path.dirname(inputPath);
  const bytecodePath = path.join(tmpDir, `moonsec-${path.basename(outputPath)}.luac`);
  const run = options.runProcess || runProcess;
  const maxOutputBytes = options.maxOutputBytes || 8 * 1024 * 1024;
  const startedAt = Date.now();

  try {
    const invocation = buildInvocation('moonsec', inputPath, bytecodePath, locations);
    const firstStage = await run(invocation.command, invocation.args, processOptions(tmpDir, invocation, options));
    let bytecodeStat;
    try { bytecodeStat = await fs.promises.stat(bytecodePath); } catch {
      const detail = String(firstStage.stderr || firstStage.stdout || '').trim().slice(0, 800);
      throw new Error(detail || 'محرك MoonSec لم ينشئ ملف bytecode.');
    }
    if (!bytecodeStat.isFile() || bytecodeStat.size === 0) throw new Error('محرك MoonSec لم ينشئ ملف bytecode صالحًا.');
    if (bytecodeStat.size > maxOutputBytes) throw Object.assign(new Error('حجم الناتج تجاوز الحد المسموح.'), { code: 'OUTPUT_LIMIT' });
    if (!fs.existsSync(locations.unluacJar)) throw new Error('ملف decompiler الخاص بـMoonSec غير موجود.');

    const decompiler = {
      command: process.env.JAVA_BIN || 'java',
      args: ['-jar', locations.unluacJar, bytecodePath],
      cwd: tmpDir,
    };
    let secondStage;
    try {
      const remainingMs = Math.max(1, (options.timeoutMs || 90000) - (Date.now() - startedAt));
      secondStage = await run(decompiler.command, decompiler.args, processOptions(tmpDir, decompiler, { ...options, timeoutMs: remainingMs }));
    } catch (error) {
      if (error.code === 'ETIMEDOUT' || error.code === 'OUTPUT_LIMIT') throw error;
      throw Object.assign(new Error('تعذر تحويل bytecode الخاص بـMoonSec إلى مصدر Lua مقروء لهذا الملف.'), { code: 'MOONSEC_DECOMPILE_FAILED', cause: error });
    }
    const decompiledSource = String(secondStage.stdout || '');
    if (!decompiledSource.trim()) {
      const detail = String(secondStage.stderr || '').trim().slice(0, 800);
      throw Object.assign(new Error(detail || 'تعذر تحويل bytecode الخاص بـMoonSec إلى مصدر Lua مقروء.'), { code: 'MOONSEC_DECOMPILE_FAILED' });
    }
    const { source: simplifiedSource } = simplifyLua(decompiledSource);
    const localSource = formatLua(improveLuaReadability(simplifiedSource));
    const remainingMs = Math.max(1, (options.timeoutMs || 90000) - (Date.now() - startedAt));
    const renamed = await renameWithBetterDecompiler(localSource, {
      ...options,
      timeoutMs: remainingMs,
      maxOutputBytes,
    });
    const source = formatLua(renamed.source);
    await fs.promises.writeFile(outputPath, source, { encoding: 'utf8', mode: 0o600 });
    const outputStat = await fs.promises.stat(outputPath);
    if (outputStat.size > maxOutputBytes) throw Object.assign(new Error('حجم الناتج تجاوز الحد المسموح.'), { code: 'OUTPUT_LIMIT' });
    return { ...firstStage, stdout: source, stderr: [firstStage.stderr, secondStage.stderr].filter(Boolean).join('\n'), size: outputStat.size };
  } finally {
    await fs.promises.rm(bytecodePath, { force: true }).catch(() => {});
  }
}

async function runTool(toolKey, inputPath, outputPath, options = {}) {
  const locations = options.paths || paths();
  if (toolKey === 'moonsec') return runMoonsec(inputPath, outputPath, options, locations);

  const invocation = buildInvocation(toolKey, inputPath, outputPath, locations);
  const result = await (options.runProcess || runProcess)(invocation.command, invocation.args, processOptions(options.tmpDir || path.dirname(inputPath), invocation, options));
  let stat;
  try { stat = await fs.promises.stat(outputPath); } catch {
    const detail = String(result.stderr || result.stdout || '').trim().slice(0, 800);
    throw new Error(detail || 'المحرك لم ينشئ ملف ناتج.');
  }
  if (!stat.isFile() || stat.size === 0) throw new Error('المحرك لم ينشئ ملف ناتج صالحًا.');
  if (stat.size > (options.maxOutputBytes || 8 * 1024 * 1024)) throw Object.assign(new Error('حجم الناتج تجاوز الحد المسموح.'), { code: 'OUTPUT_LIMIT' });
  return { ...result, size: stat.size };
}

module.exports = { REPO_ROOT, TOOLS_ROOT, buildInvocation, childEnvironment, paths, runTool };
