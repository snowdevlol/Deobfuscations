'use strict';
// Conservatively associate a runtime function with source only when the parser
// found exactly one function on its definition line. No target rewriting.
const path = require('node:path');
const { Worker, isMainThread, workerData, parentPort } = require('node:worker_threads');
const SEARCH = [__dirname, process.cwd(), path.resolve(__dirname, '../DiscordBot'), '/app'];
function collectCallbackSources(source) {
  try {
    const Parser = require(require.resolve('tree-sitter', { paths: SEARCH }));
    const grammar = require(require.resolve('tree-sitter-luau', { paths: SEARCH }));
    const parser = new Parser(); parser.setLanguage(grammar);
    const tree = parser.parse(source);
    if (tree.rootNode.hasError) return [];
    const byLine = new Map();
    const stack = [tree.rootNode]; let visited = 0, totalBytes = 0;
    while (stack.length) {
      const node = stack.pop();
      if (++visited > 250000) return [];
      if (node.type === 'function_definition' || node.type === 'function_declaration') {
        const line = node.startPosition.row + 1;
        const text = node.text;
        totalBytes += Buffer.byteLength(text);
        // Refuse ambiguous lines and boundedly drop oversized sources.
        if (byLine.has(line)) byLine.set(line, null);
        else byLine.set(line, Buffer.byteLength(text) <= 16384 && totalBytes <= 512 * 1024 ? text : null);
      }
      for (let i = node.namedChildCount - 1; i >= 0; i--) stack.push(node.namedChild(i));
    }
    return [...byLine].filter(([, text]) => text !== null);
  } catch { return []; }
}
function luaLongString(text) {
  let equals = '=';
  while (text.includes(`]${equals}]`)) equals += '=';
  return `[${equals}[${text}]${equals}]`;
}
function callbackTable(source) {
  return `{${collectCallbackSources(source).map(([line, text]) => `[${line}]=${luaLongString(text)}`).join(',')}}`;
}
function callbackTableAsync(source, timeoutMs = 3000) {
  return new Promise(resolve => {
    const worker = new Worker(__filename, { workerData: { kind: 'callback-map', source }, resourceLimits: { maxOldGenerationSizeMb: 128, stackSizeMb: 4 } });
    let done = false;
    const finish = value => { if (done) return; done = true; clearTimeout(timer); worker.terminate(); resolve(value); };
    const timer = setTimeout(() => finish('{}'), timeoutMs);
    worker.on('message', value => finish(typeof value === 'string' ? value : '{}'));
    worker.on('error', () => finish('{}'));
    worker.on('exit', () => finish('{}'));
  });
}
if (!isMainThread && workerData?.kind === 'callback-map') parentPort.postMessage(callbackTable(workerData.source));
module.exports = { collectCallbackSources, callbackTable, callbackTableAsync, luaLongString };
