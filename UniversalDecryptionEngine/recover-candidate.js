#!/usr/bin/env node
'use strict';
// Offline and explicitly candidate-only. Never executes Lua.
const fs = require('node:fs');
const path = require('node:path');
const { extractParameters, recoverCandidate } = require('./prometheus-candidate');
function readLimited(file, allowRawBytes = false) {
  const st = fs.statSync(file);
  if (!st.isFile() || !st.size || st.size > 8 * 1024 * 1024) throw new Error('invalid input size');
  const data = fs.readFileSync(file);
  if (data.length > 8 * 1024 * 1024 || data.includes(0)) throw new Error('invalid input');
  try { return { source: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data), encoding: 'utf8' }; }
  catch (error) { if (!allowRawBytes) throw error; return { source: data.toString('latin1'), encoding: 'latin1' }; }
}
try {
  const args = process.argv.slice(2);
  if (args.length !== 3) throw new Error('usage: node recover-candidate.js original.lua decompiled.lua candidate.lua');
  if (args.slice(0, 2).some(p => path.resolve(p) === path.resolve(args[2]))) throw new Error('output must be a new file');
  const original = readLimited(args[0]), decompiled = readLimited(args[1], true);
  const params = extractParameters(original.source);
  const result = recoverCandidate(decompiled.source, params, { sourceEncoding: decompiled.encoding });
  fs.writeFileSync(args[2], result.source, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
  process.stdout.write(JSON.stringify({ ...result.report, parameters: params }) + '\n');
} catch (e) { process.stderr.write(`Candidate recovery failed: ${e.message}\n`); process.exitCode = 1; }
