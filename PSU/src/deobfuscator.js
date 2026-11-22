import fs from "node:fs";
import { analyzeWrapper } from "./core/wrapperAnalyzer.js";
import { decodePayload } from "./core/payload.js";
import { decodeChunkPayload } from "./core/chunkDecoder.js";
import {
  classifyHandlers,
  expandSuperinstructions,
  scoreChunkSemantics
} from "./core/handlerClassifier.js";
import { lowerToLua51 } from "./ir/lua51Lowerer.js";
import { writeLua51Chunk } from "./bytecode/lua51Writer.js";
import { decompileLua51 } from "./decompile/unluac.js";
import { emitSource } from "./emit/source.js";

// Fixed stage codes prevent generic errors and never expose user source or
// implementation diagnostics. The evaluator below remains an interpreter for
// input-derived AST subsets and is NOT a sandbox.
function stage(code, operation) {
  try { return operation(); }
  catch (error) {
    if (['PSU_PARSE_FAILED','PSU_UNSUPPORTED_SYNTAX'].includes(error?.code)) throw error;
    throw Object.assign(new Error(code), {code});
  }
}

function countUnknownInstructions(chunk) {
  let count = chunk.instructions.filter(
    (instruction) => instruction.kind === "unknown"
  ).length;
  for (const proto of chunk.protos) count += countUnknownInstructions(proto);
  return count;
}

function validateInput(source) {
  if (!source.includes("PSU|")) {
    throw new Error("Input does not contain a PSU payload");
  }
}

export function liftPsu(source) {
  validateInput(source);

  const analysis = stage("PSU_STAGE_WRAPPER", () => classifyHandlers(analyzeWrapper(source)));
  const payload = stage("PSU_STAGE_PAYLOAD", () => decodePayload(source));
  const decoded = stage("PSU_STAGE_CHUNK", () => decodeChunkPayload(
    payload, analysis.tags, (chunk) => scoreChunkSemantics(chunk, analysis)
  ));
  const expanded = stage("PSU_STAGE_INSTRUCTIONS", () => expandSuperinstructions(decoded.chunk, analysis));
  const unknownInstructions = countUnknownInstructions(expanded);

  if (unknownInstructions !== 0) {
    throw Object.assign(new Error("PSU_STAGE_INSTRUCTIONS"), {code:"PSU_STAGE_INSTRUCTIONS"});
  }

  const bytecode = stage("PSU_STAGE_LIFT", () => writeLua51Chunk(lowerToLua51(expanded)));

  return {
    bytecode,
    stats: {
      unknownInstructions,
      initialKey: decoded.initialKey,
      chunkOrder: decoded.chunkOrder,
      instructionOrder: decoded.instructionOrder,
      refinedInstructionOrders: decoded.refinedInstructionOrders,
      layoutCandidates: decoded.candidateCount,
      handlers: analysis.handlers.size,
      fields: analysis.fields
    }
  };
}

export function deobfuscatePsu(source, options = {}) {
  const lifted = liftPsu(source);
  const decompiled = stage("PSU_UNLUAC_FAILED", () => decompileLua51(lifted.bytecode, {
    jarPath: options.unluac,
    javaPath: options.java,
    timeout: options.timeout
  }));
  const code = stage("PSU_SOURCE_FAILED", () => emitSource(decompiled, {
    raw: options.raw,
    renameVariables: options.renameVariables !== false,
    foldChains: options.foldChains !== false
  }));

  return {
    ...lifted,
    code
  };
}

export function liftFile(inputPath) {
  return liftPsu(fs.readFileSync(inputPath, "latin1"));
}

export function deobfuscateFile(inputPath, outputPath, options = {}) {
  const result = deobfuscatePsu(fs.readFileSync(inputPath, "latin1"), options);
  fs.writeFileSync(outputPath, result.code, "utf8");
  return result;
}
