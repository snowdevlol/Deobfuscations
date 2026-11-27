#!/usr/bin/env node
'use strict';
const {runExfuscatorEnv} = require('./index');
const args = process.argv.slice(2);
if (args.length !== 2 || !/\.(?:lua|luau)$/i.test(args[1])) {
  console.error('usage: node ExFuscatorEnv/run.js <input.lua> <new-output.luau>');
  process.exit(2);
}
runExfuscatorEnv(args[0], args[1]).then(result => {
  console.error(`ExFuscator Env: ${result.size} bytes; simulated partial trace; status=${result.diagnostic.status}; taskErrors=${result.diagnostic.taskErrors}`);
}).catch(error => { console.error(`ExFuscator Env failed: ${error.code || 'EXF_ENV_FAILED'}`); process.exitCode = 1; });
