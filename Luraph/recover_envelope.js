#!/usr/bin/env node
'use strict';

// Recover the envelope of one Luraph v14.7 wrapper, without running it.
//
//   node Luraph/recover_envelope.js <wrapper.lua> <output-dir>
//
// Writes exactly what the decoder produced, byte for byte:
//   vm.luau     the interpreter text, when the wrapper carries it as a stream
//   data.bin    the VM data (or the still-opaque layer, when nothing decompresses)
//   report.txt  what was found, with digests, so the result can be checked
//
// Nothing is reformatted, prettified or patched afterwards, and no input or
// output is executed. This is the decoded container, not the protected
// application: the interpreter stays invested in its own bytecode.

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {
  UnsupportedEnvelope, unpackEnvelope, formatEnvelopeReport, formatAntiTamperReport,
  scanAntiTamper,
} = require(path.join(__dirname, '..', 'DiscordBot', 'src', 'luraph-dumper'));

function main(argv) {
  const [input, outputDir] = argv;
  if (!input || !outputDir) {
    process.stdout.write('usage: node Luraph/recover_envelope.js <wrapper.lua> <output-dir>\n');
    return 2;
  }
  let source;
  try { source = fs.readFileSync(input, 'utf8'); }
  catch (error) {
    process.stdout.write(`cannot read ${input}: ${error.message}\n`);
    return 2;
  }
  let result;
  try { result = unpackEnvelope(source); }
  catch (error) {
    if (error instanceof UnsupportedEnvelope) {
      process.stdout.write(`LURAPH_MODE=unsupported\nreason: ${error.message}\n`);
      return 3;
    }
    throw error;
  }
  fs.mkdirSync(outputDir, { recursive: true });
  const written = [];
  const digests = [];
  const write = (name, bytes) => {
    const target = path.join(outputDir, name);
    // Never overwrite a previous recovery: the files are evidence of what this
    // run produced, and silently replacing them would hide a change.
    if (fs.existsSync(target)) {
      process.stdout.write(`refusing to overwrite ${target}\n`);
      return false;
    }
    fs.writeFileSync(target, bytes);
    written.push(target);
    digests.push(`${name}: ${bytes.length} byte(s), sha256 ${crypto.createHash('sha256').update(bytes).digest('hex')}`);
    return true;
  };
  if (result.vm) write('vm.luau', result.vm);
  if (result.data) write('data.bin', result.data);
  const guards = scanAntiTamper(source);
  const report = [
    `input: ${path.resolve(input)} (${Buffer.byteLength(source, 'utf8')} bytes)`,
    formatEnvelopeReport(result),
    '',
    formatAntiTamperReport(guards),
    '',
    'files written unmodified by the decoder:',
    ...written.map((file) => `  ${file}`),
    ...digests.map((line) => `  ${line}`),
  ].join('\n');
  write('report.txt', `${report}\n`);
  process.stdout.write(`${report}\n`);
  process.stdout.write(`LURAPH_MODE=${result.mode}\n`);
  process.stdout.write(`LURAPH_VM_BYTES=${result.vm ? result.vm.length : 0}\n`);
  process.stdout.write(`LURAPH_DATA_BYTES=${result.data ? result.data.length : 0}\n`);
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { main };
