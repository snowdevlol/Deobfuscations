'use strict';

/**
 * One rule table per build, and nothing shared between them.
 *
 * 2.x opcodes are not a standard: the numbers are drawn per build (`d[0xcdd3]`
 * is slot A in one file and something else in the next), so a table measured on
 * `2.0.5-beta` says nothing about `2.0.12-beta`. Applying it anyway is worse
 * than refusing, because the numbers overlap by accident — 2.0.12 uses 16, 48,
 * 70, 73, 83, 109, 126 and 216, and a table that calls 48 FORLOOP because that
 * is what it is in 2.0.5 would emit a chunk that runs and behaves differently.
 *
 * So a table belongs to a version, a version is read from the chunk itself, and
 * a build with no complete table does not lift at all — it is not "mostly
 * lifted" with the gaps filled from its neighbour.
 *
 * `ops` is the emitter's vocabulary: opcode number → name, for a build where
 * every opcode the machine holds has a measured rule. `measured` is what is
 * known about a build whose rules are not finished; it is reported and it
 * refuses, and it never becomes an `ops` table.
 */

/** 2.0.5-beta: measured by walking the dispatch, every jump target a literal. */
const OPS_2_0_5 = {
  0: 'NEWTABLE', 20: 'GETTABLE', 29: 'CLOSURE', 32: 'CALL', 33: 'TFORPREP', 41: 'NOT', 42: 'LOADBOOL',
  48: 'FORLOOP', 60: 'TEST', 70: 'JUMP', 77: 'RETURN', 92: 'CONCAT',
  95: 'MOVE', 99: 'CLOSURE', 122: 'TFORLOOP', 125: 'SETLIST', 138: 'FORPREP',
  163: 'LOADINT', 213: 'NE', 216: 'CLOSE', 218: 'LOADNIL', 248: 'LOADK', 251: 'GETGLOBAL',
};

const BUILDS = {
  '2.0.5-beta': {
    label: '2.0.5-beta',
    complete: true,
    // Read statically: the dispatch is a comparison tree and every jump target
    // is a literal, so an opcode can be walked to its action state.
    measured: 'statically, by walking the dispatch tree',
    ops: OPS_2_0_5,
  },
  '2.0.12-beta': {
    label: '2.0.12-beta',
    complete: false,
    // Read by running it: every state computes its own successor with
    // arithmetic, so the action is the leaf that writes a register.
    measured: 'by running it, seven action bodies of the ten opcodes one run dispatches',
    // The shapes are known and the offsets are measured per opcode; the emitter
    // rules are not, so this is not a table the emitter may read.
    // The shapes, not the names, are what was measured, and every register an
    // instruction names is stored as `register + offset`. `unbias` is that
    // offset per operand position, measured — the closure's A is 59 because the
    // instruction at index 1 stores its function in r1 from a raw 60, and the
    // one at index 70 stores it in r5 from a raw 64.
    actions: {
      16: 'CONCAT', 62: 'GETTABLE', 70: 'GETGLOBAL', 73: 'CLOSURE',
      83: 'LOADK', 109: 'MOVE', 126: 'GETGLOBAL', 216: 'CALL',
    },
    // The vocubulary as a reader needs it: all ten opcodes one run measured,
    // including the two that name no register and therefore have no action body.
    // This is a naming table and nothing more; `ops` above stays empty because a
    // name is not a rule.
    names: {
      16: 'CONCAT', 48: 'FORLOOP', 62: 'GETTABLE', 70: 'GETGLOBAL', 73: 'CLOSURE',
      83: 'LOADK', 96: 'TEST', 109: 'MOVE', 126: 'GETTABUP', 216: 'CALL',
    },
    // No emitter table, and not because the registers are unknown: the call was
    // found by the register file. Op 216 reads a register that holds a function,
    // and its raw first operand is 22, 25 and 20 where those registers are 3, 6
    // and 1 — so A is `raw - 19`; its second operand is 24 or 25 against one and
    // two arguments, so B is `raw - 22`; its third is 65 with no results, so C is
    // `raw - 64`. What is missing is the rest of the machine: fifteen opcodes were
    // never dispatched, so a table written today would cover one program.
    ops: {},
    why: 'fifteen of the opcodes this machine holds were never dispatched by the sample, and the emitter rules for the ten it does dispatch are not written',
  },
};

function refusal(code, message, extra = {}) {
  return Object.assign(new Error(message), { code, ...extra });
}

/** The profile a build names, or null. Exact version: no nearest-match. */
function profileOf(version) {
  const key = String(version ?? '');
  if (!key) return null;
  return Object.prototype.hasOwnProperty.call(BUILDS, key) ? BUILDS[key] : null;
}

/**
 * Does any state compute where to go next with arithmetic?
 *
 * `2.0.5-beta` names every successor with a literal, so its dispatch is a tree
 * that can be walked. `2.0.12-beta` computes one — `b=n<o and 0x39b8f9aa/b or
 * 0x3439` — so nothing can be walked. Measured on both samples: 0 arithmetic
 * successors out of 1621 in 2.0.5, 1263 out of 4885 in 2.0.12.
 */
function routesByArithmetic(source) {
  const { statesOf } = require('./program');
  for (const body of statesOf(source).values()) {
    if (!Array.isArray(body)) continue;
    for (const line of body) {
      const target = /^\s*[A-Za-z_]\w*\s*=\s*(.+)$/.exec(line);
      if (!target) continue;
      const value = target[1].trim();
      if (/\band\b/.test(value) && /\bor\b/.test(value) && /[<>~]=?/.test(value)) return true;
    }
  }
  return false;
}

/**
 * Detect from the chunk, then choose.
 *
 * A banner names the build and wins. A machine that lost its banner (the
 * flattening rewrites it) says only `2.x`, and then the shape is the evidence:
 * literal successors and no arithmetic one is the build this table was measured
 * on. A chunk that computes its successors is never given that table, whatever
 * its opcodes happen to be.
 */
function forSource(source) {
  const version = require('./v2').versionOf(source);
  const profile = profileOf(version);
  if (profile) return { version, profile, evidence: 'banner' };
  if (version === '2.x' && !routesByArithmetic(source)) {
    return { version: '2.0.5-beta', profile: BUILDS['2.0.5-beta'], evidence: 'literal successors, no arithmetic one' };
  }
  return { version, profile: null, evidence: version ? 'no table for this build' : 'no version claimed' };
}

/**
 * The table to emit with, or a refusal that names the build.
 *
 * `opcodes` is what the program dispatches, so the refusal can name the opcode
 * that has no rule in the same words the unmapped-opcode refusal uses.
 */
function tableFor(version, opcodes = []) {
  const key = String(version ?? '');
  const profile = profileOf(key);
  if (!profile) {
    throw refusal('LIFT_VERSION_UNMEASURED', `no rule table has been measured for ${key || 'this build'}; the tables of another build cannot be applied to it`, { detail: key || null });
  }
  if (!profile.complete && !profile.experimental) {
    const missing = opcodes.find(opcode => !profile.ops[opcode]) ?? null;
    throw refusal('LIFT_VERSION_INCOMPLETE', `${profile.label}: ${profile.measured} — the emitter has a rule for ${Object.keys(profile.ops).length} of the ${opcodes.length} opcodes this program uses, and ${profile.why}`, { detail: profile.label, opcode: missing });
  }
  return profile.ops;
}

module.exports = { BUILDS, OPS_2_0_5, profileOf, forSource, tableFor, routesByArithmetic };
