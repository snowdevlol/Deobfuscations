#!/usr/bin/env node
'use strict';

// clyde-deob — static Clyde Protection deobfuscator.
//
// Works on any script produced by Clyde Protection's packer (Normal / Maximum /
// register VM / stack VM variants), and on the already-peeled "inner VM" stage.
// Nothing in the script being analysed is executed: every layer is decoded by
// reading the constants and handler bodies out of the source.
//
// Usage:
//   node clyde-deob.js <script.lua> [options]
//
//   -o, --out <file>      output path (default: <input>.deob.lua)
//   -a, --all             also write <input>.inner.lua (the peeled VM stage)
//   -s, --strings [file]  write recovered string constants
//   -q, --quiet           only print the output path
//       --no-verify       skip the static quality gate
//       --strict          exit non-zero if the quality gate fails
//       --json            machine-readable summary on stdout
//   -h, --help            this help

const fs = require('fs');
const path = require('path');

const here = __dirname;
const deob = require(path.join(here, 'deob', 'clyde_static_deob.js'));
const { verify, formatReport } = require(path.join(here, 'lib', 'verify.js'));

const VERSION = '1.0.0';

function usage() {
  return [
    'clyde-deob ' + VERSION + ' — static Clyde Protection deobfuscator',
    '',
    'usage: node clyde-deob.js <script.lua> [options]',
    '',
    '  -o, --out <file>      output path (default: <input>.deob.lua)',
    '  -a, --all             also write <input>.inner.lua (peeled VM stage)',
    '  -s, --strings [file]  also dump recovered string constants',
    '  -q, --quiet           print only the output path',
    '      --no-verify       skip the static quality gate',
    '      --strict          exit non-zero when the quality gate fails',
    '      --json            machine-readable summary',
    '  -h, --help            this help',
    '',
    'example:',
    '  node clyde-deob.js protected.lua -o clean.lua',
    '  node clyde-deob.js protected.lua --strings --all',
  ].join('\n');
}

function parseArgs(argv) {
  const opts = {
    input: null, out: null, all: false, strings: null, quiet: false,
    verify: true, strict: false, json: false, help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') opts.help = true;
    else if (a === '-o' || a === '--out') opts.out = argv[++i] || null;
    else if (a === '-a' || a === '--all') opts.all = true;
    else if (a === '-q' || a === '--quiet') opts.quiet = true;
    else if (a === '--no-verify') opts.verify = false;
    else if (a === '--strict') opts.strict = true;
    else if (a === '--json') opts.json = true;
    else if (a === '-s' || a === '--strings') {
      // Optional value: only consume the next token if it is not an option.
      const next = argv[i + 1];
      if (next && !next.startsWith('-')) { opts.strings = next; i++; }
      else opts.strings = true;
    } else if (!a.startsWith('-') && !opts.input) opts.input = a;
    else if (!a.startsWith('-')) throw new Error('unexpected argument: ' + a);
    else throw new Error('unknown option: ' + a);
  }
  return opts;
}

// `keepExtension` is for Lua output (so `x.lua` -> `x.deob.lua`); plain-text
// side files pass their own suffix and extension.
function defaultOut(input, suffix, keepExtension = true) {
  const ext = path.extname(input);
  const base = ext ? input.slice(0, -ext.length) : input;
  if (!keepExtension) return base + suffix;
  return base + suffix + (ext || '.lua');
}

function writeFile(file, text) {
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  fs.writeFileSync(file, text);
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (e) {
    process.stderr.write('error: ' + e.message + '\n\n' + usage() + '\n');
    process.exit(2);
  }

  if (opts.help || !opts.input) {
    process.stdout.write(usage() + '\n');
    process.exit(opts.help ? 0 : 2);
  }
  if (!fs.existsSync(opts.input)) {
    process.stderr.write('error: no such file: ' + opts.input + '\n');
    process.exit(2);
  }

  const source = fs.readFileSync(opts.input, 'utf8');
  const detection = deob.detectClyde(source);
  if (!detection || !detection.isClyde) {
    process.stderr.write(
      'error: this does not look like a Clyde Protection script.\n' +
      '       The tool needs the packed source (the file containing the\n' +
      '       "Clyde Protection" or "clydeprotectionde" header).\n');
    process.exit(3);
  }

  const started = Date.now();
  const result = deob.deobfuscateClyde(source);

  if (!result.success) {
    const stage = [detection.mode, result.stage].filter(Boolean).join(', ');
    process.stderr.write('error: failed to lift [' + stage + ']: ' + result.error + '\n');
    if (result.diagnostic) {
      const d = result.diagnostic;
      const where = [d.prototype !== undefined ? 'prototype ' + d.prototype : null,
        d.pc !== undefined ? 'pc ' + d.pc : null,
        d.opcode !== undefined ? 'opcode ' + d.opcode : null].filter(Boolean).join(', ');
      if (where) process.stderr.write('       at ' + where + '\n');
    }
    if (result.strings && result.strings.length) {
      process.stderr.write('       recovered ' + result.strings.length +
        ' string constants before giving up; re-run with --strings to keep them.\n');
    }
    // A failure is still useful: keep the peeled stage when asked.
    if (opts.all && result.inner) {
      const innerPath = defaultOut(opts.input, '.inner');
      writeFile(innerPath, result.inner);
      process.stderr.write('       wrote peeled VM stage to ' + innerPath + '\n');
    }
    process.exit(1);
  }

  const outPath = opts.out || defaultOut(opts.input, '.deob');
  writeFile(outPath, result.output);

  const report = {
    input: opts.input,
    output: outPath,
    mode: detection.mode,
    bytes: result.output.length,
    ms: Date.now() - started,
  };

  if (opts.all) {
    // The peeled stage is the decrypted Clyde VM, useful for manual analysis or
    // for feeding into a different decompiler.
    try {
      const peeler = require(path.join(here, 'clyde_peeler.js'));
      const peeled = peeler.peelAll(source);
      if (peeled && peeled.result && peeled.result !== source) {
        const innerPath = defaultOut(opts.input, '.inner');
        writeFile(innerPath, peeled.result);
        report.inner = innerPath;
        report.layers = peeled.layers.length;
      }
    } catch (e) {
      report.inner = null;
      report.innerError = String(e.message || e);
    }
  }

  if (opts.strings) {
    const strings = (result.stats && result.stats.decodedStrings) || [];
    const list = strings.length ? strings : (result.strings || []);
    const strPath = typeof opts.strings === 'string'
      ? opts.strings
      : defaultOut(opts.input, '.strings.txt', false);
    writeFile(strPath, list.map(s => JSON.stringify(s)).join('\n') + (list.length ? '\n' : ''));
    report.strings = strPath;
    report.stringCount = list.length;
  }

  let quality = null;
  if (opts.verify) {
    quality = verify(result.output);
    report.quality = {
      ok: quality.ok,
      free: quality.free.map(f => f.name),
      order: [...new Set(quality.order.map(o => `${o.name}->${o.uses}`))],
      scaffold: quality.scaffold.map(s => s.marker),
    };
  }

  if (opts.json) {
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  } else if (opts.quiet) {
    process.stdout.write(outPath + '\n');
  } else {
    const lines = [];
    lines.push('input    ' + opts.input);
    lines.push('output   ' + outPath + '  (' + report.bytes + ' bytes)');
    lines.push('mode     ' + detection.mode);
    if (report.inner) lines.push('peeled   ' + report.inner);
    if (report.strings) lines.push('strings  ' + report.strings + '  (' + report.stringCount + ' entries)');
    lines.push('time     ' + report.ms + ' ms');
    if (quality) {
      lines.push('');
      lines.push(formatReport(quality, 'quality gate'));
    }
    process.stdout.write(lines.join('\n') + '\n');
  }

  if (opts.strict && quality && !quality.ok) process.exit(4);
  process.exit(0);
}

main();
