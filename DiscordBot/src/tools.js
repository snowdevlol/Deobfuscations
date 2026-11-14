'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { runProcess } = require('./process-runner');

const REPO_ROOT = path.resolve(__dirname, '../..');
const TOOLS_ROOT = path.resolve(process.env.TOOLS_ROOT || REPO_ROOT);

function paths() {
  return {
    repoRoot: REPO_ROOT,
    toolsRoot: TOOLS_ROOT,
    moonsecExecutable: process.env.MOONSEC_EXECUTABLE || path.join(TOOLS_ROOT, 'moonsec', 'MoonsecDeobfuscator'),
    moonsecProject: path.join(TOOLS_ROOT, 'MoonSec', 'MoonsecDeobfuscator.csproj'),
    luaObfuscatorDir: process.env.LUAOBFUSCATOR_DIR || path.join(TOOLS_ROOT, 'LuaObfuscator'),
    rbxLolDir: process.env.RBX_LOL_DIR || path.join(TOOLS_ROOT, 'rbx.lol'),
    wearedevsEngineDir: process.env.WEAREDEVS_ENGINE_DIR || path.join(TOOLS_ROOT, 'Wearedevs', 'engine'),
    renamerScript: path.join(TOOLS_ROOT, 'Renamer', 'Renamer.py'),
  };
}

function buildInvocation(toolKey, inputPath, outputPath, locations = paths()) {
  switch (toolKey) {
    case 'rename':
      return {
        command: process.env.PYTHON_BIN || 'python3',
        args: [locations.renamerScript, '.rename', inputPath, '-o', outputPath],
        cwd: path.dirname(locations.renamerScript),
      };
    case 'moonsec':
      if (fs.existsSync(locations.moonsecExecutable)) {
        return { command: locations.moonsecExecutable, args: ['-dis', '-i', inputPath, '-o', outputPath], cwd: locations.toolsRoot };
      }
      if (!fs.existsSync(locations.moonsecProject)) throw new Error('MoonSec CLI is missing. Build it with .NET 9 or use the Docker image.');
      return {
        command: process.env.DOTNET_BIN || 'dotnet',
        args: ['run', '--project', locations.moonsecProject, '-c', 'Release', '--no-launch-profile', '--', '-dis', '-i', inputPath, '-o', outputPath],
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

async function runTool(toolKey, inputPath, outputPath, options = {}) {
  const invocation = buildInvocation(toolKey, inputPath, outputPath, options.paths || paths());
  const result = await (options.runProcess || runProcess)(invocation.command, invocation.args, {
    cwd: invocation.cwd,
    env: childEnvironment(options.tmpDir || path.dirname(inputPath), invocation),
    timeoutMs: options.timeoutMs || 90000,
    maxOutputBytes: options.maxOutputBytes || 1024 * 1024,
  });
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
