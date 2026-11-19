'use strict';
const fs = require('node:fs');
try {
  const { scan } = require('./scan');
  const [input, output] = process.argv.slice(2);
  const data = fs.readFileSync(input);
  if (data.length > 8 * 1024 * 1024 || data.includes(0)) throw new Error('input');
  const source = new TextDecoder('utf-8', { fatal: true }).decode(data);
  const result = scan(source);
  if (result.source !== source) fs.writeFileSync(output, result.source, { mode: 0o600, flag: 'wx' });
  process.stdout.write(JSON.stringify({ ...result.report, changed: result.source !== source }));
} catch { process.exitCode = 1; }
