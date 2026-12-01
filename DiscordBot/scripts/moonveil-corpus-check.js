#!/usr/bin/env node
'use strict';
// Runs the whole MoonVeil delivery chain (vendored tools first, own reader second,
// candidate verification last) over a corpus laid out as <root>/<version>/*.lua,
// and prints one JSON line per sample plus a final SUMMARY line.
//
//   node scripts/moonveil-corpus-check.js <corpus-root> [samples-per-version] [--all]
//
// With no sample count it uses the two smallest files per version, which keeps a
// smoke pass over 18 versions around ten minutes instead of hours. `--all` runs
// every file (slow, hours on the 471-file 1.4.5 folder).
//
// The tools it runs need the same environment the bot uses: MOONVEIL_CS_ENABLED=1,
// MOONVEIL_EXTERNAL_ANALYSIS=1, LUAU_BIN (for verification) and
// MOONVEIL_AXOM_PYTHON (for the vendored tool). Anything missing shows up in the
// rows as `skipped`/refused instead of being reported as a success.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runVmp } = require('../src/moonveil-v1/luauvmp');

const HELP = `Usage: node scripts/moonveil-corpus-check.js <corpus-root> [samples-per-version] [--all]

  corpus-root          directory holding one folder per MoonVeil version (*.lua inside)
  samples-per-version  smallest N files per version (default 2)
  --all                every file in every version (slow)
  --timeout <ms>       per-sample timeout (default 120000)
`;

function parseArgs(argv) {
  const options = { root: null, limit: 2, timeoutMs: 120000, help: false };
  const rest = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--all') options.limit = Infinity;
    else if (arg === '--timeout') {
      index += 1;
      options.timeoutMs = Number(argv[index]);
    } else rest.push(arg);
  }
  if (rest[0]) options.root = path.resolve(rest[0]);
  if (rest[1]) options.limit = Number(rest[1]);
  if (options.root && !options.limit) throw new Error('samples-per-version must be a positive number');
  return options;
}

function pickSamples(folder, limit) {
  return fs.readdirSync(folder)
    .filter(name => name.endsWith('.lua'))
    .map(name => path.join(folder, name))
    .sort((left, right) => fs.statSync(left).size - fs.statSync(right).size)
    .slice(0, Number.isFinite(limit) ? limit : undefined);
}

function describe(result) {
  const external = result.externalAnalysis;
  if (external) {
    return external.candidate
      ? { key: `candidate:${external.verification?.status ?? 'unchecked'}`, source: external.source }
      : { key: 'analysis', source: external.source };
  }
  return { key: result.moonveilV2?.lifted ? 'source' : 'machine', source: 'own' };
}

function summarise(rows) {
  const totals = {};
  for (const row of rows) totals[row.key] = (totals[row.key] || 0) + 1;
  return totals;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help || !options.root) {
    process.stdout.write(HELP);
    return options.help ? 0 : 2;
  }
  if (!fs.existsSync(options.root)) throw new Error(`corpus root not found: ${options.root}`);

  const env = {
    ...process.env,
    MOONVEIL_CS_ENABLED: '1',
    MOONVEIL_EXTERNAL_ANALYSIS: '1',
    MOONVEIL_WORKDIR: process.env.MOONVEIL_WORKDIR
      || fs.mkdtempSync(path.join(os.tmpdir(), 'mnv-corpus-')),
  };

  const rows = [];
  for (const version of fs.readdirSync(options.root).sort()) {
    const folder = path.join(options.root, version);
    if (!fs.statSync(folder).isDirectory()) continue;
    for (const file of pickSamples(folder, options.limit)) {
      const out = path.join(env.MOONVEIL_WORKDIR, `out-${rows.length}-${path.basename(file)}`);
      const started = Date.now();
      let row;
      try {
        row = describe(await runVmp('mnv2', file, out, { env, timeoutMs: options.timeoutMs }));
      } catch (error) {
        row = { key: `refused:${error.code || error.message}`, source: 'none' };
      }
      row.version = version;
      row.file = path.basename(file);
      row.ms = Date.now() - started;
      rows.push(row);
      console.log(JSON.stringify(row));
    }
  }
  console.log('SUMMARY ' + JSON.stringify(summarise(rows)));
  return 0;
}

if (require.main === module) {
  main().then(code => process.exit(code)).catch(error => {
    console.error(error.message || error);
    process.exit(1);
  });
}

module.exports = { parseArgs, pickSamples, describe, summarise };
