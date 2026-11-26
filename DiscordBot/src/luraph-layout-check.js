'use strict';
// Syntax check only. Never evaluate or run the supplied source.
const Parser = require('tree-sitter');
const parser = new Parser();
parser.setLanguage(require('tree-sitter-luau'));
let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => { input += chunk; });
process.stdin.on('end', () => {
  try {
    const tree = parser.parse(input);
    if (!tree.rootNode.hasError) process.stdout.write('OK\n');
    else process.exitCode = 2;
  } catch { process.exitCode = 2; }
});
