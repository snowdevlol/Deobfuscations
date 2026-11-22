import luaparse from "luaparse";

const DECOMPILER_TEMP = /^(?:L|A)\d+_\d+$/;
const SIMPLE_TEMP = /^v(\d+)$/;
const TEMP_REGISTER = /^(?:L|A)\d+_\d+$/;
const LUA_LITERAL = /^(?:nil|true|false|-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')$/;

function collapseLiteralTables(source) {
  const lines = source.split("\n");
  const edits = [];
  const localNames = new Set();
  const identifierCounts = new Map();
  try {
    visit(parse(source), node => {
      if (node.type === "Identifier") identifierCounts.set(node.name, (identifierCounts.get(node.name) ?? 0) + 1);
      if (node.type === "LocalStatement") for (const id of node.variables) localNames.add(id.name);
      if (node.type === "FunctionDeclaration") for (const id of node.parameters) if (id.type === "Identifier") localNames.add(id.name);
      if (node.type === "ForNumericStatement") localNames.add(node.variable.name);
      if (node.type === "ForGenericStatement") for (const id of node.variables) localNames.add(id.name);
    });
  } catch {
    return source;
  }
  for (let start = 0; start < lines.length; start += 1) {
    const header = /^\s*((?:(?:L|A)\d+_\d+|v\d+|tableValue\d*))\s*=\s*\{\s*\}\s*$/.exec(lines[start]);
    if (!header || !localNames.has(header[1])) continue;
    const table = header[1];
    const values = new Map();
    const removable = [];
    let duplicateIndex = false;
    let end = start + 1;
    for (; end < lines.length; end += 1) {
      const store = new RegExp(`^\\s*${escapeRegExp(table)}\\[(\\d+)\\]\\s*=\\s*(.+?)\\s*$`).exec(lines[end]);
      const valueIsSafe = store && (LUA_LITERAL.test(store[2]) || (localNames.has(store[2]) && /^[A-Za-z_][A-Za-z0-9_]*$/.test(store[2])));
      if (valueIsSafe) {
        const index = Number(store[1]);
        if (values.has(index)) { duplicateIndex = true; break; }
        values.set(index, store[2]);
        continue;
      }
      const assignment = /^\s*((?:L|A)\d+_\d+)\s*=\s*(.+?)\s*$/.exec(lines[end]);
      if (assignment && TEMP_REGISTER.test(assignment[1]) && LUA_LITERAL.test(assignment[2])) {
        removable.push({ index: end, name: assignment[1], value: assignment[2] });
        continue;
      }
      break;
    }
    if (duplicateIndex || values.size < 2) continue;
    const indexes = [...values.keys()].sort((left, right) => left - right);
    if (indexes[0] !== 1 || indexes.some((value, index) => value !== index + 1)) continue;
    const safeRemovals = new Set();
    for (const item of removable) {
      const tableReads = [...values.values()].filter(value => value === item.name).length;
      if (tableReads > 0 && identifierCounts.get(item.name) === tableReads + 2) {
        for (const [index, value] of values) if (value === item.name) values.set(index, item.value);
        safeRemovals.add(item.index);
        continue;
      }
      let safe = ![...values.values()].some(value => value === item.name);
      for (let index = item.index + 1; safe && index < lines.length; index += 1) {
        if (new RegExp(`\\b${escapeRegExp(item.name)}\\s*=`).test(lines[index])) break;
        if (new RegExp(`\\b${escapeRegExp(item.name)}\\b`).test(lines[index])) {
          safe = false;
          break;
        }
      }
      if (safe) safeRemovals.add(item.index);
    }
    edits.push({ start, end, literal: indexes.map(index => values.get(index)).join(", "), safeRemovals });
    start = end - 1;
  }
  if (edits.length === 0) return source;
  const byStart = new Map(edits.map(edit => [edit.start, edit]));
  const removed = new Set(edits.flatMap(edit => [...edit.safeRemovals]));
  const output = [];
  for (let index = 0; index < lines.length;) {
    if (removed.has(index)) { index += 1; continue; }
    const edit = byStart.get(index);
    if (!edit) { output.push(lines[index]); index += 1; continue; }
    output.push(`${lines[index].replace(/\{\s*\}\s*$/, `{ ${edit.literal} }`)}`);
    index = edit.end;
  }
  return output.join("\n");
}

function removeSelfAssignments(source) {
  return source.split("\n").filter(line => !/^\s*((?:L|A)\d+_\d+)\s*=\s*\1\s*$/.test(line)).join("\n");
}

function visit(node, callback, parent = null) {
  if (!node || typeof node !== "object") return;
  callback(node, parent);
  for (const [key, value] of Object.entries(node)) {
    if (key === "loc" || key === "range") continue;
    if (Array.isArray(value)) {
      for (const child of value) visit(child, callback, node);
    } else {
      visit(value, callback, node);
    }
  }
}

function isPropertyIdentifier(node, parent) {
  return (
    parent?.type === "MemberExpression" && parent.identifier === node
  ) || (
    parent?.type === "TableKeyString" && parent.key === node
  );
}

function parse(source) {
  return luaparse.parse(source, {
    luaVersion: "5.2",
    ranges: true,
    comments: true,
    encodingMode: "x-user-defined"
  });
}

function replaceIdentifiers(source, replacements) {
  if (replacements.size === 0) return source;
  let ast;
  try {
    ast = parse(source);
  } catch {
    return source;
  }
  const edits = [];
  visit(ast, (node, parent) => {
    if (node.type !== "Identifier" || isPropertyIdentifier(node, parent)) return;
    const value = replacements.get(node.name);
    if (value) edits.push({ start: node.range[0], end: node.range[1], value });
  });
  let output = source;
  for (const edit of edits.sort((left, right) => right.start - left.start)) {
    output = output.slice(0, edit.start) + edit.value + output.slice(edit.end);
  }
  return output;
}

function inferReadableNames(source) {
  const candidates = new Map();
  const used = new Set(source.match(/\b[A-Za-z_][A-Za-z0-9_]*\b/g) ?? []);
  const patterns = [
    [/^\s*(?:local\s+)?(v\d+)\s*=\s*game\s*:\s*GetService\s*\(\s*["']([A-Za-z_][A-Za-z0-9_]*)["']\s*\)/, value => `${value}Service`],
    [/^\s*(?:local\s+)?(v\d+)\s*=\s*Instance\s*\.\s*new\s*\(\s*["']([A-Za-z_][A-Za-z0-9_]*)["']\s*\)/, value => `${value.toLowerCase()}Instance`],
    [/^\s*(?:local\s+)?(v\d+)\s*=\s*function\b/, () => "callback"],
    [/^\s*(?:local\s+)?(v\d+)\s*=\s*\{[^}]*\}/, () => "tableValue"],
    [/^\s*(?:local\s+)?(v\d+)\s*=\s*require\s*\(/, () => "module"],
    [/^\s*function\s+(v\d+)\s*\(/, () => "callback"],
    [/^\s*(?:local\s+)?(v\d+)\s*=\s*game\.Players\.LocalPlayer\b/, () => "localPlayer"],
  ];
  for (const line of source.split("\n")) {
    for (const [pattern, makeName] of patterns) {
      const match = pattern.exec(line);
      if (!match || candidates.has(match[1])) continue;
      const base = makeName(match[2]);
      let name = base;
      let suffix = 2;
      while (used.has(name) || [...candidates.values()].includes(name)) {
        name = `${base}${suffix}`;
        suffix += 1;
      }
      candidates.set(match[1], name);
      used.add(name);
      break;
    }
  }
  return replaceIdentifiers(source, candidates);
}

function stripComments(source) {
  let ast;
  try {
    ast = parse(source);
  } catch {
    return source;
  }
  let output = source;
  for (const comment of [...(ast.comments ?? [])].sort((left, right) => right.range[0] - left.range[0])) {
    const text = source.slice(comment.range[0], comment.range[1]);
    const blank = text.replace(/[^\r\n]/g, " ");
    output = output.slice(0, comment.range[0]) + blank + output.slice(comment.range[1]);
  }
  return output;
}

function removeRedundantGotos(source) {
  const lines = source.split("\n");
  const gotoCounts = new Map();
  try {
    const ast = parse(source);
    visit(ast, node => {
      if (node.type !== "GotoStatement") return;
      const label = typeof node.label === "string" ? node.label : node.label?.name;
      if (label) gotoCounts.set(label, (gotoCounts.get(label) ?? 0) + 1);
    });
  } catch {
    return source;
  }
  const output = [];
  for (let index = 0; index < lines.length; index += 1) {
    const jump = /^\s*goto\s+([A-Za-z_][A-Za-z0-9_]*)\s*$/.exec(lines[index]);
    const nextLabel = /^\s*::([A-Za-z_][A-Za-z0-9_]*)::\s*$/.exec(lines[index + 1] ?? "");
    if (jump && nextLabel && jump[1] === nextLabel[1] && gotoCounts.get(jump[1]) === 1) {
      index += 1;
      continue;
    }
    const label = /^\s*::([A-Za-z_][A-Za-z0-9_]*)::\s*$/.exec(lines[index]);
    if (label && !gotoCounts.has(label[1])) continue;
    output.push(lines[index]);
  }
  return output.join("\n");
}

function renameDecompilerTemporaries(source) {
  let ast;
  try {
    ast = parse(source);
  } catch {
    return source;
  }

  const reserved = new Set();
  const occurrences = [];
  const firstPosition = new Map();

  visit(ast, (node, parent) => {
    if (node.type !== "Identifier" || isPropertyIdentifier(node, parent)) return;

    if (DECOMPILER_TEMP.test(node.name)) {
      occurrences.push(node);
      if (!firstPosition.has(node.name)) firstPosition.set(node.name, node.range[0]);
      return;
    }

    const match = SIMPLE_TEMP.exec(node.name);
    if (match) reserved.add(Number(match[1]));
  });

  const orderedNames = [...firstPosition]
    .sort((left, right) => left[1] - right[1])
    .map(([name]) => name);

  const names = new Map();
  let index = 1;
  for (const name of orderedNames) {
    while (reserved.has(index)) index += 1;
    names.set(name, `v${index}`);
    reserved.add(index);
    index += 1;
  }

  const replacements = occurrences
    .map((node) => ({
      start: node.range[0],
      end: node.range[1],
      value: names.get(node.name)
    }))
    .sort((left, right) => right.start - left.start);

  let output = source;
  for (const replacement of replacements) {
    output = output.slice(0, replacement.start) +
      replacement.value +
      output.slice(replacement.end);
  }
  return output;
}

function foldAccessChains(source) {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const output = [];
  const assignment = /^(\s*)(v\d+)\s*=\s*(.+?)\s*$/;

  for (const line of lines) {
    const current = assignment.exec(line);
    const previous = output.length > 0 ? assignment.exec(output.at(-1)) : null;

    if (current && previous && current[1] === previous[1] && current[2] === previous[2]) {
      const variable = current[2];
      const right = current[3];
      if (right.startsWith(`${variable}.`) || right.startsWith(`${variable}[`)) {
        const suffix = right.slice(variable.length);
        output[output.length - 1] = `${previous[1]}${variable} = ${previous[3]}${suffix}`;
        continue;
      }
    }

    output.push(line);
  }

  return output.join("\n");
}


function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isDeadAfter(lines, startIndex, variable) {
  const name = escapeRegExp(variable);
  const use = new RegExp(`\\b${name}\\b`);
  const assignment = new RegExp(`^\\s*${name}\\s*=`);

  for (let index = startIndex; index < lines.length; index += 1) {
    const line = lines[index];
    if (assignment.test(line)) return true;
    if (use.test(line)) return false;
  }
  return true;
}

function foldMethodCalls(source) {
  const lines = source.split("\n");
  const assignment = /^(\s*)(v\d+)\s*=\s*(.+?)\s*$/;
  const output = [];

  for (let index = 0; index < lines.length; index += 1) {
    const base = assignment.exec(lines[index]);
    const receiver = assignment.exec(lines[index + 1] ?? "");
    const method = assignment.exec(lines[index + 2] ?? "");

    if (!base || !receiver || !method || base[1] !== receiver[1] || base[1] !== method[1]) {
      output.push(lines[index]);
      continue;
    }

    const target = base[2];
    const self = receiver[2];
    if (receiver[3] !== target || method[2] !== target) {
      output.push(lines[index]);
      continue;
    }

    const methodMatch = new RegExp(`^${escapeRegExp(target)}\\.([A-Za-z_][A-Za-z0-9_]*)$`).exec(method[3]);
    if (!methodMatch) {
      output.push(lines[index]);
      continue;
    }

    const args = [];
    let cursor = index + 3;
    while (cursor < lines.length) {
      const candidate = assignment.exec(lines[cursor]);
      if (!candidate || candidate[1] !== base[1] || candidate[2] === target || candidate[2] === self) break;
      args.push({ variable: candidate[2], expression: candidate[3] });
      cursor += 1;
    }

    const call = assignment.exec(lines[cursor] ?? "");
    if (!call || call[1] !== base[1] || call[2] !== target) {
      output.push(lines[index]);
      continue;
    }

    const expectedArgs = [self, ...args.map((arg) => arg.variable)].join(", ");
    const callPattern = new RegExp(
      `^${escapeRegExp(target)}\\(${escapeRegExp(expectedArgs)}\\)(.*)$`
    );
    const callMatch = callPattern.exec(call[3]);
    if (!callMatch) {
      output.push(lines[index]);
      continue;
    }

    const dead = [self, ...args.map((arg) => arg.variable)]
      .every((variable) => isDeadAfter(lines, cursor + 1, variable));
    if (!dead) {
      output.push(lines[index]);
      continue;
    }

    const values = args.map((arg) => arg.expression).join(", ");
    output.push(
      `${base[1]}${target} = ${base[3]}:${methodMatch[1]}(${values})${callMatch[1]}`
    );
    index = cursor;
  }

  return output.join("\n");
}


function foldDirectCalls(source) {
  const lines = source.split("\n");
  const assignment = /^(\s*)(v\d+)\s*=\s*(.+?)\s*$/;
  const output = [];

  for (let index = 0; index < lines.length; index += 1) {
    const current = assignment.exec(lines[index]);
    const next = assignment.exec(lines[index + 1] ?? "");

    if (current && next && current[1] === next[1] && current[2] === next[2]) {
      const variable = current[2];
      const call = new RegExp(`^${escapeRegExp(variable)}\\((.*)\\)(.*)$`).exec(next[3]);
      if (call && !new RegExp(`\\b${escapeRegExp(variable)}\\b`).test(current[3])) {
        output.push(`${current[1]}${variable} = ${current[3]}(${call[1]})${call[2]}`);
        index += 1;
        continue;
      }
    }

    output.push(lines[index]);
  }

  return output.join("\n");
}

function inlineDeadSimpleAssignments(source) {
  const lines = source.split("\n");
  const assignment = /^(\s*)(v\d+)\s*=\s*(.+?)\s*$/;
  const simpleValue = /^(?:[A-Za-z_][A-Za-z0-9_]*|true|false|nil|-?\d+(?:\.\d+)?|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')$/;
  const output = [];

  for (let index = 0; index < lines.length; index += 1) {
    const current = assignment.exec(lines[index]);
    const next = lines[index + 1];
    if (!current || !next || !simpleValue.test(current[3])) {
      output.push(lines[index]);
      continue;
    }

    const variable = current[2];
    const name = new RegExp(`\\b${escapeRegExp(variable)}\\b`, "g");
    const matches = [...next.matchAll(name)];
    const nextAssignsVariable = new RegExp(`^\\s*${escapeRegExp(variable)}\\s*=`).test(next);

    if (
      matches.length === 1 &&
      !nextAssignsVariable &&
      isDeadAfter(lines, index + 2, variable)
    ) {
      output.push(next.replace(name, current[3]));
      index += 1;
      continue;
    }

    output.push(lines[index]);
  }

  return output.join("\n");
}


function pruneUnusedTempDeclarations(source) {
  const lines = source.split("\n");
  const counts = new Map();

  for (const match of source.matchAll(/\bv\d+\b/g)) {
    counts.set(match[0], (counts.get(match[0]) ?? 0) + 1);
  }

  return lines
    .map((line) => {
      const match = /^(\s*)local\s+([A-Za-z_][A-Za-z0-9_]*(?:\s*,\s*[A-Za-z_][A-Za-z0-9_]*)*)\s*$/.exec(line);
      if (!match) return line;

      const variables = match[2]
        .split(",")
        .map((name) => name.trim())
        .filter((name) => !/^v\d+$/.test(name) || (counts.get(name) ?? 0) > 1);

      return variables.length > 0 ? `${match[1]}local ${variables.join(", ")}` : "";
    })
    .filter((line, index, all) => line !== "" || all[index - 1] !== "")
    .join("\n");
}

function removeUnusedEmptyTables(source) {
  let ast;
  try {
    ast = parse(source);
  } catch {
    return source;
  }

  const occurrences = new Map();
  const declaredLocals = new Map();
  const statements = [];
  visit(ast, (node, parent) => {
    if (node.type === "Identifier") {
      occurrences.set(node.name, (occurrences.get(node.name) ?? 0) + 1);
    }
    if (node.type === "LocalStatement") {
      for (const variable of node.variables) {
        declaredLocals.set(variable.name, (declaredLocals.get(variable.name) ?? 0) + 1);
      }
      statements.push({ node, parent, kind: "local" });
    } else if (node.type === "AssignmentStatement") {
      statements.push({ node, parent, kind: "assignment" });
    }
  });

  const candidates = [];
  for (const {node, kind} of statements) {
    if (kind === "assignment" && node.variables.length === 1 && node.init.length === 1 &&
        node.variables[0].type === "Identifier") {
      const name = node.variables[0].name;
      // Keep globals and any local whose value is read, reassigned, or captured.
      // Exactly two occurrences means one local declaration plus this one write.
      const value = node.init[0];
      const emptyTable = value.type === "TableConstructorExpression" && value.fields.length === 0;
      const pureValue = ["StringLiteral", "NumericLiteral", "BooleanLiteral", "NilLiteral"].includes(value.type);
      const discardedCall = ["CallExpression", "TableCallExpression", "StringCallExpression"].includes(value.type);
      const isDecompilerTemp = /^(?:v\d+|(?:L|A)\d+_\d+)$/.test(name);
      if (declaredLocals.get(name) === 1 && occurrences.get(name) === 2 &&
          (emptyTable || (isDecompilerTemp && (pureValue || discardedCall)))) {
        candidates.push({
          start: node.range[0],
          end: node.range[1],
          replacement: discardedCall ? source.slice(value.range[0], value.range[1]) : ""
        });
      }
    } else if (kind === "local" && node.variables.length === 1 && node.init.length === 1 &&
               node.variables[0].type === "Identifier" && node.init[0].type === "TableConstructorExpression" &&
               node.init[0].fields.length === 0) {
      const name = node.variables[0].name;
      // A local empty table with no reads has only its declaration identifier.
      if (occurrences.get(name) === 1) candidates.push({ start: node.range[0], end: node.range[1] });
    }
  }
  if (!candidates.length) return source;

  let output = source;
  for (const candidate of candidates.sort((a, b) => b.start - a.start)) {
    let start = candidate.start;
    let end = candidate.end;
    const lineStart = output.lastIndexOf("\n", start - 1) + 1;
    const lineEndIndex = output.indexOf("\n", end);
    const lineEnd = lineEndIndex < 0 ? output.length : lineEndIndex + 1;
    if (/^[\t ]*$/.test(output.slice(lineStart, start)) && /^[\t ]*(?:\r?\n|$)$/.test(output.slice(end, lineEnd))) {
      const indent = output.slice(lineStart, start);
      const newline = lineEndIndex < 0 ? "" : "\n";
      start = lineStart;
      end = lineEnd;
      if (candidate.replacement) candidate.replacement = `${indent}${candidate.replacement}${newline}`;
    }
    output = output.slice(0, start) + (candidate.replacement ?? "") + output.slice(end);
  }
  return output;
}

function normalizeWhitespace(source) {
  return source
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function cleanDecompiledSource(source, options = {}) {
  const {
    renameVariables = true,
    foldChains = true,
    stripComments: removeComments = true,
    cleanControlFlow = true
  } = options;

  let output = source;
  output = removeSelfAssignments(output);
  output = collapseLiteralTables(output);
  output = removeUnusedEmptyTables(output);
  if (renameVariables) output = renameDecompilerTemporaries(output);
  output = inferReadableNames(output);
  if (foldChains) {
    output = foldAccessChains(output);
    output = foldMethodCalls(output);
    output = foldDirectCalls(output);
    output = inlineDeadSimpleAssignments(output);
    output = foldDirectCalls(output);
    output = foldAccessChains(output);
    output = pruneUnusedTempDeclarations(output);
  }
  if (cleanControlFlow) output = removeRedundantGotos(output);
  if (removeComments) output = stripComments(output);
  return `${normalizeWhitespace(output)}\n`;
}
