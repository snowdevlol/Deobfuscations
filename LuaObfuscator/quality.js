'use strict';

const luaparse = require('luaparse');

function lineCount(source) {
  return String(source || '').split(/\r?\n/).filter((line) => line.trim()).length;
}

function parseable(source) {
  try {
    luaparse.parse(String(source || ''), { luaVersion: '5.1' });
    return true;
  } catch {
    return false;
  }
}

function assessReconstruction(reconstructed, context = {}) {
  const source = String(reconstructed || '');
  const reasons = [];
  const unknownOpcodes = Object.values(context.usedMap || {}).filter((name) => !name || name === 'UNKNOWN').length;
  const removed = Number(context.cfg?.removed || 0);
  const jumps = Number(context.cfg?.jmps || 0);
  const removalRatio = jumps > 0 ? removed / jumps : 0;

  if (!source.trim()) reasons.push('empty-output');
  if (!parseable(source)) reasons.push('syntax-error');
  if (unknownOpcodes > 0) reasons.push(`unknown-opcodes:${unknownOpcodes}`);
  if ((source.match(/\bdo\s+end\b/g) || []).length >= 2) reasons.push('synthetic-empty-blocks');
  if (source.includes('return main()') && !/local\s+function\s+main\s*\(/.test(source)) reasons.push('missing-main');
  if (removalRatio > 0.35) reasons.push(`aggressive-jump-removal:${Math.round(removalRatio * 100)}%`);

  const originalLines = lineCount(context.rewrittenSource);
  const outputLines = lineCount(source);
  if (originalLines >= 80 && outputLines < Math.max(12, Math.floor(originalLines * 0.08))) reasons.push('suspiciously-small-output');

  return {
    safe: reasons.length === 0,
    reasons,
    originalLines,
    outputLines,
    unknownOpcodes,
    removalRatio,
  };
}

function chooseSafeOutput(reconstructed, rewrittenSource, context = {}) {
  const assessment = assessReconstruction(reconstructed, { ...context, rewrittenSource });
  if (assessment.safe || context.allowUnsafeReconstructed) {
    return { source: String(reconstructed || ''), mode: 'reconstructed', assessment };
  }
  if (parseable(rewrittenSource)) {
    return { source: String(rewrittenSource), mode: 'source-fallback', assessment };
  }
  return { source: String(reconstructed || ''), mode: 'reconstructed-with-warnings', assessment };
}

module.exports = { assessReconstruction, chooseSafeOutput, parseable };
