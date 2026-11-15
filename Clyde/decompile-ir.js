#!/usr/bin/env node
'use strict';
const fs = require('fs');
const { decompile } = require('./decompiler.js');

const args = process.argv.slice(2);
if (args.length !== 3 || args[1] !== '-o') {
  console.error('usage: node decompile-ir.js <decoded-v2.json> -o <out.luau>');
  process.exit(2);
}
try {
  const stat = fs.statSync(args[0]);
  if (!stat.isFile() || stat.size > 8 * 1024 * 1024) throw new Error('input must be a file no larger than 8 MiB');
  const result = decompile(JSON.parse(fs.readFileSync(args[0], 'utf8')));
  if (!result.success) {
    console.error(`decompile failed [${result.stage}]: ${result.reason}`);
    process.exit(1);
  }
  fs.writeFileSync(args[2], result.output + '\n');
  console.log(`wrote ${args[2]}`);
} catch (error) {
  console.error('decompile failed: ' + error.message);
  process.exit(1);
}
