// Clyde Next — Independent decompiler engine entry point.
// Provides a clean API for the second decompiler engine and an explicit
// engine selector so both legacy and Clyde Next can be tested against
// the same input. The legacy engine remains completely intact.

'use strict';

const { runPipeline } = require('./pipeline.js');

// Version
const VERSION = '0.1.0';

// Run Clyde Next deobfuscation on Clyde-obfuscated Lua source.
// Returns { ok, output, ir, diagnostics, stats, validation, error, mode }.
function deobfuscate(content, options = {}) {
  return runPipeline(content, options);
}

// Benchmark both engines against the same input.
// Runs legacy Clyde and Clyde Next, returns comparison results.
function benchmark(content, options = {}) {
  const results = {
    legacy: null,
    next: null,
    comparison: {},
  };

  // Run Clyde Next
  const nextStart = Date.now();
  const nextResult = deobfuscate(content, options);
  const nextTime = Date.now() - nextStart;
  results.next = {
    ok: nextResult.ok,
    output: nextResult.output,
    time: nextTime,
    stats: nextResult.stats,
    diagnostics: nextResult.diagnostics,
    validation: nextResult.validation,
    error: nextResult.error,
    mode: nextResult.mode,
  };

  // Run legacy Clyde
  const legacyStart = Date.now();
  let legacyResult = null;
  let legacyTime = 0;
  try {
    const { deobfuscateClyde } = require('../../clyde_static_deob.js');
    legacyResult = deobfuscateClyde(content);
    legacyTime = Date.now() - legacyStart;
  } catch (e) {
    legacyResult = { error: e.message, success: false };
  }
  results.legacy = {
    ok: legacyResult && legacyResult.success,
    output: legacyResult && legacyResult.output,
    time: legacyTime,
    stats: legacyResult && legacyResult.stats,
    error: legacyResult && legacyResult.error,
    mode: legacyResult && legacyResult.mode,
  };

  // Comparison
  results.comparison = {
    legacySuccess: !!results.legacy.ok,
    nextSuccess: !!results.next.ok,
    nextFaster: nextTime < legacyTime,
    legacyTime,
    nextTime,
    legacyLines: results.legacy.output ? results.legacy.output.split('\n').length : 0,
    nextLines: results.next.output ? results.next.output.split('\n').length : 0,
    legacyUnresolved: countUnresolved(results.legacy.output),
    nextUnresolved: results.next.diagnostics ? results.next.diagnostics.undeclared.length : 0,
  };

  return results;
}

// Count unresolved vNN identifiers in output
function countUnresolved(output) {
  if (!output || typeof output !== 'string') return 0;
  const matches = output.match(/\bv\d+\b/g);
  return matches ? matches.length : 0;
}

// Get engine info
function info() {
  return {
    name: 'Clyde Next',
    version: VERSION,
    description: 'Independent decompiler engine for Clyde-obfuscated Luau',
    independent: true,
    legacyEnginePreserved: true,
  };
}

module.exports = { deobfuscate, benchmark, info, VERSION };
