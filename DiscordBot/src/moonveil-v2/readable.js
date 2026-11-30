'use strict';
// The last step of a lift: turn the machine's own names into a program someone
// can read.
//
// The emitter writes what the VM holds, and what the VM holds is registers. So
// a correct lift of
//
//     for i = 1, 10 do print(i) end
//     for k, v in pairs({ "h", "e", "l", "l", "o" }) do print(k, v) end
//     print("hello world!")
//
// still comes out as
//
//     local r1, r4, r5
//     for r1 = 1, 10, 1 do
//         print(r1)
//     end
//     for r4, r5 in pairs({ "h", "e", "l", "l", "o" }) do
//         print(r4, r5)
//     end
//     print("hello world!")
//
// Every register in that listing is a name the machine made up, every `, 1` is
// the step its own loop instruction carries, and the declaration is there
// because the emitter cannot know that nothing else reads those slots. This
// module knows: it renames the loop variables to what they are, inlines a
// register that only ever held a literal or a library function, drops the
// declaration that is left with no readers, and writes out the loop step only
// when it is not 1.
//
// Nothing here decides whether a rewrite ships. The engine runs the upload and
// the tidied copy and keeps the tidied one only when it ends exactly like the
// upload, so a rewrite that changes behaviour is dropped instead of delivered.
// What the module promises is that each step is one a reader can check by eye.
//
// Usage: node moonveil-readable.js <lifted.lua> [--out=file.lua]

const fs = require('node:fs');
const path = require('node:path');

const KEYWORDS = new Set(['and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function', 'if', 'in',
  'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'until', 'while', 'continue', 'goto']);

/** Split on a separator that is not inside brackets or a string literal. */
function splitTop(text, separator = ',') {
  const parts = [];
  let depth = 0;
  let quote = null;
  let current = '';
  for (const char of String(text)) {
    if (quote) {
      current += char;
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") { quote = char; current += char; continue; }
    if ('({['.includes(char)) depth += 1;
    if (')}]'.includes(char)) depth -= 1;
    if (char === separator && depth === 0) { parts.push(current.trim()); current = ''; continue; }
    current += char;
  }
  parts.push(current.trim());
  return parts;
}

const indentOf = line => (/^(\s*)/.exec(line) || ['', ''])[1];
const isRegister = name => /^r\d+$/.test(name);

/** `for i = 1, 10, 1 do` → `for i = 1, 10 do`: the machine's step is 1. */
function dropUnitStep(code) {
  return code.split('\n').map(line => {
    const numeric = /^(\s*for\s+\w+\s*=\s*)(.+)$/.exec(line);
    if (!numeric) return line;
    const rest = numeric[2];
    const open = /\s+do$/.exec(rest);
    if (!open) return line;
    const parts = splitTop(rest.slice(0, open.index));
    if (parts.length !== 3 || parts[2] !== '1') return line;
    return `${numeric[1]}${parts[0]}, ${parts[1]}${open[0]}`;
  }).join('\n');
}

/**
 * The loop variables, by the shape of the loop they belong to.
 *
 * A numeric `for` has a counter: `i`, then `j`, `k` when loops nest. A generic
 * `for` over `pairs`/`ipairs`/`next` has a key (or an index) and a value, which
 * is what the two slots mean; a generic `for` over anything else is left as a
 * pair of names that say only that.
 */
function loopNames(code) {
  const names = new Map(); // register → proposed name
  const taken = new Set((code.match(/[A-Za-z_]\w*/g) ?? []).filter(name => !isRegister(name)));
  const counters = ['i', 'j', 'k', 'l', 'm', 'n'];
  const used = new Set();
  const fresh = (wanted, fallback) => {
    let name = wanted;
    for (let index = 2; taken.has(name) || used.has(name); index += 1) {
      name = `${wanted}${index}`;
      if (index > 9) { name = `${fallback}${index}`; }
    }
    taken.add(name);
    used.add(name);
    return name;
  };
  for (const line of code.split('\n')) {
    const depth = Math.floor(indentOf(line).length / 4);
    const numeric = /^\s*for\s+(r\d+)\s*=/.exec(line);
    if (numeric) {
      names.set(numeric[1], fresh(counters[Math.min(depth, counters.length - 1)], 'i'));
      continue;
    }
    const generic = /^\s*for\s+(.+?)\s+in\s+(.+?)\s+do\b/.exec(line);
    if (!generic) continue;
    const variables = splitTop(generic[1]);
    const iterated = generic[2];
    const pairLike = /\b(pairs|ipairs|next)\s*\(/.test(iterated);
    variables.forEach((variable, index) => {
      if (!isRegister(variable)) return;
      const wanted = pairLike
        ? (index === 0 ? 'index' : index === 1 ? 'value' : `value${index + 1}`)
        : (index === 0 ? 'key' : index === 1 ? 'value' : `value${index}`);
      names.set(variable, fresh(wanted, index === 0 ? 'item' : 'value'));
    });
  }
  return names;
}

/** Rename the registers that the loops already gave a meaning to. */
function nameRegisters(code) {
  const names = loopNames(code);
  if (!names.size) return code;
  let out = code;
  for (const [register, name] of names) {
    out = out.replace(new RegExp(`\\b${register}\\b`, 'g'), name);
  }
  // Whatever is left is a slot with no role of its own. What it does have is the
  // first value that was put in it, and that is what a reader needs to know: a
  // slot that starts at 0 is a number, one that starts at "text" is text.
  const taken = new Set(out.match(/[A-Za-z_]\w*/g) ?? []);
  const counts = new Map();
  const fresh = base => {
    const seen = counts.get(base) ?? 0;
    counts.set(base, seen + 1);
    let name = seen ? `${base}${seen + 1}` : base;
    while (taken.has(name)) { counts.set(base, (counts.get(base) ?? 1) + 1); name = `${base}${counts.get(base)}`; }
    taken.add(name);
    return name;
  };
  const left = [...new Set(out.match(/\br\d+\b/g) ?? [])];
  for (const register of left) {
    const first = new RegExp(`^\\s*${register} = (.+)$`, 'm').exec(out)?.[1]?.trim() ?? '';
    const base = /^-?\d/.test(first) ? 'n'
      : /^["']/.test(first) ? 'text'
      : /^\{/.test(first) ? 't'
      : /^(true|false)$/.test(first) ? 'flag'
      : 'v';
    out = out.replace(new RegExp(`\\b${register}\\b`, 'g'), fresh(base));
  }
  return out;
}

/** Values that can be moved to their single reader without changing anything. */
function movable(value) {
  const text = String(value).trim();
  if (/^[A-Za-z_]\w*(\.[A-Za-z_]\w*)*$/.test(text) && !KEYWORDS.has(text)) return true; // a global or a field
  if (/^-?\d+(?:\.\d+)?$/.test(text)) return true;
  if (/^(["'])[^"']*\1$/.test(text)) return true;
  if (/^(true|false|nil)$/.test(text)) return true;
  // A table constructor of plain values: `{ "h", "e" }` is a value, not a call.
  if (/^\{[^{}]*\}$/.test(text) && !/[()]/.test(text)) return true;
  return false;
}

/**
 * A register that was only ever a name for a value: `f = print` then `f(x)`, or
 * `greeting = "hi"` then `print(greeting)`. One reader, one writer, a value that
 * does nothing until it is read — that register is the value, so the value is
 * written where it was read and the assignment goes.
 */
function inlineTemporaries(code) {
  const lines = code.split('\n');
  const removed = new Set();
  for (let index = 0; index < lines.length; index += 1) {
    if (removed.has(index)) continue;
    if (indentOf(lines[index]).length !== 0) continue;
    const assign = /^(?:local\s+)?([A-Za-z_]\w*)\s*=\s*(.+)$/.exec(lines[index]);
    if (!assign) continue;
    const [, name, rawValue] = assign;
    if (KEYWORDS.has(name) || !movable(rawValue)) continue;
    // One writer: this line is the only place the name is assigned.
    const write = new RegExp(`^(?:\\s*)(?:local\\s+)?${name}\\s*=`, 'gm');
    if ((code.match(write) ?? []).length !== 1) continue;
    // One reader: everywhere else, exactly once.
    let reads = 0;
    let readLine = -1;
    for (let other = 0; other < lines.length; other += 1) {
      if (other === index || removed.has(other)) continue;
      // `local a, b` declares slots; naming one there is not reading it.
      if (/^\s*local\s+[A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*\s*$/.test(lines[other])) continue;
      const hits = lines[other].match(new RegExp(`\\b${name}\\b`, 'g'));
      if (!hits) continue;
      reads += hits.length;
      readLine = other;
    }
    if (reads !== 1 || readLine < 0) continue;
    lines[readLine] = lines[readLine].replace(new RegExp(`\\b${name}\\b`), rawValue.trim());
    removed.add(index);
  }
  return lines.filter((line, index) => !removed.has(index)).join('\n');
}

/**
 * `local r1, r4, r5` declares slots; the loops that follow declare their own
 * `for` variables, and a name that is only ever a loop variable does not need a
 * declaration above it. One that is read where no such loop reaches keeps it.
 */
function dropForDeclarations(code) {
  const lines = code.split('\n');
  const indent = lines.map(line => indentOf(line).length);
  const finds = (line, name) => new RegExp(`\\b${name}\\b`).test(line);
  const headerVars = line => {
    const generic = /^\s*for\s+(.+?)\s+in\s+/.exec(line);
    if (generic) return splitTop(generic[1]);
    const numeric = /^\s*for\s+(\w+)\s*=/.exec(line);
    return numeric ? [numeric[1]] : [];
  };
  // Every line that reads `name` has to be inside a loop that declares it; the
  // loops are tracked by indentation, which is the shape the emitter writes.
  const needsSlot = (name, skip) => {
    const open = [];
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      const depth = indent[index];
      while (open.length && open[open.length - 1].depth >= depth) open.pop();
      if (index === skip) continue;
      const vars = headerVars(line);
      if (vars.length) open.push({ depth, vars });
      if (!finds(line, name)) continue;
      if (vars.includes(name)) continue;
      if (!open.some(block => block.vars.includes(name))) return true;
    }
    return false;
  };
  const out = [];
  for (const [index, line] of lines.entries()) {
    const declaration = /^(\s*)local\s+([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s*$/.exec(line);
    if (!declaration) { out.push(line); continue; }
    const names = declaration[2].split(',').map(name => name.trim());
    const kept = names.filter(name => needsSlot(name, index));
    if (kept.length === names.length) { out.push(line); continue; }
    if (kept.length) out.push(`${declaration[1]}local ${kept.join(', ')}`);
  }
  return out.join('\n');
}

/**
 * `local a, b, c` where nothing reads them: the declaration is the only trace of
 * the name, so it goes. A name in the list that is still read keeps its place.
 */
function dropUnusedLocals(code) {
  const lines = code.split('\n');
  const out = [];
  for (const [index, line] of lines.entries()) {
    const declaration = /^(\s*)local\s+([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s*$/.exec(line);
    if (!declaration) { out.push(line); continue; }
    const rest = lines.filter((_, other) => other !== index).join('\n');
    const names = declaration[2].split(',').map(name => name.trim());
    const kept = names.filter(name => new RegExp(`\\b${name}\\b`).test(rest));
    if (kept.length === names.length) { out.push(line); continue; }
    if (kept.length) out.push(`${declaration[1]}local ${kept.join(', ')}`);
  }
  return out.join('\n');
}

/** One blank line between the top-level blocks, so the shape is visible. */
function spaceBlocks(code) {
  const lines = code.split('\n');
  const out = [];
  for (const line of lines) {
    const startsBlock = /^(for|while|if|repeat|local function|function)\b/.test(line);
    const afterBlock = out.length > 0 && line !== '' && out[out.length - 1] !== ''
      && /^(end|until[^\n]*)$/.test(out[out.length - 1]);
    if ((startsBlock || afterBlock) && out.length) {
      let last = out.length - 1;
      while (last >= 0 && out[last] === '') last -= 1;
      if (last >= 0 && out[last] !== '') out.push('');
    }
    out.push(line);
  }
  return out.join('\n');
}

/**
 * The whole tidy: every step is offered, and the caller keeps the result only if
 * the program still runs like the upload.
 */
function readable(source) {
  let code = String(source ?? '').replace(/\s+$/, '');
  if (!code.trim()) return { code, steps: [] };
  const steps = [];
  const attempt = (name, rewrite) => {
    const next = rewrite(code);
    if (next !== code) {
      code = next;
      steps.push(name);
    }
  };
  attempt('unit-for-step', dropUnitStep);
  attempt('loop-declarations', dropForDeclarations);
  attempt('register-names', nameRegisters);
  attempt('unused-locals', dropUnusedLocals);
  attempt('inline-temporaries', inlineTemporaries);
  attempt('unused-locals', dropUnusedLocals);
  attempt('block-spacing', spaceBlocks);
  return { code, steps };
}

module.exports = { readable, dropUnitStep, dropForDeclarations, nameRegisters, dropUnusedLocals, inlineTemporaries, spaceBlocks };

if (require.main === module) {
  const file = process.argv.slice(2).find(argument => !argument.startsWith('--'));
  const out = (process.argv.find(argument => argument.startsWith('--out=')) || '').slice(6);
  if (!file) {
    console.error('usage: node moonveil-readable.js <lifted.lua> [--out=file.lua]');
    process.exit(2);
  }
  const { code, steps } = readable(fs.readFileSync(file, 'utf8'));
  if (out) {
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    fs.writeFileSync(out, `${code}\n`);
    console.log(`${steps.length} step(s): ${steps.join(', ') || 'none'} → ${out}`);
  } else {
    process.stdout.write(`${code}\n`);
  }
}
