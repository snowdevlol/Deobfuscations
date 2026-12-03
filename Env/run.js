#!/usr/bin/env node
'use strict';
// Standalone interface uses the same bounded disposable-process runner as the
// bot; even the legacy WASM backend can be interrupted on a non-yielding loop.
const fs = require('node:fs');
const path = require('node:path');

function loadDumper() {
  const candidates = [
    path.resolve(__dirname, '../DiscordBot/src/dumper.js'),
    path.resolve(__dirname, '../../src/dumper.js'),
  ];
  for (const candidate of candidates) if (fs.existsSync(candidate)) return require(candidate);
  throw new Error('Dumper adapter not found; install DiscordBot and run from the repository or container layout.');
}

async function main() {
  const args = process.argv.slice(2), positional = [];
  let runtime, exploreCallbacks = false, exploreEvents = false, trace = false, compat = false, profile, scheduler, executor;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--luau') runtime = 'luau';
    else if (arg === '--legacy') runtime = 'legacy';
    else if (arg === '--explore-callbacks') exploreCallbacks = true;
    else if (arg === '--explore') exploreEvents = true;
    else if (arg === '--trace') trace = true;
    else if (arg === '--compat') compat = true;
    else if (arg === '--executor') {
      if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error('--executor requires a name, for example: --executor Delta');
      executor = args[++i];
    }
    else if (arg === '--profile' || arg === '--scheduler') {
      if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error(`${arg} requires a value`);
      if (arg === '--profile') profile = args[++i]; else scheduler = args[++i];
    } else if (arg.startsWith('--')) throw new Error(`unknown option ${arg}`);
    else positional.push(arg);
  }
  if (!positional.length || positional.length > 2) throw new Error('usage: node Env/run.js <input.lua> [output.luau|trace.json] [--luau|--legacy] [--explore|--explore-callbacks] [--trace] [--compat] [--profile name] [--scheduler deterministic] [--executor Name]');
  if ((trace || profile || scheduler || exploreEvents || compat) && runtime === 'legacy') throw new Error('trace, profiles, scheduler and isolated exploration require Luau');
  if (executor && runtime === 'legacy') throw new Error('--executor requires the Luau runtime');
  // Both backends can replay registered callbacks now; the Luau path maps the
  // legacy flag onto its isolated synthetic exploration.
  if (exploreCallbacks && trace) throw new Error('--explore-callbacks cannot be combined with --trace');
  const [inputPath, outputPath] = positional;
  const source = fs.readFileSync(inputPath, 'utf8');
  // The bot screens an upload before it gets here (`hostile-source.js`); this CLI
  // is the same logger without a Discord message around it, so it keeps the one
  // rule that does not need a verdict: a credential that reaches the trace is
  // removed from it on the way out.
  let scrub = null;
  try { scrub = require(path.resolve(__dirname, '../DiscordBot/src/credential-scrub')).scrubCredentials; } catch { scrub = null; }
  const result = await loadDumper().dumpEnvironment(source, {runtime, exploreCallbacks, exploreEvents, trace, profile, scheduler, compat, executor});
  if (scrub && typeof result.source === 'string') result.source = scrub(result.source);
  if (!result.source.trim()) {
    console.error('no observable behaviour recorded in the simulated environment');
    process.exitCode = 66;
    return;
  }
  if (outputPath) {
    fs.writeFileSync(outputPath, result.source);
    console.error(`wrote ${outputPath} (${Buffer.byteLength(result.source)} bytes, simulated environment)`);
  } else process.stdout.write(result.source + '\n');
}
main().catch(error => { console.error(`error: ${error.message}`); process.exitCode = 1; });
