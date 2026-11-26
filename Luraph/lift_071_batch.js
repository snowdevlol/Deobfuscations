'use strict';
// Internal bridge for lift_071.py; never evaluates the VM or lifted fragments.
const fs = require('fs');
const {liftInstructionBatch} = require('../DiscordBot/src/luraph-dispatch-static');
try {
  const request = JSON.parse(fs.readFileSync(0, 'utf8'));
  const vm = Buffer.from(request.vm, 'base64').toString('utf8');
  process.stdout.write(JSON.stringify(liftInstructionBatch(vm, request.instructions)));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
