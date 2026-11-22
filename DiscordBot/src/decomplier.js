'use strict';

// Plugin executables are administrator-installed trusted code, not a sandbox.
// Classification uses explicit, forgeable report prefixes; unknown text is not
// assumed to be constants or executable source.
const fs = require('node:fs/promises');
const path = require('node:path');
const { runProcess } = require('./process-runner');
const { validateSource } = require('./lua-formatter');

const ROOT = path.resolve(process.env.DECOMPLIERS_DIR || path.join(process.env.TOOLS_ROOT || path.resolve(__dirname, '../..'), 'Decompliers'));
const BUILTIN = [
  ['Hercules', 'HERCULES CONSTANTS ONLY — NOT A DECOMPILED PROGRAM'],
  ['Hercules', 'STATIC ANALYSIS ONLY — NOT A DECOMPILED PROGRAM'],
  ['Hercules', '-- STATIC PARTIAL ANALYSIS ONLY — not a reconstructed executable program'],
  ['Hercules', '-- PARTIAL, UNVERIFIED CODE CANDIDATE; NOT THE ORIGINAL PROGRAM.'],
  ['Luast', '-- Static Luast data dump; this is NOT reconstructed source.'],
  ['Luast', '-- LUAST v1.1.3 Level 2: STATIC DATA ONLY; NOT ORIGINAL SOURCE.'],
];
const fail = code => Object.assign(new Error(code), { code });

async function loadPlugins(root = ROOT) {
  let entries;
  try { entries = await fs.readdir(root, { withFileTypes: true }); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  if (entries.length > 128) throw fail('DECOMPLIER_CONFIG');
  const plugins = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !/^[A-Za-z0-9_-]{1,48}$/.test(entry.name)) continue;
    const dir = path.join(root, entry.name);
    try {
      const manifestPath = path.join(dir, 'decomplier.json');
      const info = await fs.lstat(manifestPath);
      if (!info.isFile() || info.size > 16384) continue;
      const m = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
      if (m.version !== 1 || !['node', 'python3', 'executable'].includes(m.runtime)
          || typeof m.entry !== 'string' || !m.entry || path.isAbsolute(m.entry)
          || !Array.isArray(m.markers) || m.markers.length > 32
          || m.markers.some(x => typeof x !== 'string' || x.length < 12 || x.length > 256 || /[\r\n\0]/.test(x))) continue;
      const executable = await fs.realpath(path.resolve(dir, m.entry));
      const actualDir = await fs.realpath(dir);
      if (!executable.startsWith(actualDir + path.sep) || !(await fs.stat(executable)).isFile()) continue;
      plugins.push({ family: entry.name, runtime: m.runtime, executable, dir: actualDir, markers: m.markers });
    } catch { /* Missing, malformed or unusable plugin: never guess how to run it. */ }
  }
  return plugins;
}

function matchingFamilies(source, plugins) {
  const text = source.replace(/^[\uFEFF\r\n\t ]+/, '');
  const found = new Map();
  for (const [family, prefix] of BUILTIN) if (text.startsWith(prefix)) found.set(family.toLowerCase(), family);
  if (/^local\s+function\s+(?:__herc_)?candidate_entry\s*\(\s*__herc_/.test(text)
      && /\b__herc_pc\b/.test(text) && /\bwhile\s+true\s+do\b/.test(text)) found.set('hercules', 'Hercules');
  for (const plugin of plugins) if (plugin.markers.some(marker => text.startsWith(marker))) found.set(plugin.family.toLowerCase(), plugin.family);
  return [...found.values()];
}

// Formatting must preserve the exact non-whitespace Lua/Luau tokens, including
// literals and comments. Reject malformed inputs and anything the parser cannot
// classify rather than allowing the line-based formatter to change semantics.
function sameLuauTokens(before, after) {
  try {
    const Parser = require('tree-sitter');
    const parser = new Parser(); parser.setLanguage(require('tree-sitter-luau'));
    const a = parser.parse(before).rootNode, b = parser.parse(after).rootNode;
    if (a.hasError || b.hasError) return false;
    function* tokens(root) {
      const stack = [root];
      while (stack.length) {
        const node = stack.pop();
        if (!node.childCount) yield [node.type, node.text];
        else for (let i = node.childCount - 1; i >= 0; i--) stack.push(node.child(i));
      }
    }
    const left = tokens(a), right = tokens(b);
    for (;;) {
      const x = left.next(), y = right.next();
      if (x.done || y.done) return x.done === y.done;
      if (x.value[0] !== y.value[0] || x.value[1] !== y.value[1]) return false;
    }
  } catch { return false; }
}

async function decompile(inputPath, outputPath, options = {}) {
  const maxOutputBytes = options.maxOutputBytes || 8 * 1024 * 1024;
  let source;
  try { source = new TextDecoder('utf-8', { fatal: true }).decode(await fs.readFile(inputPath)); }
  catch { throw fail('INVALID_UTF8'); }
  const plugins = await loadPlugins(options.root || ROOT);
  const families = matchingFamilies(source, plugins);
  if (!families.length) throw fail('DECOMPLIER_UNKNOWN');
  if (families.length !== 1) throw fail('DECOMPLIER_AMBIGUOUS');
  const matches = plugins.filter(p => p.family.toLowerCase() === families[0].toLowerCase());
  if (!matches.length) throw Object.assign(fail('DECOMPLIER_MISSING'), { family: families[0] });
  if (matches.length !== 1) throw fail('DECOMPLIER_AMBIGUOUS');
  const plugin = matches[0];
  // Remove stale files and run fixed arguments without a shell. The plugin is
  // responsible for interpreting data safely and returning source or failure.
  await fs.rm(outputPath, { force: true });
  const command = plugin.runtime === 'node' ? process.execPath : plugin.runtime === 'python3' ? 'python3' : plugin.executable;
  const args = plugin.runtime === 'executable' ? [inputPath, outputPath]
    : plugin.runtime === 'node' && ['goofy', 'psu'].includes(plugin.family.toLowerCase())
      ? ['--max-old-space-size=256', plugin.executable, inputPath, outputPath]
      : [plugin.executable, inputPath, outputPath];
  const tmpDir = options.tmpDir || path.dirname(outputPath);
  let result;
  try {
    result = await (options.runProcess || runProcess)(command, args, {
      cwd: plugin.dir,
      env: { PATH: process.env.PATH || '/usr/bin:/bin', HOME: tmpDir, TMPDIR: tmpDir, LANG: 'C.UTF-8', PYTHONDONTWRITEBYTECODE: '1' },
      timeoutMs: options.timeoutMs || 90000, maxOutputBytes: 65536,
    });
  } catch (error) {
    if (['ETIMEDOUT', 'OUTPUT_LIMIT'].includes(error.code)) throw error;
    throw fail('DECOMPLIER_FAILED');
  }
  const mode = /^DECOMPLIER_V1:MODE=(source|candidate|formatted|decompiled)$/.exec(String(result.stdout || '').trim())?.[1];
  if (!mode) throw fail('DECOMPLIER_FAILED');
  let stat, bytes, text;
  try {
    stat = await fs.lstat(outputPath);
    if (!stat.isFile() || !stat.size) throw fail('DECOMPLIER_FAILED');
    if (stat.size > maxOutputBytes) throw fail('OUTPUT_LIMIT');
    bytes = await fs.readFile(outputPath);
    if (bytes.length > maxOutputBytes || bytes.includes(0)) throw fail('DECOMPLIER_FAILED');
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch (error) { if (error.code === 'OUTPUT_LIMIT') throw error; throw fail('DECOMPLIER_FAILED'); }
  if (mode === 'source' && matchingFamilies(text, plugins).length) throw fail('DECOMPLIER_FAILED');
  if (mode === 'formatted') {
    // Parse in a bounded child; input text is never evaluated.
    try {
      await runProcess(process.execPath, ['--max-old-space-size=256', __filename, '--compare', inputPath, outputPath], {
        cwd: tmpDir, env: { PATH: process.env.PATH || '/usr/bin:/bin', HOME: tmpDir, TMPDIR: tmpDir },
        timeoutMs: Math.min(options.timeoutMs || 90000, 15000), maxOutputBytes: 1024,
      });
    } catch (error) {
      if (error.code === 'ETIMEDOUT') throw error;
      throw fail('DECOMPLIER_INVALID_OUTPUT');
    }
  }
  let validation;
  try {
    try { validation = await validateSource(text, { ...options, maxInputBytes: maxOutputBytes }, 'lua51'); }
    catch { validation = await validateSource(text, { ...options, maxInputBytes: maxOutputBytes }, 'luau'); }
  } catch { throw fail('DECOMPLIER_INVALID_OUTPUT'); }
  return { family: plugin.family, mode, size: stat.size, syntax: validation.syntax };
}

if (require.main === module && process.argv[2] === '--compare') {
  const sync = require('node:fs');
  try {
    if (!sameLuauTokens(sync.readFileSync(process.argv[3], 'utf8'), sync.readFileSync(process.argv[4], 'utf8'))) process.exitCode = 1;
  } catch { process.exitCode = 1; }
}
module.exports = { ROOT, BUILTIN, loadPlugins, matchingFamilies, decompile };
