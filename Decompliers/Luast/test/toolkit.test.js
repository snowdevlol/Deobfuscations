import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { tokenize } from "../src/lexer.js";
import { formatSource } from "../src/formatter.js";
import { inspectSource } from "../src/report.js";

test("formatter adjusts indentation but preserves token sequence", () => {
  const source = [
    "local function greet(name)",
    "print('hello', name)",
    "end",
  ].join("\n");
  const formatted = formatSource(source);
  assert.equal(formatted, [
    "local function greet(name)",
    "  print('hello', name)",
    "end",
  ].join("\n"));
  assert.deepEqual(tokenize(formatted).map((token) => token.value), tokenize(source).map((token) => token.value));
});

test("lexer does not treat keywords inside strings or comments as blocks", () => {
  const source = [
    "local text = 'end then function'",
    "-- end do repeat",
    "local value = 1",
  ].join("\n");
  assert.equal(formatSource(source), source);
});

test("report lists observed identifiers and calls without renaming", () => {
  const report = inspectSource("local x = math.floor(2); print(x)");
  assert.equal(report.identifiers.x, 2);
  assert.equal(report.calls["math.floor"], 1);
  assert.equal(report.calls.print, 1);
  assert.match(report.note, /not inferred or recovered/);
});

test("multiline strings are kept intact", () => {
  const source = "local x = [=[\n  end\nvalue\n]=]\nprint(x)";
  const formatted = formatSource(source);
  assert.equal(formatted, source);
});

test("standalone decompiler reconstructs a bounded synthetic dispatcher", () => {
  const require = createRequire(import.meta.url);
  const { transform } = require("../src/decompiler.cjs");
  const source = "local Arena1 = 0\nwhile true do\n Arena1 += 10\n if Arena1 == 10 then print('synthetic'); Arena1 = 1 else break end\nend";
  const result = transform(source);
  assert.equal(result.loops, 1);
  assert.doesNotMatch(result.source, /while true/);
});
