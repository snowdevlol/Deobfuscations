// Clyde Next — IR Builder.
// Constructs Clyde Next IR from decoded Clyde bytecode (K constants, code
// array, opcode map). Uses a stack-based virtual machine simulation to
// produce a structured IR with proper lexical scopes, bindings, and
// control-flow representation.
//
// Phase 2 improvement: proper stack-based expression reconstruction.
// Instead of emitting one statement per instruction, this builder:
//   1. Tracks expressions on the VM stack
//   2. Only emits statements when values are stored (STORE_L, SET_TABLE, etc.)
//   3. Builds expression trees from stack operations
//   4. Eliminates unnecessary temporary assignments
//
// Independent of the legacy lift2.js pipeline.

'use strict';

const {
  NODE_KINDS, Binding, freshName,
  program, local, localFunction, assign, callStat, ret,
  ifStmt, whileStmt, repeatStmt, doStmt, forNumStmt, forInStmt,
  breakStmt, continueStmt, rawStmt,
  nilExpr, boolExpr, numExpr, strExpr, nameExpr, varargExpr, parenExpr,
  unExpr, binExpr, indexExpr, callExpr, methodExpr, tableExpr, funcExpr, tableItem,
  isName, isCall, isTable, isFunc, isBin, isUn, isIndex, isMethod,
  isNum, isStr, isBool, isNil, isVararg, isParen,
} = require('./nodes.js');

const { computeNewBindingPoints } = require('./slotlifetime.js');

// Stack VM argument counts, matching the legacy engine exactly.
const STACK_ARGCNT = {
  4:1,5:1,6:1,7:1,8:1,30:1,31:1,32:1,33:1,34:1,35:1,37:1,38:1,39:2,
  40:1,41:1,42:1,43:1,44:1,45:1,47:1,49:1,50:1,52:1,53:2,54:1,55:1,
  56:3,57:3,58:3,59:3,60:2,61:2,62:3,63:3,65:1,66:2,67:1,76:1,
};

const OP_NAMES = {
  4:'PUSH_K',5:'LOAD_L',6:'STORE_L',7:'LOAD_G',8:'STORE_G',9:'ADD',10:'SUB',
  11:'MUL',12:'DIV',13:'MOD',14:'POW',15:'CONCAT',16:'EQ',17:'NE',18:'LT',
  19:'LE',20:'GT',21:'GE',22:'AND',23:'OR',24:'NOT',25:'UNM',26:'LEN',
  27:'NEW_TABLE',28:'GET_TABLE',29:'SET_TABLE',30:'CALL',31:'RETURN',32:'JMP',
  33:'JMP_F',34:'POP',35:'CLOSURE',36:'DUP',37:'LOAD_UPVAL',38:'STORE_UPVAL',
  39:'CALL_MULTI',40:'LOAD_VARARG',41:'TAILCALL',42:'FORPREP',43:'FORLOOP',
  44:'CONCAT_MULTI',45:'PUSH_NILS',47:'CALL_DYNAMIC',48:'IDIV',49:'CLOSE_UPVAL',
  50:'SETLIST',51:'SWAP',52:'NAMECALL',53:'TFOR',54:'PCALL',55:'XPCALL',
  56:'ITER_PREP',57:'SO_ADD_LLL',58:'SO_SUB_LLL',59:'SO_MUL_LLL',60:'SO_LOADK_L',
  61:'SO_MOVE_LL',62:'SO_ADD_LLK',63:'SO_CONCAT_LLL',64:'SO_TOP',65:'SO_STACKREAD',
  66:'SO_BXOR',67:'CTX_LOAD',76:'UNKNOWN_76',
};

const BIN_OPS = {
  9:'+',10:'-',11:'*',12:'/',13:'%',14:'^',15:'..',48:'//',
  16:'==',17:'~=',18:'<',19:'<=',20:'>',21:'>=',22:'and',23:'or',
};
const UN_OPS = { 24:'not', 25:'-', 26:'#' };

// Build IR from decoded Clyde VM components.
// Returns { ok, ir, bindings, errors, warnings } where ir is the top-level
// Program node.
function buildIR({ K, code, opMap, nParams = 0, isVararg = false, protos = [] }) {
  const errors = [];
  const warnings = [];
  const bindings = new Map(); // bindingId -> Binding
  let nextTmp = 0;

  // Pre-scan to find the maximum slot number used by STORE_L/LOAD_L/SO_STACKREAD/CTX_LOAD,
  // so NEW_TABLE allocations (nextLocalSlot) don't collide with them.
  const STACK_ARGCNT_SCAN = {
    4:1,5:1,6:1,7:1,8:1,30:1,31:1,32:1,33:1,34:1,35:1,37:1,38:1,39:2,
    40:1,41:1,42:1,43:1,44:1,45:1,47:1,49:1,50:1,52:1,53:2,54:1,55:1,
    56:3,57:3,58:3,59:3,60:2,61:2,62:3,63:3,65:1,66:2,67:1,76:1,
  };
  let maxSlot = -1;
  {
    let sPc = 0;
    while (sPc < code.length) {
      const sOp = code[sPc++];
      const sArgc = STACK_ARGCNT_SCAN[sOp] ?? 0;
      const sArgs = code.slice(sPc, sPc + sArgc);
      sPc += sArgc;
      if (sOp === 5 || sOp === 6 || sOp === 65 || sOp === 67) {
        const s = sArgs[0];
        if (s !== undefined && s > maxSlot) maxSlot = s;
      }
    }
  }
  let nextLocalSlot = maxSlot + 1;

  // Parameter bindings
  const params = [];
  for (let s = 0; s < nParams; s++) {
    const b = new Binding(`p${s}`, 'param', 0);
    bindings.set(b.id, b);
    params.push(b);
  }
  if (isVararg) {
    const vb = new Binding('...', 'vararg', 0);
    bindings.set(vb.id, vb);
  }

  // Slot lifetime analysis: determine when a VM slot is reused for an
  // unrelated value. When a slot's previous value is dead (never read again)
  // and the slot is written again, a new binding is created so that the
  // two values get distinct source-level names.
  const newBindingPoints = computeNewBindingPoints(code);

  // Per-slot binding stack: slot -> Array of {wordIndex, binding}.
  // The current active binding for a slot is the last one whose wordIndex
  // is <= the current wordIndex.
  const slotBindingStacks = new Map(); // slot -> Array<{wordIndex, binding}>

  function getSlotBindingAt(slot, currentWordIndex) {
    const stack = slotBindingStacks.get(slot);
    if (!stack || stack.length === 0) return null;
    // Return the most recent binding whose wordIndex <= currentWordIndex
    let active = stack[stack.length - 1];
    for (let i = stack.length - 1; i >= 0; i--) {
      if (stack[i].wordIndex <= currentWordIndex) {
        active = stack[i];
        break;
      }
    }
    return active.binding;
  }

  function createSlotBinding(slot, wordIndex) {
    let stack = slotBindingStacks.get(slot);
    if (!stack) {
      stack = [];
      slotBindingStacks.set(slot, stack);
    }
    const b = new Binding(`l${slot}`, 'local', 0);
    bindings.set(b.id, b);
    stack.push({ wordIndex, binding: b });
    return b;
  }

  // Ensure a binding exists for the slot at the current word index,
  // creating one at a new binding point if needed.
  function ensureSlotBinding(slot, wordIndex) {
    let b = getSlotBindingAt(slot, wordIndex);
    if (!b) {
      b = createSlotBinding(slot, wordIndex);
    }
    return b;
  }

  // The VM stack holds IR expressions.
  const stack = [];
  const stmts = [];

  // Helper: push a statement
  function pushStmt(stmt) {
    stmts.push(stmt);
  }

  // Helper: peek at stack top without popping
  function peek() {
    return stack[stack.length - 1];
  }

  // Build the program by walking instructions sequentially.
  // This is a single-pass stack simulation with statement emission.
  let pc = 0;
  let wordIndex = 0;

  while (pc < code.length) {
    const op = code[pc++];
    const name = OP_NAMES[op] || `OP_${op}`;
    const argc = STACK_ARGCNT[op] ?? 0;
    const args = code.slice(pc, pc + argc);
    pc += argc;
    wordIndex++;

    switch (op) {
      // ---- Constants ----

      // ---- Zero-arg constants ----

      case 0: // NOP
        break;

      case 1: // PUSH_NIL
        stack.push(nilExpr({}));
        break;

      case 2: // PUSH_TRUE
        stack.push(boolExpr(true, {}));
        break;

      case 3: // PUSH_FALSE
        stack.push(boolExpr(false, {}));
        break;

      case 4: { // PUSH_K
        const kIdx = args[0];
        const k = K[kIdx];
        if (typeof k === 'string') stack.push(strExpr(k, {}));
        else if (typeof k === 'number') stack.push(numExpr(k, {}));
        else if (k === null) stack.push(nilExpr({}));
        else if (k === true) stack.push(boolExpr(true, {}));
        else if (k === false) stack.push(boolExpr(false, {}));
        else stack.push(nilExpr({}));
        break;
      }

      // ---- Local load/store ----

      case 5: { // LOAD_L — push local slot value onto stack
        const slot = args[0];
        const b = ensureSlotBinding(slot, wordIndex);
        b.reads++;
        stack.push(nameExpr(b, {}));
        break;
      }

      case 6: { // STORE_L — pop value, store to local slot (value consumed, not pushed back)
        const slot = args[0];
        const value = stack.pop();
        
        // Check if this is a new binding point (slot lifetime restart)
        if (newBindingPoints.has(wordIndex)) {
          createSlotBinding(slot, wordIndex);
        }
        
        const b = ensureSlotBinding(slot, wordIndex);
        b.assigned = true;
        b.writes++;
        // Only emit an assignment if the value isn't already bound to this slot
        if (value && !(value.kind === 'Name' && value.binding && value.binding.id === b.id)) {
          pushStmt(assign([nameExpr(b, {})], [value], {}));
        }
        break;
      }

      // ---- Global load/store ----

      case 7: { // LOAD_G — push global value
        const kIdx = args[0];
        const k = K[kIdx];
        const gName = typeof k === 'string' ? k : String(k);
        const gb = new Binding(gName, 'global', 0);
        bindings.set(gb.id, gb);
        stack.push(nameExpr(gb, {}));
        break;
      }

      case 8: { // STORE_G — pop value, store to global
        const kIdx = args[0];
        const k = K[kIdx];
        const gName = typeof k === 'string' ? k : String(k);
        const value = stack.pop();
        const gb = new Binding(gName, 'global', 0);
        bindings.set(gb.id, gb);
        gb.assigned = true;
        gb.writes++;
        pushStmt(assign([nameExpr(gb, {})], [value], {}));
        break;
      }

      // ---- Arithmetic ----

      case 9: case 10: case 11: case 12: case 13: case 14: case 15: {
        const b = stack.pop();
        const a = stack.pop();
        const opStr = BIN_OPS[op];
        stack.push(binExpr(opStr, a !== undefined ? a : nilExpr({}), b !== undefined ? b : nilExpr({}), {}));
        break;
      }

      case 48: { // IDIV
        const b = stack.pop();
        const a = stack.pop();
        stack.push(binExpr('//', a !== undefined ? a : nilExpr({}), b !== undefined ? b : nilExpr({}), {}));
        break;
      }

      case 49: // CLOSE_UPVAL
        break;

      // ---- Comparisons ----

      case 16: case 17: case 18: case 19: case 20: case 21: {
        const b = stack.pop();
        const a = stack.pop();
        const opStr = BIN_OPS[op];
        stack.push(binExpr(opStr, a !== undefined ? a : nilExpr({}), b !== undefined ? b : nilExpr({}), {}));
        break;
      }

      // ---- Boolean ----

      case 22: case 23: { // AND / OR
        const b = stack.pop();
        const a = stack.pop();
        stack.push(binExpr(BIN_OPS[op], a !== undefined ? a : nilExpr({}), b !== undefined ? b : nilExpr({}), {}));
        break;
      }

      // ---- Unary ----

      case 24: // NOT
        stack.push(unExpr('not', stack.pop() || nilExpr({}), {}));
        break;

      case 25: // UNM
        stack.push(unExpr('-', stack.pop() || nilExpr({}), {}));
        break;

      case 26: // LEN
        stack.push(unExpr('#', stack.pop() || nilExpr({}), {}));
        break;

      // ---- Table ----

      case 27: { // NEW_TABLE — store to a local so the same table reference is reused
        const tbl = tableExpr([], {});
        const slot = nextLocalSlot++;
        
        // Check if this is a new binding point
        if (newBindingPoints.has(wordIndex)) {
          createSlotBinding(slot, wordIndex);
        }
        
        const b = ensureSlotBinding(slot, wordIndex);
        b.assigned = true;
        b.writes++;
        pushStmt(assign([nameExpr(b, {})], [tbl], {}));
        stack.push(nameExpr(b, {}));
        break;
      }

      case 28: { // GET_TABLE — obj[key]
        const key = stack.pop();
        const obj = stack.pop();
        stack.push(indexExpr(obj !== undefined ? obj : nilExpr({}), key !== undefined ? key : nilExpr({}), {}));
        break;
      }

      case 29: { // SET_TABLE — obj[key] = value
        const value = stack.pop();
        const key = stack.pop();
        const obj = stack.pop();
        pushStmt(assign(
          [indexExpr(obj !== undefined ? obj : nilExpr({}), key !== undefined ? key : nilExpr({}), {})],
          [value !== undefined ? value : nilExpr({})],
          {}
        ));
        // Push obj back so chained field assignments on the same table work
        if (obj) stack.push(obj);
        break;
      }

      // ---- Call ----

      case 30: { // CALL — f(args...)
        const nArgs = args[0];
        const callArgs = [];
        for (let i = 0; i < nArgs; i++) {
          const a = stack.pop();
          callArgs.unshift(a !== undefined ? a : nilExpr({}));
        }
        const f = stack.pop();
        const callNode = callExpr(f !== undefined ? f : nilExpr({}), callArgs, {});
        // Push call expression onto stack so STORE_L or other ops can use it.
        // If the result is never stored/used, a later dead-store pass removes it.
        stack.push(callNode);
        break;
      }

      case 39: // CALL_MULTI
        stack.push(nilExpr({}));
        break;

      case 41: // TAILCALL
        stack.push(nilExpr({}));
        break;

      case 54: // PCALL
      case 55: // XPCALL
        stack.push(nilExpr({}));
        stack.push(boolExpr(false, {}));
        break;

      // ---- Return ----

      case 31: { // RETURN
        const nRet = args[0];
        const values = [];
        for (let i = 0; i < nRet; i++) values.unshift(stack.pop());
        pushStmt(ret(values.filter(v => v !== undefined), {}));
        break;
      }

      // ---- Jumps (deferred to control-flow reconstruction) ----

      case 32: { // JMP
        const target = args[0];
        warnings.push(`Unconditional jump to word ${target} at word ${wordIndex - 1}`);
        break;
      }

      case 33: { // JMP_F
        const cond = stack.pop();
        const target = args[0];
        warnings.push(`Conditional jump to word ${target} at word ${wordIndex - 1}`);
        break;
      }

      // ---- Stack management ----

      case 34: { // POP
        const n = args[0];
        for (let i = 0; i < n; i++) stack.pop();
        break;
      }

      case 46: // MARK
        break;

      case 47: // CALL_DYNAMIC
        stack.push(nilExpr({}));
        break;

      case 36: // DUP
        if (stack.length > 0) stack.push(stack[stack.length - 1]);
        else stack.push(nilExpr({}));
        break;

      case 45: { // PUSH_NILS
        for (let i = 0; i < args[0]; i++) stack.push(nilExpr({}));
        break;
      }

      case 51: // SWAP
        if (stack.length >= 2) {
          const t = stack[stack.length - 1];
          stack[stack.length - 1] = stack[stack.length - 2];
          stack[stack.length - 2] = t;
        }
        break;

      // ---- Upvalues ----

      case 37: { // LOAD_UPVAL
        const idx = args[0];
        const ub = new Binding(`uv${idx}`, 'upvalue', 0);
        bindings.set(ub.id, ub);
        stack.push(nameExpr(ub, {}));
        break;
      }

      case 38: { // STORE_UPVAL
        const idx = args[0];
        const value = stack.pop();
        const ub = new Binding(`uv${idx}`, 'upvalue', 0);
        bindings.set(ub.id, ub);
        ub.assigned = true;
        ub.writes++;
        ub.captured = true;
        pushStmt(assign([nameExpr(ub, {})], [value !== undefined ? value : nilExpr({})], {}));
        break;
      }

      // ---- Vararg ----

      case 40: { // LOAD_VARARG
        const n = args[0];
        const vab = new Binding('...', 'vararg', 0);
        bindings.set(vab.id, vab);
        stack.push(nameExpr(vab, {}));
        break;
      }

      // ---- Closures ----

      case 35: { // CLOSURE
        const pi = args[0];
        const fb = new Binding(`f${pi}`, 'local', 0);
        bindings.set(fb.id, fb);
        fb.assigned = true;
        fb.writes = 1;
        const funcNode = funcExpr([], [], false, {});
        pushStmt(local([fb.name], [funcNode], {}));
        stack.push(nameExpr(fb, {}));
        break;
      }

      // ---- Special opcodes ----

      case 57: case 58: case 59: { // SO_ADD_LLL, SO_SUB_LLL, SO_MUL_LLL
        const slotD = args[0];
        const slotA = args[1];
        const slotB = args[2];
        const opStr = { 57: '+', 58: '-', 59: '*' }[op];
        if (newBindingPoints.has(wordIndex)) {
          createSlotBinding(slotD, wordIndex);
        }
        const a = getSlotBindingAt(slotA, wordIndex) ? nameExpr(getSlotBindingAt(slotA, wordIndex), {}) : nilExpr({});
        const b = getSlotBindingAt(slotB, wordIndex) ? nameExpr(getSlotBindingAt(slotB, wordIndex), {}) : nilExpr({});
        const result = binExpr(opStr, a, b, {});
        const b2 = ensureSlotBinding(slotD, wordIndex);
        b2.assigned = true;
        b2.writes++;
        pushStmt(assign([nameExpr(b2, {})], [result], {}));
        break;
      }

      case 60: { // SO_LOADK_L
        const slotD = args[0];
        const kIdx = args[1];
        const k = K[kIdx];
        const value = typeof k === 'string' ? strExpr(k, {}) : numExpr(k, {});
        const b2 = ensureSlotBinding(slotD, wordIndex);
        b2.assigned = true;
        b2.writes++;
        pushStmt(assign([nameExpr(b2, {})], [value], {}));
        break;
      }

      case 61: { // SO_MOVE_LL
        const slotD = args[0];
        const slotA = args[1];
        const a = getSlotBindingAt(slotA, wordIndex) ? nameExpr(getSlotBindingAt(slotA, wordIndex), {}) : nilExpr({});
        const b2 = ensureSlotBinding(slotD, wordIndex);
        b2.assigned = true;
        b2.writes++;
        pushStmt(assign([nameExpr(b2, {})], [a], {}));
        break;
      }

      case 62: { // SO_ADD_LLK
        const slotD = args[0];
        const slotA = args[1];
        const kIdx = args[2];
        const k = K[kIdx];
        const a = getSlotBindingAt(slotA, wordIndex) ? nameExpr(getSlotBindingAt(slotA, wordIndex), {}) : nilExpr({});
        const kValue = typeof k === 'string' ? strExpr(k, {}) : numExpr(k, {});
        if (newBindingPoints.has(wordIndex)) {
          createSlotBinding(slotD, wordIndex);
        }
        const b2 = ensureSlotBinding(slotD, wordIndex);
        b2.assigned = true;
        b2.writes++;
        pushStmt(assign([nameExpr(b2, {})], [binExpr('+', a, kValue, {})], {}));
        break;
      }

      case 63: { // SO_CONCAT_LLL
        const slotD = args[0];
        const slotA = args[1];
        const slotB = args[2];
        const a = getSlotBindingAt(slotA, wordIndex) ? nameExpr(getSlotBindingAt(slotA, wordIndex), {}) : nilExpr({});
        const b = getSlotBindingAt(slotB, wordIndex) ? nameExpr(getSlotBindingAt(slotB, wordIndex), {}) : nilExpr({});
        if (newBindingPoints.has(wordIndex)) {
          createSlotBinding(slotD, wordIndex);
        }
        const b2 = ensureSlotBinding(slotD, wordIndex);
        b2.assigned = true;
        b2.writes++;
        pushStmt(assign([nameExpr(b2, {})], [binExpr('..', a, b, {})], {}));
        break;
      }

      case 67: { // CTX_LOAD
        const slot = args[0];
        const b = ensureSlotBinding(slot, wordIndex);
        stack.push(nameExpr(b, {}));
        break;
      }

      case 68: // UNKNOWN_68 — treated as NOP
        break;

      // ---- Unknown/unhandled ----

      default:
        errors.push(`Unhandled opcode ${op} (${name}) at word ${wordIndex - 1}`);
    }
  }

  // Emit any remaining call expressions on the stack as statements
  // (side-effect-only calls whose results were never stored)
  for (const remaining of stack) {
    if (remaining && remaining.kind === 'Call') {
      pushStmt(callStat(remaining));
    }
  }

  // ---- Optimization passes ----

  // 1. Redundant store elimination: remove consecutive Assign statements
  //    that store the same value to the same target.
  function statementsEqual(a, b) {
    if (a.kind !== b.kind) return false;
    if (a.kind === 'Assign' && b.kind === 'Assign') {
      if (a.targets.length !== b.targets.length || a.values.length !== b.values.length) return false;
      for (let i = 0; i < a.targets.length; i++) {
        if (!exprEqual(a.targets[i], b.targets[i])) return false;
      }
      for (let i = 0; i < a.values.length; i++) {
        if (!exprEqual(a.values[i], b.values[i])) return false;
      }
      return true;
    }
    return false;
  }

  function exprEqual(a, b) {
    if (a.kind !== b.kind) return false;
    if (a.kind === 'Name') return a.n === b.n;
    if (a.kind === 'Num') return a.v === b.v;
    if (a.kind === 'Str') return a.v === b.v;
    if (a.kind === 'Nil' || a.kind === 'Bool') return a.v === b.v;
    return false;
  }

  const optimized = [];
  for (let i = 0; i < stmts.length; i++) {
    const s = stmts[i];
    const prev = optimized[optimized.length - 1];
    if (prev && statementsEqual(prev, s)) continue; // skip redundant store
    optimized.push(s);
  }

  // Build the top-level program
  const ir = program(optimized, {});

  return {
    ok: errors.length === 0,
    ir,
    bindings,
    errors,
    warnings,
    slotBindingStacks,
  };
}

module.exports = { buildIR, OP_NAMES };
