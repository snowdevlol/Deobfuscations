// Clyde Next — Pipeline orchestration.
// Coordinates the full decompilation pipeline: decode → build IR → analyze
// → reconstruct → name → emit. Independent of the legacy Clyde engine.

'use strict';

const { decodeClydeSource, decodeMaximumV2 } = require('./decoder.js');
const { buildIR } = require('./ir/builder.js');
const { optimizeIR } = require('./ir/optimize.js');
const { analyzeScopes } = require('./analysis/scope.js');
const { analyzeDataFlow } = require('./analysis/dataflow.js');
const { reconstructControlFlow } = require('./reconstruction/controlflow.js');
const { reconstructExpressions } = require('./reconstruction/expressions.js');
const { reconstructFunctions } = require('./reconstruction/functions.js');
const { reconstructTables } = require('./reconstruction/tables.js');
const { semanticName } = require('./naming/semantic.js');
const { emitLua } = require('./emitter/lua.js');
const { validateSyntax, validateSemantics } = require('./validation/semantic.js');
const { diagnose } = require('./diagnostics/index.js');

// Run the Clyde Next pipeline on Clyde-obfuscated Lua source.
// Returns { ok, output, ir, diagnostics, stats, error }.
function runPipeline(content, options = {}) {
  const stats = {
    decodeTime: 0,
    buildTime: 0,
    analyzeTime: 0,
    reconstructTime: 0,
    emitTime: 0,
    totalTime: 0,
  };
  const start = Date.now();

  // Phase 1: Decode protection layer
  const decodeStart = Date.now();
  let decoded = decodeClydeSource(content);
  stats.decodeTime = Date.now() - decodeStart;

  // If Clyde Next decoding fails, try Maximum V2 fallback
  if (!decoded.ok) {
    const mv2 = decodeMaximumV2(content);
    stats.decodeTime = Date.now() - decodeStart;
    if (mv2.ok && mv2.maxOutput) {
      // Maximum V2 decoding succeeded via legacy backend
      const output = mv2.maxOutput;
      const syntaxValid = validateSyntax(output);
      return {
        ok: true,
        output,
        ir: null,
        diagnostics: { undeclared: [], unassigned: [], warnings: [] },
        stats: { ...stats, decodeTime: Date.now() - decodeStart, totalTime: Date.now() - start },
        validation: {
          syntax: syntaxValid,
          semantic: { ok: syntaxValid.ok, undeclared: [], unassigned: [] },
        },
        naming: { map: {}, taken: [], count: 0, byConfidence: { high: 0, medium: 0, low: 0 } },
        scopeInfo: null,
        dataflow: null,
        mode: mv2.mode,
        maxV2: true,
      };
    }
    return {
      ok: false,
      error: decoded.error,
      mode: decoded.mode,
      stats,
    };
  }

  // Phase 2: Build IR from decoded bytecode
  const buildStart = Date.now();
  const irResult = buildIR({
    K: decoded.K,
    code: decoded.code,
    opMap: decoded.opMap,
    nParams: 0,
    isVararg: false,
    protos: [],
  });
  stats.buildTime = Date.now() - buildStart;

  if (!irResult.ok) {
    return {
      ok: false,
      error: 'IR build failed',
      errors: irResult.errors,
      stats,
    };
  }

  let ir = irResult.ir;

  // Phase 2.5: IR-level optimizations (redundant/dead store elimination, local consolidation)
  const optStart = Date.now();
  ir.statements = optimizeIR(ir.statements);
  stats.buildTime += Date.now() - optStart;

  // Phase 3: Analysis
  const analyzeStart = Date.now();
  const scopeInfo = analyzeScopes(ir, irResult.bindings);
  const dataflow = analyzeDataFlow(ir, scopeInfo);
  stats.analyzeTime = Date.now() - analyzeStart;

  // Phase 4: Reconstruction
  const reconstructStart = Date.now();
  ir = reconstructControlFlow(ir, dataflow);
  ir = reconstructExpressions(ir, dataflow);
  const funcResult = reconstructFunctions(ir, scopeInfo);
  ir = funcResult.ir;
  ir = reconstructTables(ir, dataflow);
  stats.reconstructTime = Date.now() - reconstructStart;

  // Phase 5: Semantic naming
  const namingStart = Date.now();
  const naming = semanticName(ir, scopeInfo, dataflow);
  stats.analyzeTime += Date.now() - namingStart;

  // Phase 6: Diagnostics
  const diagnostics = diagnose(ir, scopeInfo, dataflow);

  // Phase 7: Emit Lua source
  const emitStart = Date.now();
  const output = emitLua(ir, {
    indent: '  ',
    semicolons: false,
    ...options,
  });
  stats.emitTime = Date.now() - emitStart;
  stats.totalTime = Date.now() - start;

  // Phase 8: Validation
  const syntaxValid = validateSyntax(output);
  const semanticValid = validateSemantics(ir, scopeInfo);

  return {
    ok: true,
    output,
    ir,
    diagnostics,
    stats,
    validation: {
      syntax: syntaxValid,
      semantic: semanticValid,
    },
    naming,
    scopeInfo,
    dataflow,
    mode: decoded.mode,
  };
}

module.exports = { runPipeline };
