'use strict';

// Compare syntax tokens only; neither input is executed.
function sameLuauTokens(before, after) {
  try {
    const Parser = require('tree-sitter');
    const parser = new Parser(); parser.setLanguage(require('tree-sitter-luau'));
    const a = parser.parse(before).rootNode, b = parser.parse(after).rootNode;
    if (a.hasError || b.hasError) return false;
    function* tokens(root) {
      const stack = [root];
      while (stack.length) {
        const node = stack.pop();
        if (!node.childCount) yield [node.type, node.text];
        else for (let i = node.childCount - 1; i >= 0; i--) stack.push(node.child(i));
      }
    }
    const left = tokens(a), right = tokens(b);
    for (;;) {
      const x = left.next(), y = right.next();
      if (x.done || y.done) return x.done === y.done;
      if (x.value[0] !== y.value[0] || x.value[1] !== y.value[1]) return false;
    }
  } catch { return false; }
}


if (require.main === module) {
  try {
    const fs = require('node:fs');
    if (!sameLuauTokens(fs.readFileSync(process.argv[2], 'utf8'), fs.readFileSync(process.argv[3], 'utf8'))) process.exitCode = 1;
  } catch { process.exitCode = 1; }
}
module.exports = { sameLuauTokens };
