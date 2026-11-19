const OPERATORS = [
  "...", "..=", "//=", "<<=", ">>=", "+=", "-=", "*=", "/=", "%=", "^=",
  "&=", "|=", "==", "~=", "<=", ">=", "::", "..", "//", "<<", ">>",
];

function longBracketEnd(source, start) {
  if (source[start] !== "[") return null;
  let cursor = start + 1;
  while (source[cursor] === "=") cursor += 1;
  return source[cursor] === "[" ? { openEnd: cursor + 1, close: `]${"=".repeat(cursor - start - 1)}]` } : null;
}

function advanceLines(value, line) {
  let count = 0;
  for (const char of value) if (char === "\n") count += 1;
  return line + count;
}

export function tokenize(source) {
  const tokens = [];
  let index = 0;
  let line = 0;

  const push = (type, value, startLine, endLine = startLine) => {
    tokens.push({ type, value, line: startLine, endLine });
  };

  while (index < source.length) {
    const char = source[index];

    if (/\s/.test(char)) {
      if (char === "\n") line += 1;
      index += 1;
      continue;
    }

    const start = index;
    const startLine = line;

    if (source.startsWith("--", index)) {
      const bracket = longBracketEnd(source, index + 2);
      if (bracket) {
        const closeIndex = source.indexOf(bracket.close, bracket.openEnd);
        index = closeIndex < 0 ? source.length : closeIndex + bracket.close.length;
      } else {
        const newline = source.indexOf("\n", index);
        index = newline < 0 ? source.length : newline;
      }
      const value = source.slice(start, index);
      line = advanceLines(value, line);
      push("comment", value, startLine, line);
      continue;
    }

    if (char === "'" || char === '"') {
      const quote = char;
      index += 1;
      while (index < source.length) {
        if (source[index] === "\\") {
          index += Math.min(2, source.length - index);
          continue;
        }
        if (source[index] === quote) {
          index += 1;
          break;
        }
        index += 1;
      }
      const value = source.slice(start, index);
      line = advanceLines(value, line);
      push("string", value, startLine, line);
      continue;
    }

    const bracket = longBracketEnd(source, index);
    if (bracket) {
      const closeIndex = source.indexOf(bracket.close, bracket.openEnd);
      index = closeIndex < 0 ? source.length : closeIndex + bracket.close.length;
      const value = source.slice(start, index);
      line = advanceLines(value, line);
      push("string", value, startLine, line);
      continue;
    }

    if (/[A-Za-z_]/.test(char)) {
      index += 1;
      while (index < source.length && /[A-Za-z0-9_]/.test(source[index])) index += 1;
      push("identifier", source.slice(start, index), startLine);
      continue;
    }

    if (/\d/.test(char) || (char === "." && /\d/.test(source[index + 1] ?? ""))) {
      index += 1;
      while (index < source.length && /[A-Za-z0-9_.+-]/.test(source[index])) {
        if ((source[index] === "+" || source[index] === "-") && !/[eEpP]/.test(source[index - 1] ?? "")) break;
        index += 1;
      }
      push("number", source.slice(start, index), startLine);
      continue;
    }

    const operator = OPERATORS.find((candidate) => source.startsWith(candidate, index));
    if (operator) {
      index += operator.length;
      push("symbol", operator, startLine);
      continue;
    }

    index += 1;
    push("symbol", char, startLine);
  }

  return tokens;
}
