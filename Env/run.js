#!/usr/bin/env node
'use strict';

/**
 * Standalone Arena Env runner. The bot has additional runtime-load recovery.
 *
 *   node Env/run.js <input.lua> [output.luau]
 *
 * Prints the generated Luau to stdout when no output path is given.
 * Exits non-zero with a clear reason when the script has no observable
 * behaviour, so an empty file is never mistaken for a successful dump.
 */

const fs = require('node:fs');
const path = require('node:path');

const DUMPER = process.env.DUMPER_SCRIPT || path.join(__dirname, 'ArenaEnv.lua');
const COMPAT = process.env.DUMPER_COMPAT || path.join(__dirname, 'compat.lua');

// wasmoon lives in DiscordBot/node_modules unless this repo is installed as a
// package; resolve both so `Env/run.js` works from a plain checkout.
function loadLuaFactory() {
  const candidates = [
    'wasmoon',
    path.join(__dirname, '..', 'DiscordBot', 'node_modules', 'wasmoon'),
  ];
  for (const candidate of candidates) {
    try {
      return require(candidate).LuaFactory;
    } catch {
      // try the next location
    }
  }
  console.error('error: wasmoon is not installed. Run `npm ci` in DiscordBot/ (or `npm i wasmoon`).');
  process.exit(2);
}

async function main() {
  const args = process.argv.slice(2);
  const useLuau = args.includes('--luau');
  const exploreCallbacks = args.includes('--explore-callbacks');
  const exploreEvents = args.includes('--explore');
  const [inputPath, outputPath] = args.filter((arg) => arg !== '--luau' && arg !== '--explore-callbacks' && arg !== '--explore');
  if (!inputPath) {
    console.error('usage: node Env/run.js <input.lua> [output.luau] [--luau | --explore | --explore-callbacks]');
    process.exit(64);
  }

  const source = fs.readFileSync(inputPath, 'utf8');
  async function runLuau() {
    if (exploreCallbacks) throw new Error('--explore-callbacks is available only in the legacy logger');
    const { dumpLuau } = require('./luau-dumper.js');
    const result = await dumpLuau(source, { exploreEvents });
    if (!result.source.trim()) {
      console.error('no observable behaviour recorded by Luau');
      process.exitCode = 66;
      return;
    }
    if (outputPath) {
      fs.writeFileSync(outputPath, result.source);
      console.error(`wrote ${outputPath} (${Buffer.byteLength(result.source)} bytes, Luau VM)`);
    } else process.stdout.write(result.source + '\n');
  }
  if (useLuau || exploreEvents) return runLuau();
  const LuaFactory = loadLuaFactory();
  const engine = await new LuaFactory().createEngine();
  // Logger diagnostics must not contaminate generated Luau on stdout.
  engine.global.set('print', (...args) => console.error(args.join('\t')));
  engine.global.set('warn', (...args) => console.error(args.join('\t')));
  const FS = engine.cmodule.module.FS;

  // Compile-check first: a syntax error should be a clear message, not an
  // empty dump.
  let eq = '=';
  while (source.includes(`]${eq}]`)) eq += '=';
  const check = await engine.doString(
    `local c, e = load([${eq}[\n${source}\n]${eq}], "@target"); if not c then return "ERR:" .. tostring(e) end return "OK"`,
  );
  if (typeof check === 'string' && check.startsWith('ERR:')) {
    engine.global.close();
    return runLuau();
  }

  FS.writeFile('/target.lua', source);
  engine.global.set('arg', ['/target.lua', '/out.lua']);
  engine.global.set('__arena_explore_callbacks', exploreCallbacks);

  const started = Date.now();
  const { callbackTableAsync } = require('./callback-sources');
  await engine.doString(`__arena_callback_map = ${await callbackTableAsync(source)}`);
  // compat.lua first (loadstring/typeof/bit32/task), then the logger, which
  // immediately dumps arg[1].
  for (const scriptPath of [COMPAT, DUMPER]) {
    if (!fs.existsSync(scriptPath)) {
      if (scriptPath === COMPAT) continue;
      console.error(`error: missing ${scriptPath}`);
      process.exit(1);
    }
    await engine.doString(fs.readFileSync(scriptPath, 'utf8'));
  }

  let output = '';
  try {
    output = FS.readFile('/out.lua', { encoding: 'utf8' }) || '';
  } catch {
    output = '';
  }
  const elapsed = Date.now() - started;

  if (!output.trim()) {
    console.error(`no observable behaviour recorded (${elapsed} ms). The script did not touch its environment at the top level.`);
    process.exit(66);
  }

  if (outputPath) {
    fs.writeFileSync(outputPath, output);
    console.error(`wrote ${outputPath} (${Buffer.byteLength(output)} bytes, ${elapsed} ms)`);
  } else {
    process.stdout.write(output);
    if (!output.endsWith('\n')) process.stdout.write('\n');
  }
}

main().catch((error) => {
  console.error(`error: ${error.message}`);
  process.exit(1);
});
