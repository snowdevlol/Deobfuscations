#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import { basename } from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
import { formatSource } from "./formatter.js";
import { inspectSource } from "./report.js";

function usage() {
  return [
    "Luast Source Toolkit — static Lua/Luau formatting and inspection",
    "",
    "Usage:",
    "  node src/cli.js decompile <input.luau> [--out <output.luau>]",
    "  node src/cli.js format <input.luau> [--out <output.luau>] [--indent 2]",
    "  node src/cli.js report <input.luau> [--out <report.json>]",
    "",
    "The tool never executes input. Only a bounded subset of state machines is reconstructed.",
  ].join("\n");
}

function option(args, name, fallback = undefined) {
  const position = args.indexOf(name);
  if (position < 0) return fallback;
  if (!args[position + 1] || args[position + 1].startsWith("--")) {
    throw new Error(`Expected a value after ${name}.`);
  }
  return args[position + 1];
}

async function main() {
  const [command, inputPath, ...args] = process.argv.slice(2);
  if (!command || command === "help" || command === "--help") {
    console.log(usage());
    return;
  }
  if (!["decompile", "format", "report"].includes(command)) throw new Error(`Unknown command: ${command}`);
  if (!inputPath || inputPath.startsWith("--")) throw new Error("Please provide an input file.");

  const source = await readFile(inputPath, "utf8");
  const outputPath = option(args, "--out");
  let output;

  if (command === "decompile") {
    const { transform, formatConservatively } = require("./decompiler.cjs");
    const result = transform(source);
    output = formatConservatively(result.source);
    if (result.loops) output = "-- Luast source-level decompilation; control flow is partially reconstructed, behavior is unverified.\n" + output;
  } else if (command === "format") {
    const rawIndent = option(args, "--indent", "2");
    const indent = Number(rawIndent);
    if (!Number.isInteger(indent)) throw new Error("--indent must be an integer.");
    output = formatSource(source, indent);
  } else {
    output = `${JSON.stringify(inspectSource(source, basename(inputPath)), null, 2)}\n`;
  }

  if (outputPath) {
    await writeFile(outputPath, output, "utf8");
    console.log(`Wrote ${outputPath}`);
  } else {
    process.stdout.write(output);
  }
}

main().catch((error) => {
  console.error(`Error: ${error.message}`);
  console.error(usage());
  process.exitCode = 1;
});
