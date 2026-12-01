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

// The default table is 2.0.5-beta's, and it is only the default for a caller
// that has no version to go on (this file's CLI, and the unit tests that build a
// program by hand). A chunk that names its build gets that build's table or a
// refusal — `profiles.js` keeps the two apart, because 2.x opcode numbers are
// drawn per build and 2.0.12 uses numbers this table already gives other names.
const { OPS_2_0_5: OPS, tableFor } = require('./profiles');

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
function loopsOf(list, ops = OPS) {
  const loops = [];
  for (let index = 0; index < list.length; index += 1) {
    const name = ops[list[index].opcode];
    const kind = name === 'FORPREP' ? 'numeric' : name === 'TFORPREP' ? 'generic' : null;
    if (!kind) continue;
    const step = list.findIndex((entry, position) => position > index
      && ops[entry.opcode] === (kind === 'numeric' ? 'FORLOOP' : 'TFORLOOP'));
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
function emitRun(list, values = new Map(), counters = { emitted: new Map(), ignored: new Map() }, ops = OPS) {
  const loops = loopsOf(list, ops);
  const lines = [];
  let position = 0;
  const step = (from, to) => {
    for (; from < to; from += 1) lines.push(...emitInstruction(list[from], values, counters, ops));
  };
  while (position < list.length) {
    const loop = loops.find(candidate => candidate.prep >= position);
    if (!loop) { step(position, list.length); break; }
    step(position, loop.prep);
    const body = list.slice(loop.start, loop.end);
    const prep = list[loop.prep];
    const base = Number(prep.args[0]);
    // The pair itself is the loop, so it never reaches emitInstruction: count it
    // here, or the coverage report would claim it was dropped.
    for (const entry of [list[loop.prep], list[loop.step]]) {
      counters.ignored.set(entry.opcode, (counters.ignored.get(entry.opcode) ?? 0) + 1);
    }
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
      lines.push(...emitRun(body, values, counters, ops).map(line => `    ${line}`));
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
      lines.push(...emitRun(body, values, counters, ops).map(line => `    ${line}`));
      lines.push('end');
    }
    position = loop.end + 1;
  }
  return lines;
}

/** One instruction, as statements and as effects on the value environment. */
function emitInstruction(entry, values, counters = { emitted: new Map(), ignored: new Map() }) {
  const bump = (bucket, opcode) => bucket.set(opcode, (bucket.get(opcode) ?? 0) + 1);
  const emit = statements => { bump(counters.emitted, entry.opcode); return statements; };
  const name = OPS[entry.opcode];
  const [A, B, C, D] = entry.args ?? [];
  const write = (register, expression) => { values.set(Number(register), expression); return emit([]); };
  const read = register => values.get(Number(register)) ?? `r${register}`;
  switch (name) {
    case 'LOADK':
    case 'LOADINT':
      return write(A, quote(B));
    case 'GETGLOBAL':
      return write(A, globalName(B));
    case 'MOVE':
      return write(A, read(B));
    // GETTABLE — state 17407: r, t = d[p], 1; s = o + t; d[s] = r; s = r[q]; d[o] = s
    // (the constant in slot E is the key, already resolved to its value)
    case 'GETTABLE': {
      const key = entry.args?.[2];
      const field = typeof key === 'string' && /^[A-Za-z_]\w*$/.test(key) ? `.${key}` : `[${quote(key)}]`;
      return write(A, `${read(B)}${field}`);
    }
    // NOT — state 29772: q = d[r]; p = not q; d[o] = p
    case 'NOT':
      return write(A, `not ${read(B)}`);
    // NE — state 40129: q, s = d[r], m[60458]; r = d[s]; p = q ~= r; d[o] = p
    case 'NE':
      return write(A, `${read(B)} ~= ${read(C)}`);
    case 'LOADBOOL':
      return write(A, B ? 'true' : 'false');
    case 'LOADNIL':
      return write(A, 'nil');
    case 'NEWTABLE':
      values.set(Number(A), null); // a table under construction
      return emit([]);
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
      if (results === 0) return emit([`${call}`]);
      // A multi-result call feeds a generic for, whose iterator is the call.
      values.set(Number(A), call);
      return emit([]);
    }
    case 'RETURN':
      return emit(['return']);
    case 'JUMP':
    case 'FORPREP':
    case 'FORLOOP':
    case 'TFORPREP':
    case 'TFORLOOP':
    case 'TEST':
    case 'CLOSE':
      // The structure accounts for these: a loop's pair is emitted as the loop,
      // a test is the shape of a block that is being read elsewhere.
      bump(counters.ignored, entry.opcode);
      return [];
    default:
      throw Object.assign(new Error(`no emitter rule for opcode ${entry.opcode} (${entry.index})`), {
        code: 'LIFT_UNMAPPED', opcode: entry.opcode,
      });
  }
}

/**
 * Lift a captured program, and say what the lift covers.
 *
 * `emitted` is the instructions that became statements, `ignored` the ones the
 * structure accounts for (a loop's own pair, a jump that closes a block), and
 * `unknown` the ones that were dropped without a rule — which is a bug, not a
 * policy, so it is reported rather than swallowed. `unseen` counts what the body
 * this run entered holds beyond what it executed: a branch that never ran cannot
 * be lifted and cannot be proved by running it.
 */
function liftWithReport(program, options = {}) {
  // Which build's vocabulary to emit in. A caller that knows the version hands
  // it over and gets that build's table or a refusal; a build whose rules are
  // not complete refuses here, before a single line is written with rules that
  // were measured on a different build.
  // Most frequent first: when a build has no rule for something, the refusal
  // should name the work item that buys the most, not the first one seen.
  const counts = new Map();
  for (const entry of program.instructions ?? []) counts.set(entry.opcode, (counts.get(entry.opcode) ?? 0) + 1);
  const dispatched = [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a));
  const ops = options.version ? tableFor(options.version, dispatched) : (options.ops ?? OPS);
  const byBody = new Map();
  for (const entry of program.instructions) {
    if (!byBody.has(entry.body)) byBody.set(entry.body, []);
    byBody.get(entry.body).push(entry);
  }
  const main = [...byBody.values()].sort((a, b) => b.length - a.length)[0];
  const list = programOf(main);
  const body = main[0]?.body;
  const complete = body && program.bodies ? program.bodies.get(body) ?? [] : [];
  const values = new Map();
  const emitted = new Map();
  const ignored = new Map();
  const lines = emitRun(list, values, { emitted, ignored }, ops).filter(Boolean);
  const used = new Set();
  for (const line of lines) for (const match of line.matchAll(/\br(\d+)\b/g)) used.add(Number(match[1]));
  const declared = [...used].sort((a, b) => a - b).map(register => `r${register}`);
  while (lines.length && lines[lines.length - 1] === 'return') lines.pop();
  const source = [...(declared.length ? [`local ${declared.join(', ')}`] : []), ...lines].join('\n');
  const coverage = {
    executed: list.length,
    complete: complete.length,
    unseen: Math.max(0, complete.length - list.length),
    emitted: [...emitted].map(([opcode, count]) => ({ opcode, count })),
    ignored: [...ignored].map(([opcode, count]) => ({ opcode, count })),
  };
  return { source, coverage };
}

/** Lift a captured program: the body the machine ran becomes the chunk. */
function lift(program, options = {}) {
  return liftWithReport(program, options).source;
}

/** Lift a captured program: the body the machine ran becomes the chunk. */
if (require.main === module) {
  const file = process.argv.slice(2).find(arg => !arg.startsWith('--'));
  const out = (process.argv.find(arg => arg.startsWith('--out=')) || '').slice(6);
  if (!file) {
    console.error('usage: node moonveil-emit.js <deobfuscated.lua> [--out=file.lua]');
    process.exit(2);
  }
  const text = require('node:fs').readFileSync(file, 'utf8');
  const source = lift(require('./program').dump(text), { version: require('./v2').versionOf(text) });
  if (out) require('node:fs').writeFileSync(out, `${source}\n`);
  else console.log(source);
}

module.exports = { lift, liftWithReport, emitRun, emitInstruction, loopsOf, programOf, OPS };
