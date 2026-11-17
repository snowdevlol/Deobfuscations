'use strict';

// Heuristics derived from static inspection of a small sample of
// terrorlua/obfuscator-samples at 6fe426e556401fe204e704f3d424f0cdc90232dc.
// Banners are forgeable and common VM shapes are shared by unrelated tools.
// This module never evaluates the submitted code.
const path = require('node:path');
const { runProcess } = require('./process-runner');
const root = path.resolve(process.env.TOOLS_ROOT || path.join(__dirname, '../..'));

function analyze(source) {
  const findings = new Map();
  function add(family, evidence, strength = 'low') {
    const existing = findings.get(family) || { family, evidence: [], confidence: 'low' };
    if (!existing.evidence.includes(evidence)) existing.evidence.push(evidence);
    if (strength === 'medium') existing.confidence = 'medium';
    findings.set(family, existing);
  }

  // Limit banner matching to leading comments (not arbitrary embedded strings).
  let rest = source.trimStart();
  let comments = '';
  while (rest.startsWith('--') && comments.length < 8192) {
    const long = /^--\[(=*)\[/.exec(rest);
    if (long) {
      const end = rest.indexOf(`]${long[1]}]`, long[0].length);
      if (end < 0 || end > 8192) break;
      comments += `${rest.slice(0, end + long[1].length + 2)}\n`;
      rest = rest.slice(end + long[1].length + 2).trimStart();
    } else {
      const end = rest.indexOf('\n');
      comments += `${rest.slice(0, end < 0 ? rest.length : end)}\n`;
      rest = end < 0 ? '' : rest.slice(end + 1).trimStart();
    }
  }
  if (/LuaObfuscator\.com|Much Love,\s*Ferib/i.test(comments)) add('LuaObfuscator', 'banner');
  if (/\bLuraph Obfuscator\b/i.test(comments)) add('Luraph', 'banner');
  if (/\bIron\s*Brew\b/i.test(comments)) add('IronBrew', 'banner');
  if (/clydeprotectionde\.cloud/i.test(comments)) add('Clyde', 'banner');
  if (/wearedevs\.net\/obfuscator/i.test(comments)) add('Prometheus / WeAreDevs', 'banner');
  if (/\bPrometheus\b/i.test(comments) && !findings.has('Prometheus / WeAreDevs')) add('Prometheus', 'banner');
  if (/^_,\s*Protected_by_MoonSecV2\s*,\s*Discord\s*=/.test(rest)) add('MoonSec V2', 'moonsecV2', 'medium');
  if (/^\(\s*\[\[This file was protected with MoonSec V3\]\]\s*\)\s*:\s*gsub\s*\(/i.test(rest)) add('MoonSec V3', 'moonsecV3', 'medium');

  // A stripped banner is common. Reuse Clyde's static wrapper/VM probes,
  // inside this bounded worker; never load or execute the Lua input.
  try {
    const { detectClydeStructure } = require(path.join(root, 'Clyde', 'clyde_static_deob.js'));
    if (detectClydeStructure(source)) add('Clyde', 'clydeShape', 'medium');
  } catch { /* unavailable or inconclusive */ }

  // Existing family detectors perform static parsing and shape checks. Errors
  // mean inconclusive, never that some other engine is implied.
  try {
    const { identify, parse } = require(path.join(process.env.WEAREDEVS_DIR || path.join(root, 'WeAreDevs-Deobfuscator'), 'src'));
    const chunk = parse(source, { name: 'input.lua' });
    const report = identify(source, chunk);
    if (report.prometheus && report.weight >= Math.max(4, report.required)) {
      const family = findings.has('Prometheus / WeAreDevs') ? 'Prometheus / WeAreDevs' : 'Prometheus';
      add(family, 'prometheusShape', 'medium');
      if (family !== 'Prometheus') findings.delete('Prometheus');
    }
  } catch { /* unsupported syntax or parser; don't guess */ }
  try {
    if (source.includes('bit32') || source.includes('LOL!') || source.includes('LuaObfuscator.com')) {
      const { det } = require(path.join(root, 'LuaObfuscator-Deobfuscator', 'Utils', 'io.js'));
      const report = det(source);
      if (report.matched) add('LuaObfuscator', 'luaobfuscatorShape', 'medium');
    }
  } catch { /* inconclusive */ }

  // The initial alias sequence occurs in IronBrew2 samples but also in forks.
  // Parse it as AST and report a tentative family, not a proven version.
  try {
    if (source.length >= 4000 && source.includes('math.ldexp')) {
      const ast = require('luaparse').parse(source, { luaVersion: '5.1' });
      const expected = ['string.byte', 'string.char', 'string.sub', 'table.concat', 'table.insert', 'math.ldexp'];
      const same = expected.every((name, i) => {
        const stmt = ast.body[i], value = stmt?.init?.[0];
        return stmt?.type === 'LocalStatement' && stmt.variables.length === 1 && stmt.init.length === 1
          && value?.type === 'MemberExpression' && value.indexer === '.'
          && `${value.base?.name}.${value.identifier?.name}` === name;
      });
      if (same) add('IronBrew-like', 'ironbrewShape');
    }
  } catch { /* not valid Lua 5.1 */ }
  const candidates = [...findings.values()];
  return { status: candidates.length === 0 ? 'unknown' : candidates.length === 1 ? 'identified' : 'conflict', candidates };
}

async function detectStatic(source, options = {}) {
  const result = await runProcess(process.execPath, ['--max-old-space-size=256', __filename, '--worker'], {
    input: source, timeoutMs: options.timeoutMs || 15000, maxOutputBytes: 16384,
    env: { PATH: process.env.PATH || '', TOOLS_ROOT: root, ...(process.env.WEAREDEVS_DIR ? { WEAREDEVS_DIR: process.env.WEAREDEVS_DIR } : {}) },
  });
  return JSON.parse(result.stdout);
}

if (require.main === module && process.argv[2] === '--worker') {
  let source = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', chunk => { source += chunk; });
  process.stdin.on('end', () => { process.stdout.write(JSON.stringify(analyze(source))); });
}
module.exports = { analyze, detectStatic };
