'use strict';

// What a lifted path is made of.
//
// A report that says "79 statements lifted" invites the reading that the
// protected program was recovered. It was not: in this family the file holds the
// wrapper's own machinery — the string decoders and the gate that decides whether
// to call the service — and the program itself is delivered elsewhere. This pass
// counts what the path actually contains, so the report can say which of the two
// it produced instead of leaving the reader to guess:
//
//   * decoder(s): statements inside a `name = function(...)` body — the wrapper's
//     own string/array decoders;
//   * top-level: bindings (`X[14] = getfenv()`), decoded literals, and the gate's
//     own steps;
//   * program: statements that would belong to a protected body. A path that never
//     decoded a body has none, and the count says zero rather than nothing.
function compositionOf(pathText) {
  const text = String(pathText == null ? '' : pathText);
  const lines = text.split('\n').filter(line => line.trim() && !/^\s*--/.test(line));
  const topLevel = lines.filter(line => !/^\s/.test(line));
  const inside = lines.filter(line => /^\s/.test(line));
  const functions = [];
  for (const line of topLevel) {
    const found = /^\s*([A-Za-z_]\w*)\s*=\s*function\s*\(([^)]*)\)/.exec(line);
    if (found) functions.push({ name: found[1], params: found[2].trim() });
  }
  // A statement that only binds a global or a cell to something the environment
  // already has is a binding, not logic.
  const bindings = topLevel.filter(line => /^\s*(?:X\[\d+\]|[A-Za-z_]\w*)\s*=\s*(?:getfenv|setfenv|getgenv|string|table|math|bit32|game|workspace|print|warn|require|loadstring)\b[^;]*;?\s*$/.test(line));
  const stringWrites = topLevel.filter(line => /^\s*X\[\d+\]\s*=\s*"/.test(line));
  const calls = topLevel.filter(line => /[A-Za-z_]\w*\s*\(/.test(line));

  return {
    statements: lines.length,
    topLevel: topLevel.length,
    insideFunctions: inside.length,
    functions,
    bindings: bindings.length,
    stringWrites: stringWrites.length,
    calls: calls.length,
  };
}

// The sentence the report prints. It never claims a body was recovered: the
// caller passes what the run actually saw, and the wording follows from that.
function describeComposition(composition, options = {}) {
  const bodySeen = options.bodySeen === true;
  const decoderShare = composition.statements
    ? Math.round((composition.insideFunctions / composition.statements) * 100)
    : 0;
  const parts = [
    `${composition.statements} statement(s)`,
    `${composition.functions.length} decoder(s) holding ${composition.insideFunctions} of them (${decoderShare}%)`,
    `${composition.topLevel} top-level (${composition.bindings} binding(s), ${composition.stringWrites} decoded literal(s), the gate's own steps)`,
  ];
  const verdict = bodySeen
    ? 'a protected body was decoded in this run and its statements are part of the path'
    : 'the protected program is not in this file: what is here is the wrapper\'s decoder engine and the gate it ran';
  return {
    line: `composition: ${parts.join('; ')}`,
    verdict,
    decoderShare,
  };
}

module.exports = { compositionOf, describeComposition };
