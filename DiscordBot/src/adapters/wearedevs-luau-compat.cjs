'use strict';

function maskNonCode(source) {
  const chars = source.split('');
  let state = 'code';
  let close = '';
  let i = 0;
  const blank = (index) => {
    if (chars[index] !== '\n' && chars[index] !== '\r') chars[index] = ' ';
  };

  while (i < source.length) {
    const char = source[i];
    const next = source[i + 1];

    if (state === 'line-comment') {
      if (char === '\n' || char === '\r') state = 'code';
      else blank(i);
      i++;
      continue;
    }
    if (state === 'quoted-string') {
      blank(i);
      if (char === '\\') {
        if (i + 1 < source.length) blank(i + 1);
        i += 2;
        continue;
      }
      if (char === close) state = 'code';
      i++;
      continue;
    }
    if (state === 'long-string' || state === 'long-comment') {
      if (source.startsWith(close, i)) {
        for (let j = 0; j < close.length; j++) blank(i + j);
        i += close.length;
        state = 'code';
        close = '';
      } else {
        blank(i++);
      }
      continue;
    }

    if (char === '-' && next === '-') {
      const opener = source.slice(i + 2).match(/^\[(=*)\[/);
      if (opener) {
        const start = i + 2;
        for (let j = i; j < start + opener[0].length; j++) blank(j);
        close = `]${opener[1]}]`;
        i = start + opener[0].length;
        state = 'long-comment';
      } else {
        blank(i++);
        blank(i++);
        state = 'line-comment';
      }
      continue;
    }
    if (char === '"' || char === "'") {
      blank(i++);
      close = char;
      state = 'quoted-string';
      continue;
    }
    const longString = source.slice(i).match(/^\[(=*)\[/);
    if (longString) {
      for (let j = i; j < i + longString[0].length; j++) blank(j);
      close = `]${longString[1]}]`;
      i += longString[0].length;
      state = 'long-string';
      continue;
    }
    i++;
  }
  return chars.join('');
}

function rewriteReturnOnlyGotos(source) {
  if (typeof source !== 'string' || !source.includes('goto') || !source.includes('::')) return source;

  const sourceLines = source.split(/\r?\n/);
  const codeLines = maskNonCode(source).split(/\r?\n/);
  const labels = new Map();
  const labelLines = new Set();
  const gotos = new Map();

  for (let index = 0; index < codeLines.length; index++) {
    const label = codeLines[index].match(/^\s*::([A-Za-z_][A-Za-z0-9_]*)::\s*$/);
    if (label) {
      if (labels.has(label[1])) return source;
      labelLines.add(index);
      let targetLine = index + 1;
      while (targetLine < codeLines.length && !codeLines[targetLine].trim()) targetLine++;
      while (targetLine < codeLines.length && /^\s*::[A-Za-z_][A-Za-z0-9_]*::\s*$/.test(codeLines[targetLine])) {
        targetLine++;
        while (targetLine < codeLines.length && !codeLines[targetLine].trim()) targetLine++;
      }
      if (targetLine >= codeLines.length || !/^\s*return\b/.test(codeLines[targetLine])) return source;
      labels.set(label[1], sourceLines[targetLine].trim());
      continue;
    }

    const jump = codeLines[index].match(/^(\s*)goto\s+([A-Za-z_][A-Za-z0-9_]*)\s*;?\s*$/);
    if (jump) {
      if (gotos.has(index)) return source;
      gotos.set(index, { indent: jump[1], label: jump[2] });
    }
  }

  if (!labels.size || !gotos.size) return source;
  for (const { label } of gotos.values()) if (!labels.has(label)) return source;

  const rewritten = sourceLines.map((line, index) => {
    if (labelLines.has(index)) return null;
    const jump = gotos.get(index);
    return jump ? `${jump.indent}${labels.get(jump.label)}` : line;
  }).filter((line) => line !== null).join('\n');

  // Fail closed if any actual label or goto remains after the rewrite.
  const remaining = maskNonCode(rewritten).split(/\r?\n/);
  if (remaining.some((line) => /^\s*(?:goto\s+[A-Za-z_][A-Za-z0-9_]*|::[A-Za-z_][A-Za-z0-9_]*::)\s*;?\s*$/.test(line))) return source;
  return rewritten;
}

module.exports = { maskNonCode, rewriteReturnOnlyGotos };
