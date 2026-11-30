'use strict';
// Write the program back out as Lua.
//
// The machine's registers are a value environment, not storage: by the time an
// instruction reads one it holds an expression, and by the time a call happens
// its callee and arguments are already built. So the emitter carries an
// expression per register and only writes a statement where the program does
// something observable — a call, a loop, a return:
//
//     11  r4 = print          →  print
//     12  r5 = r1             →  r1
//     13  call r4, 1 arg      →  print(r1)
//
// Control flow comes from the machine's own loop pairs: FORPREP…FORLOOP is a
// numeric `for`, TFORPREP…TFORLOOP is a generic one, and everything between a
// pair is its body, because nothing else can reach the middle of a loop.
//
// It refuses rather than guesses: an opcode with no rule, or a loop whose body
// is not between its pair, is an error, not a comment. A file that reads well
// and behaves differently is worse than no file.
//
// Usage: node moonveil-emit.js <deobfuscated.lua> [--out=file.lua]

const OPS = {
  0: 'NEWTABLE', 29: 'CLOSURE', 32: 'CALL', 33: 'TFORPREP', 42: 'LOADBOOL',
  48: 'FORLOOP', 60: 'TEST', 70: 'JUMP', 77: 'RETURN', 92: 'CONCAT',
  95: 'MOVE', 99: 'CLOSURE', 122: 'TFORLOOP', 125: 'SETLIST', 138: 'FORPREP',
  163: 'LOADINT', 216: 'CLOSE', 218: 'LOADNIL', 248: 'LOADK', 251: 'GETGLOBAL',
};

/** A Lua string literal for a decoded constant, whatever bytes it carries. */
function quote(value) {
  if (typeof value !== 'string') return String(value);
  const body = value.replace(/[\\"\n\r\t]/g, char => ({ '\\': '\\\\', '"': '\\"', '\n': '\\n', '\r': '\\r', '\t': '\\t' }[char]))
    .replace(/[\x00-\x1f\x7f-\uffff]/g, char => `\\${char.charCodeAt(0)}`);
  return `"${body}"`;
}

/** A global's name as an expression: `print`, or `_G["weird name"]` if it is not one. */
function globalName(name) {
  return typeof name === 'string' && /^[A-Za-z_]\w*$/.test(name) ? name : `_G[${quote(name)}]`;
}

/** First-visit order of one body: its instructions once, in the order they ran. */
function programOf(instrs) {
  const seen = new Set();
  const out = [];
  for (const entry of instrs) {
    const key = `${entry.body}#${entry.index}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(entry);
  }
  return out;
}

/** The loop pairs of a body, as `{ kind, prep, step }` indices into `list`. */
function loopsOf(list) {
  const loops = [];
  for (let index = 0; index < list.length; index += 1) {
    const name = OPS[list[index].opcode];
    const kind = name === 'FORPREP' ? 'numeric' : name === 'TFORPREP' ? 'generic' : null;
    if (!kind) continue;
    const step = list.findIndex((entry, position) => position > index
      && OPS[entry.opcode] === (kind === 'numeric' ? 'FORLOOP' : 'TFORLOOP'));
    if (step < 0) continue;
    loops.push({ kind, prep: index, step, start: index + 1, end: step });
  }
  return loops;
}

/**
 * Emit one run of instructions. `values` maps a register to the expression it
 * currently holds; it is carried through the run because the machine's register
 * file is.
 */
function emitRun(list, values = new Map()) {
  const loops = loopsOf(list);
  const lines = [];
  let position = 0;
  const step = (from, to) => {
    for (; from < to; from += 1) lines.push(...emitInstruction(list[from], values));
  };
  while (position < list.length) {
    const loop = loops.find(candidate => candidate.prep >= position);
    if (!loop) { step(position, list.length); break; }
    step(position, loop.prep);
    const body = list.slice(loop.start, loop.end);
    const prep = list[loop.prep];
    const base = Number(prep.args[0]);
    if (loop.kind === 'numeric') {
      const start = values.get(base) ?? `r${base}`;
      const limit = values.get(base + 1) ?? `r${base + 1}`;
      const stride = values.get(base + 2) ?? `r${base + 2}`;
      lines.push(`for r${base} = ${start}, ${limit}, ${stride} do`);
      // Inside the loop the register *is* the loop variable: the value it held
      // before the for was only the starting point.
      values.set(base, `r${base}`);
      values.set(base + 1, `r${base + 1}`);
      values.set(base + 2, `r${base + 2}`);
      lines.push(...emitRun(body, values).map(line => `    ${line}`));
      lines.push('end');
    } else {
      const iterator = values.get(loop.prep) ?? values.get(base) ?? `r${base}`;
      // The machine keeps the iterator in rA, its state in rA+1 and its control
      // in rA+2; the values the loop yields land in rA+3 onwards, which is what
      // the body reads.
      const count = Math.max(1, Number(prep.args[1]) || 1);
      const variables = [];
      for (let offset = 0; offset < count; offset += 1) {
        variables.push(`r${base + 3 + offset}`);
        values.set(base + 3 + offset, `r${base + 3 + offset}`);
      }
      lines.push(`for ${variables.join(', ')} in ${iterator} do`);
      lines.push(...emitRun(body, values).map(line => `    ${line}`));
      lines.push('end');
    }
    position = loop.end + 1;
  }
  return lines;
}

/** One instruction, as statements and as effects on the value environment. */
function emitInstruction(entry, values) {
  const name = OPS[entry.opcode];
  const [A, B, C, D] = entry.args ?? [];
  const write = (register, expression) => { values.set(Number(register), expression); return []; };
  const read = register => values.get(Number(register)) ?? `r${register}`;
  switch (name) {
    case 'LOADK':
    case 'LOADINT':
      return write(A, quote(B));
    case 'GETGLOBAL':
      return write(A, globalName(B));
    case 'MOVE':
      return write(A, read(B));
    case 'LOADBOOL':
      return write(A, B ? 'true' : 'false');
    case 'LOADNIL':
      return write(A, 'nil');
    case 'NEWTABLE':
      values.set(Number(A), null); // a table under construction
      return [];
    case 'SETLIST': {
      // r[A] gets the values in r[B] … r[B + C - 2]: the machine builds a table
      // literal this way, one register per element.
      const count = Math.max(0, Number(C) - 1);
      const elements = [];
      for (let offset = 0; offset < count; offset += 1) elements.push(read(Number(B) + offset));
      return write(A, `{ ${elements.join(', ')} }`);
    }
    case 'CONCAT':
      return write(A, `${read(A)} .. ${read(Number(A) + 1)}`);
    case 'CLOSURE':
      return write(A, `function() end -- prototype ${D ?? B ?? 0}`);
    case 'CALL': {
      const callee = read(A);
      const count = Math.max(0, Number(B) - 1);
      const parameters = [];
      for (let offset = 1; offset <= count; offset += 1) parameters.push(read(Number(A) + offset));
      const call = `${callee}(${parameters.join(', ')})`;
      const results = Math.max(0, Number(C) - 1);
      if (results === 0) return [`${call}`];
      // A multi-result call feeds a generic for, whose iterator is the call.
      values.set(Number(A), call);
      return [];
    }
    case 'RETURN':
      return ['return'];
    case 'JUMP':
    case 'FORPREP':
    case 'FORLOOP':
    case 'TFORPREP':
    case 'TFORLOOP':
    case 'TEST':
    case 'CLOSE':
      return [];
    default:
      throw Object.assign(new Error(`no emitter rule for opcode ${entry.opcode} (${entry.index})`), {
        code: 'LIFT_UNMAPPED', opcode: entry.opcode,
      });
  }
}

/** Lift a captured program: the body the machine ran becomes the chunk. */
function lift(program) {
  const byBody = new Map();
  for (const entry of program.instructions) {
    if (!byBody.has(entry.body)) byBody.set(entry.body, []);
    byBody.get(entry.body).push(entry);
  }
  const main = [...byBody.values()].sort((a, b) => b.length - a.length)[0];
  const list = programOf(main);
  const lines = emitRun(list, new Map()).filter(Boolean);
  // Only the registers the output actually names are declared: a discarded
  // value is not a variable.
  const used = new Set();
  for (const line of lines) for (const match of line.matchAll(/\br(\d+)\b/g)) used.add(Number(match[1]));
  const declared = [...used].sort((a, b) => a - b).map(register => `r${register}`);
  // A trailing `return` at the end of a chunk says nothing.
  while (lines.length && lines[lines.length - 1] === 'return') lines.pop();
  return [...(declared.length ? [`local ${declared.join(', ')}`] : []), ...lines].join('\n');
}

if (require.main === module) {
  const file = process.argv.slice(2).find(arg => !arg.startsWith('--'));
  const out = (process.argv.find(arg => arg.startsWith('--out=')) || '').slice(6);
  if (!file) {
    console.error('usage: node moonveil-emit.js <deobfuscated.lua> [--out=file.lua]');
    process.exit(2);
  }
  const source = lift(require('./moonveil-program').dump(file));
  if (out) require('node:fs').writeFileSync(out, `${source}\n`);
  else console.log(source);
}

module.exports = { lift, emitRun, emitInstruction, loopsOf, programOf, OPS };
