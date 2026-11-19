import { tokenize } from "./lexer.js";

const KEYWORDS = new Set([
  "and", "break", "continue", "do", "else", "elseif", "end", "export", "false",
  "for", "function", "if", "in", "local", "nil", "not", "or", "repeat",
  "return", "then", "true", "type", "until", "while",
]);

export function inspectSource(source, fileName = "input.luau") {
  const tokens = tokenize(source);
  const identifiers = new Map();
  const calls = new Map();

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.type !== "identifier" || KEYWORDS.has(token.value)) continue;

    identifiers.set(token.value, (identifiers.get(token.value) ?? 0) + 1);

    const next = tokens[index + 1];
    if (next?.value !== "(") continue;

    const previous = tokens[index - 1];
    const name = previous && (previous.value === "." || previous.value === ":")
      ? `${tokens[index - 2]?.value ?? ""}${previous.value}${token.value}`
      : token.value;
    calls.set(name, (calls.get(name) ?? 0) + 1);
  }

  const sortedCounts = (map) => Object.fromEntries(
    [...map.entries()].sort(([left], [right]) => left.localeCompare(right)),
  );

  return {
    file: fileName,
    note: "Static lexical inventory only; names and call targets are not inferred or recovered.",
    sourceLines: source.split(/\r\n|\r|\n/).length,
    tokenCount: tokens.length,
    identifierOccurrences: [...identifiers.values()].reduce((sum, count) => sum + count, 0),
    identifiers: sortedCounts(identifiers),
    calls: sortedCounts(calls),
  };
}
