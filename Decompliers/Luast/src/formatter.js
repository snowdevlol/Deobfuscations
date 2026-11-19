import { tokenize } from "./lexer.js";

const OPENERS = new Set(["function", "then", "do", "repeat"]);
const CLOSERS = new Set(["end", "until"]);
const BRANCHES = new Set(["else", "elseif"]);

/**
 * Re-indents existing physical lines only. It deliberately does not split,
 * remove, evaluate, or rewrite source tokens.
 */
export function formatSource(source, indentSize = 2) {
  if (!Number.isInteger(indentSize) || indentSize < 1 || indentSize > 8) {
    throw new Error("Indent size must be an integer from 1 to 8.");
  }

  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const tokens = tokenize(source);
  const byLine = new Map();
  const protectedLines = new Set();

  for (const token of tokens) {
    if (!byLine.has(token.line)) byLine.set(token.line, []);
    byLine.get(token.line).push(token);
    if (token.endLine > token.line) {
      for (let current = token.line + 1; current <= token.endLine; current += 1) {
        protectedLines.add(current);
      }
    }
  }

  let depth = 0;
  const result = lines.map((line, lineNumber) => {
    if (line.trim() === "" || protectedLines.has(lineNumber)) return line;

    const lineTokens = (byLine.get(lineNumber) ?? []).filter((token) => token.type !== "comment");
    if (lineTokens.length === 0) return line;

    const first = lineTokens[0];
    let skipFirstCloser = false;

    if (CLOSERS.has(first.value)) {
      depth = Math.max(0, depth - 1);
      skipFirstCloser = true;
    } else if (BRANCHES.has(first.value)) {
      depth = Math.max(0, depth - 1);
      if (first.value === "else") depth += 1;
      skipFirstCloser = true;
    }

    const output = `${" ".repeat(depth * indentSize)}${line.trimStart()}`;
    let skipped = false;

    for (const token of lineTokens) {
      if (skipFirstCloser && !skipped && token === first) {
        skipped = true;
        continue;
      }

      if (token.value === "end" || token.value === "until") {
        depth = Math.max(0, depth - 1);
      } else if (token.value === "else") {
        depth = Math.max(0, depth - 1) + 1;
      } else if (OPENERS.has(token.value)) {
        depth += 1;
      }
    }

    return output;
  });

  return result.join("\n");
}
