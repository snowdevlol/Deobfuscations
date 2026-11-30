'use strict';
// What an opcode did, read out of the chunk's own machine.
//
// The decoder says how an instruction is laid out; the executor says what it
// does. Between the two, every build keeps the same two things and spells them
// differently:
//
//     I <opcode>              -- the decoder's door, already probed for operands
//     H <state id> <number>   -- every executor state that ran, with its own
//                                number, since a range head does not spell one
//
// So an opcode is read by running the chunk once and watching which states it
// visited while that opcode was the current one. The grouping is by opcode
// *value*, not by instruction: a routing tree shares states between opcodes, so
// what a state means is settled by the state, and the chain an opcode is routed
// through is walked from the numbers the run handed back. No opcode number is
// assumed, and nothing here is specific to one build.
//
//   node moonveil-actions.js <chunk.lua>            every opcode, states visited
//   OP=95 SHOW=1 node moonveil-actions.js <chunk>   one opcode, with bodies
//   HANDLERS=1 node moonveil-actions.js <chunk>     opcode -> routing chain
//   ALL=1 ...                                       every state, not just leaf ones

const { probe, statesOf, machinesOf, stateNumberOf, runChunkText } = require('./program');

/**
 * Run the chunk once with the state tracer on, and group what it visited by the
 * opcode that was being dispatched.
 *
 * The probe already prints the decoder's door (`I <opcode> <shape>`) and every
 * instruction it fetched; the tracer adds one line per executor state that runs.
 * So the states between two `I` lines are the ones that executed that
 * instruction, and the handler for an opcode is the state that runs for it every
 * time it is dispatched.
 */
function visitedOf(source, options = {}) {
  const states = statesOf(source);
  const machines = options.machine ? [options.machine] : machinesOf(states);
  if (!machines.length) throw new Error('no machine in this chunk could be read');
  // A chunk can hold several machines; the one that reports instructions is the
  // program's, and it is decided by running them, the same way `dump` does.
  let best = null;
  let failure = null;
  for (const machine of machines) {
    try {
      let stateNumber = String(machine.decoder.state).startsWith('#') ? null : String(machine.decoder.state);
      if (!stateNumber) stateNumber = stateNumberOf(source, machine.decoder, options);
      if (!stateNumber) throw new Error('the decoder state has no number (this chunk addresses states by range)');
      const probed = probe(source, {
        stateNumber, decoder: machine.decoder, dispatch: machine.dispatch,
        traceStates: true, LUAU_BIN: options.LUAU_BIN, timeoutMs: options.timeoutMs, tmpDir: options.tmpDir,
      });
      const stdout = runChunkText(probed.instrumented, options);
      const parsed = parseTrace(stdout);
      if (!best || parsed.byOpcode.size > best.byOpcode.size) {
        best = { states, ...machine, ids: probed.stateIds, stdout, ...parsed };
      }
    } catch (error) {
      failure = failure ?? error;
    }
  }
  if (!best) throw failure ?? new Error('no machine in this chunk could be traced');
  return best;
}

/**
 * One step of the machine's routing: a state that compares the opcode against a
 * literal and jumps by number. Returns the target number, or null when the body
 * is not that shape (which means the walk has reached an action).
 */
function routerStep(body, op) {
  if (!body) return null;
  let limit = null;
  let holds = null;
  for (let i = 0; i < body.length; i += 1) {
    const text = body[i];
    const literal = /^p = (0x[\da-f]+|0b[01]+|\d+)$/i.exec(text);
    if (literal) { limit = numberOfText(literal[1]); holds = null; continue; }
    const compare = /^o = \w+ (<=|>=|==|~=|~=|~=|<|>) p$/.exec(text);
    if (compare && limit !== null) {
      const a = op;
      const b = limit;
      holds = compare[1] === '<=' ? a <= b
        : compare[1] === '>=' ? a >= b
          : compare[1] === '==' ? a === b
            : compare[1] === '<' ? a < b
              : compare[1] === '>' ? a > b
                : a !== b;
      continue;
    }
    if (text === 'if o then' && holds !== null) {
      if (holds) {
        const target = /^b = (\d+)$/.exec(body[i + 1] ?? '');
        return target ? target[1] : null;
      }
      continue;
    }
    if (text === 'else' && holds !== null) {
      const target = /^b = (\d+)$/.exec(body[i + 1] ?? '');
      return target ? target[1] : null;
    }
  }
  return null;
}

/**
 * The chain of states one opcode passes through, from the first state that reads
 * its number to the state that does the work.
 */
function chainOf(op, traced, options = {}) {
  const visited = traced.order.get(op) ?? [];
  const start = visited.map(id => ({ id, body: traced.ids.get(id) }))
    .find(({ body }) => routerStep(body ?? [], op) !== null);
  if (!start) return [];
  const chain = [start.id];
  let number = routerStep(start.body, op);
  for (let guard = 0; number !== null && guard < 64; guard += 1) {
    const id = traced.numberToId.get(number) ?? options.numberToId?.get(number);
    if (!id) break;
    chain.push(id);
    number = routerStep(traced.ids.get(id), op);
  }
  return chain;
}

/** The state that executes one opcode: the end of its routing chain. */
function handlerOf(op, traced, options = {}) {
  const chain = chainOf(op, traced, options);
  const id = chain[chain.length - 1];
  return id ? { id, chain, body: traced.ids.get(id) } : null;
}

/** Group the traced states by the opcode that was being dispatched. */
function parseTrace(stdout) {
  const byOpcode = new Map();
  const order = new Map();
  const numberToId = new Map();
  let current = null;
  for (const line of String(stdout).split('\n')) {
    const parts = line.split('\t');
    if (parts[0] === 'I') { current = Number(parts[1]); continue; }
    if (parts[0] !== 'H' || current === null) continue;
    if (parts[2] && !numberToId.has(parts[2])) numberToId.set(parts[2], parts[1]);
    if (!byOpcode.has(current)) { byOpcode.set(current, new Map()); order.set(current, []); }
    byOpcode.get(current).set(parts[1], (byOpcode.get(current).get(parts[1]) ?? 0) + 1);
    const seen = order.get(current);
    if (!seen.includes(parts[1])) seen.push(parts[1]);
  }
  return { byOpcode, order, numberToId };
}

/** Every opcode of one run, with the chain of states that leads to its action. */
function printHandlers(result) {
  for (const opcode of [...result.order.keys()].sort((a, b) => a - b)) {
    const handler = handlerOf(opcode, result);
    if (!handler) { console.log(`op ${opcode}: no routing chain`); continue; }
    console.log(`op ${String(opcode).padStart(3)}  ${handler.chain.join(' > ')}`);
    console.log(`     ${JSON.stringify((handler.body ?? []).slice(0, 6))}`);
  }
}

if (require.main === module) {
  const fs = require('node:fs');
  const file = process.argv.slice(2).find(arg => !arg.startsWith('--'));
  if (!file) {
    console.error('usage: node moonveil-actions.js <deobfuscated.lua>');
    process.exit(2);
  }
  const result = visitedOf(fs.readFileSync(file, 'utf8'));
  console.log(`${result.byOpcode.size} opcodes, ${result.ids.size} states`);
  if (process.env.HANDLERS) { printHandlers(result); process.exit(0); }
  const slots = new Set(result.decoder.slots.map(key => String(key)));
  const slotKeys = body => {
    const keys = new Set();
    for (const line of body) for (const match of line.matchAll(/\[\s*(0[xX][0-9a-fA-F]+|0[bB][01]+|\d+)\s*\]/g)) keys.add(String(numberOfText(match[1])));
    return keys;
  };
  const wanted = process.env.OP ? [Number(process.env.OP)] : [...result.byOpcode.keys()].sort((a, b) => a - b);
  for (const opcode of wanted.slice(0, Number(process.env.SHOW || 6))) {
    const visited = result.order.get(opcode) ?? [];
    console.log(`op ${String(opcode).padStart(3)}  ${visited.length} states: ${visited.join(' ')}`);
    for (const id of visited) {
      const body = result.ids.get(id);
      const readsSlot = body && [...slotKeys(body)].some(key => slots.has(key));
      if (process.env.ALL ? Boolean(body) : (readsSlot && body.leaf !== false)) {
        console.log(`     ${id}: ${JSON.stringify(body.slice(0, 8))}`);
      }
    }
  }
}

/** A literal the machine wrote: hex, binary or decimal, as a number. */
function numberOfText(text) {
  const value = String(text);
  if (/^0[xX]/.test(value)) return Number.parseInt(value.slice(2), 16);
  if (/^0[bB]/.test(value)) return Number.parseInt(value.slice(2), 2);
  return Number(value);
}

module.exports = { visitedOf, chainOf, handlerOf, routerStep, parseTrace, numberOfText };
