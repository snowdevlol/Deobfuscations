'use strict';
// Clean only recorder-generated, standalone proxy-read comments. Never rewrite
// calls, literals, warnings, the execution barrier, or synthetic scenario labels.
const {parseLuau} = require('./luau-syntax');

function cleanGoofyObservation(source) {
  const parsed = parseLuau(source);
  if (!parsed.ok) return {source, removed:0, status:'skipped'};
  const lines = new Set();
  const stack = [parsed.tree.rootNode];
  while (stack.length) {
    const node = stack.pop();
    if (node.type === 'comment' && node.startPosition.row === node.endPosition.row &&
        node.startPosition.column === 0 && node.text.startsWith('-- Environment logger: simulated proxy read ')) {
      lines.add(node.startPosition.row);
    }
    for (const child of node.namedChildren) stack.push(child);
  }
  if (!lines.size) return {source, removed:0, status:'completed'};
  const cleaned = source.split('\n').filter((_, index) => !lines.has(index)).join('\n');
  if (!parseLuau(cleaned).ok) return {source, removed:0, status:'skipped'};
  return {source:cleaned, removed:lines.size, status:'completed'};
}
module.exports = {cleanGoofyObservation};
