#!/usr/bin/env node
'use strict';
const {runExfuscatorEnv} = require('./index');
const args = process.argv.slice(2);
let exploreEvents = false, compat = false;
while (args[0]?.startsWith('--')) {
  const flag = args.shift();
  if (flag === '--explore' && !exploreEvents) exploreEvents = true;
  else if (flag === '--compat' && !compat) compat = true;
  else { console.error('Invalid or repeated option: ' + flag); process.exit(2); }
}
if (args.length !== 2 || !/\.(?:lua|luau)$/i.test(args[1])) {
  console.error('usage: node ExFuscatorEnv/run.js [--compat] [--explore] <input.lua> <new-output.luau>');
  process.exit(2);
}
runExfuscatorEnv(args[0], args[1], {exploreEvents, compat}).then(result => {
  console.error(`ExFuscator Env: ${result.size} bytes; simulated partial trace; status=${result.diagnostic.status}; taskErrors=${result.diagnostic.taskErrors}; syntheticRuns=${result.exploration.completed}/${result.exploration.attempted}; registrations=${result.exploration.candidates}`);
}).catch(error => { console.error(`ExFuscator Env failed: ${error.code || 'EXF_ENV_FAILED'}`); process.exitCode = 1; });
