'use strict';

const fs = require('fs');
const { det } = require('./Utils/io');
const { deobf } = require('./deobf');

function emit(value) {
  process.stdout.write(JSON.stringify(value) + '\n');
}

function main() {
  const input = process.argv[2];
  if (!input) {
    emit({ status: 'error', error: 'missing input path' });
    return;
  }

  let source;
  try {
    source = fs.readFileSync(input, 'utf8');
  } catch (error) {
    emit({ status: 'error', error: `cannot read input: ${error.message}` });
    return;
  }

  const detection = det(source);
  if (!detection.matched) {
    emit({
      status: detection.candidate ? 'candidate' : 'not_luaobfuscator',
      detection,
    });
    return;
  }

  try {
    const result = deobf(source, { log: false });
    const lua = result && (result.reconstructed || result.lua);
    if (typeof lua !== 'string' || !lua.trim()) {
      throw new Error('backend returned empty output');
    }
    emit({ status: 'ok', family: detection.family, lua });
  } catch (error) {
    emit({ status: 'error', family: detection.family, error: error.message });
  }
}

main();
