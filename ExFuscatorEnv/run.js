#!/usr/bin/env node
'use strict';
const {runExfuscatorEnv} = require('./index');
const args = process.argv.slice(2);
const exploreEvents = args[0] === '--explore';
if (exploreEvents) args.shift();
if (args.length !== 2 || !/\.(?:lua|luau)$/i.test(args[1])) {
  console.error('usage: node ExFuscatorEnv/run.js [--explore] <input.lua> <new-output.luau>');
  process.exit(2);
}
runExfuscatorEnv(args[0], args[1], {exploreEvents}).then(result => {
  console.error(`ExFuscator Env: ${result.size} bytes; simulated partial trace; status=${result.diagnostic.status}; taskErrors=${result.diagnostic.taskErrors}; syntheticRuns=${result.exploration.completed}/${result.exploration.attempted}; registrations=${result.exploration.candidates}`);
}).catch(error => { console.error(`ExFuscator Env failed: ${error.code || 'EXF_ENV_FAILED'}`); process.exitCode = 1; });
