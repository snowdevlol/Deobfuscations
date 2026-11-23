#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const {dump} = require('./legacy');
if (process.argv.length !== 3) {
  console.error('Usage: node Luraph/ConstantDumper/cli.js <input.lua>');
  process.exitCode = 2;
} else {
  try {
    const fd = fs.openSync(process.argv[2], 'r');
    let source;
    try {
      if (!fs.fstatSync(fd).isFile()) throw new Error('Input must be a regular file');
      const data = Buffer.alloc(2 * 1024 * 1024 + 1);
      let size = 0, n;
      while (size < data.length && (n = fs.readSync(fd, data, size, data.length - size, null)) > 0) size += n;
      if (size === data.length) throw new Error('Input exceeds the size limit');
      source = data.subarray(0,size);
    } finally { fs.closeSync(fd); }
    const result = dump(source);
    console.log(JSON.stringify({notice:'Static constant-pool dump, not recovered source; completeness is not established.', ...result}, null, 2));
  } catch (error) {
    // Never print input-controlled paths, source, or parser details.
    console.error(error.code === 'LURAPH_UNSUPPORTED' ? 'Unsupported or invalid Luraph wrapper/payload.' : 'Could not read or process input.');
    process.exitCode = 1;
  }
}
