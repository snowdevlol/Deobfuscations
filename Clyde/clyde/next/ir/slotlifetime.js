// Clyde Next — VM Slot Lifetime Analysis.
// Computes when each VM slot's value is live (may be read in the future)
// so that slot reuse can be detected and separate source-level bindings
// can be created for non-overlapping lifetimes.
//
// A VM slot is often reused for unrelated values (e.g. l0 = service,
// then l0 = {}). Without lifetime analysis, these would share one binding,
// producing misleading output like:
//   l0 = game.GetService(game, "Players")
//   l0 = {}            -- same variable name, different value
//
// With lifetime analysis, when a slot is written and its previous value
// is dead (never read again), a new binding is created:
//   l0 = game.GetService(game, "Players")
//   l12 = {}           -- new binding, different variable

'use strict';

const STACK_ARGCNT = {
  4:1,5:1,6:1,7:1,8:1,30:1,31:1,32:1,33:1,34:1,35:1,37:1,38:1,39:2,
  40:1,41:1,42:1,43:1,44:1,45:1,47:1,49:1,50:1,52:1,53:2,54:1,55:1,
  56:3,57:3,58:3,59:3,60:2,61:2,62:3,63:3,65:1,66:2,67:1,76:1,
};

// Given the decoded code array, compute the set of word indices where
// a new binding should be created for the slot being written.
//
// A new binding is created at every STORE_L that is NOT the first write
// to that slot. The rationale: when a slot is overwritten, the previous
// value is dead (no future read will use it, because the slot now holds
// a different value). Reads between the previous write and this write
// already consumed the old value.
//
// This is structurally correct: every re-write starts a new lifetime.
// Dead store elimination and redundant store elimination handle cases
// where the same value is written repeatedly.
//
// Returns: Set of word indices where new bindings should be created.
function computeNewBindingPoints(code) {
  const newBindingPoints = new Set();
  const slotWriteCount = new Map(); // slot -> number of writes seen so far

  let pc = 0;
  let wordIndex = 0;

  while (pc < code.length) {
    const op = code[pc++];
    const argc = STACK_ARGCNT[op] ?? 0;
    const args = code.slice(pc, pc + argc);
    pc += argc;

    if (op === 6) { // STORE_L
      const slot = args[0];
      const count = slotWriteCount.get(slot) || 0;
      if (count > 0) {
        // Not the first write to this slot — new binding needed
        newBindingPoints.add(wordIndex);
      }
      slotWriteCount.set(slot, count + 1);
    }

    wordIndex++;
  }

  return newBindingPoints;
}

// Compute liveness: for each word index, which slots are live.
// A slot is live at word index W if its current value (from the most
// recent write at or before W) will be read at some word index > W
// before being overwritten.
// Returns Map<wordIndex, Set<slot>>.
function computeSlotLiveness(code) {
  const liveAt = new Map();

  // Parse instructions
  const instrs = [];
  let pc = 0;
  let wordIndex = 0;
  while (pc < code.length) {
    const op = code[pc++];
    const argc = STACK_ARGCNT[op] ?? 0;
    const args = code.slice(pc, pc + argc);
    pc += argc;
    instrs.push({ wordIndex, op, args });
    wordIndex++;
  }

  const n = instrs.length;

  // For each slot, collect write positions and read positions
  const slotWrites = new Map(); // slot -> sorted word indices
  const slotReads = new Map();  // slot -> sorted word indices

  for (const inst of instrs) {
    if (inst.op === 5) { // LOAD_L — reads slot
      const slot = inst.args[0];
      if (!slotReads.has(slot)) slotReads.set(slot, []);
      slotReads.get(slot).push(inst.wordIndex);
    } else if (inst.op === 6) { // STORE_L — writes slot
      const slot = inst.args[0];
      if (!slotWrites.has(slot)) slotWrites.set(slot, []);
      slotWrites.get(slot).push(inst.wordIndex);
    }
  }

  // For each word index, compute live slots
  for (let i = 0; i < n; i++) {
    const wi = instrs[i].wordIndex;
    const live = new Set();

    for (const [slot, writes] of slotWrites) {
      // Find the most recent write at or before wi
      let lastWrite = -1;
      for (const w of writes) {
        if (w <= wi) lastWrite = w;
        else break;
      }
      if (lastWrite < 0) continue; // slot not yet written

      // Find the next write after lastWrite
      let nextWrite = Infinity;
      for (const w of writes) {
        if (w > lastWrite) { nextWrite = w; break; }
      }

      // Find reads between lastWrite and nextWrite
      const reads = slotReads.get(slot) || [];
      let lastRead = -1;
      for (const r of reads) {
        if (r > lastWrite && r < nextWrite) lastRead = r;
      }

      // Slot is live at wi if there's a read after wi within this lifetime
      if (lastRead >= wi) live.add(slot);
    }

    liveAt.set(wi, live);
  }

  return liveAt;
}

// Determine if a value written to slot at wordIdx is dead (never read again
// before being overwritten).
function isSlotValueDead(code, wordIdx, slot) {
  const STACK_ARGCNT_LOCAL = STACK_ARGCNT;
  let pc = 0;
  let w = 0;
  let found = false;

  while (pc < code.length) {
    const op = code[pc++];
    const argc = STACK_ARGCNT_LOCAL[op] ?? 0;
    const args = code.slice(pc, pc + argc);
    pc += argc;

    if (w === wordIdx && op === 6 && args[0] === slot) {
      found = true;
      continue;
    }

    if (found) {
      if (op === 6 && args[0] === slot) return true; // overwritten before any read
      if (op === 5 && args[0] === slot) return false; // read before overwrite
    }

    w++;
  }

  return true; // no read before end of code
}

module.exports = { computeNewBindingPoints, computeSlotLiveness, isSlotValueDead };
