# Clyde Next — Opcode Support Matrix

This document lists every Clyde VM opcode, its decoded operands, stack behavior,
side effects, current implementation status in Clyde Next, and test coverage.

## Opcode Reference

| Op | Name | Operands | Stack Inputs | Stack Outputs | Side Effects | Status | Test Coverage |
|----|------|----------|--------------|---------------|--------------|--------|---------------|
| 0 | NOP | none | none | none | None | HANDLED | test_next.js |
| 1 | PUSH_NIL | none | none | nil | None | HANDLED | test_next.js |
| 2 | PUSH_TRUE | none | none | true | None | HANDLED | test_next.js |
| 3 | PUSH_FALSE | none | none | false | None | HANDLED | test_next.js |
| 4 | PUSH_K | K index | none | constant | None | HANDLED | test_next.js |
| 5 | LOAD_L | slot | none | local value | Reads binding | HANDLED | test_next.js |
| 6 | STORE_L | slot | value | none | Writes binding | HANDLED | test_next.js |
| 7 | LOAD_G | K index | none | global value | None | HANDLED | test_next.js |
| 8 | STORE_G | K index | value | none | Writes global | HANDLED | test_next.js |
| 9 | ADD | none | a, b | a + b | None | HANDLED | test_next.js |
| 10 | SUB | none | a, b | a - b | None | HANDLED | test_next.js |
| 11 | MUL | none | a, b | a * b | None | HANDLED | test_next.js |
| 12 | DIV | none | a, b | a / b | None | HANDLED | test_next.js |
| 13 | MOD | none | a, b | a % b | None | HANDLED | test_next.js |
| 14 | POW | none | a, b | a ^ b | None | HANDLED | test_next.js |
| 15 | CONCAT | none | a, b | a .. b | None | HANDLED | test_next.js |
| 16 | EQ | none | a, b | a == b | None | HANDLED | test_next.js |
| 17 | NE | none | a, b | a ~= b | None | HANDLED | test_next.js |
| 18 | LT | none | a, b | a < b | None | HANDLED | test_next.js |
| 19 | LE | none | a, b | a <= b | None | HANDLED | test_next.js |
| 20 | GT | none | a, b | a > b | None | HANDLED | test_next.js |
| 21 | GE | none | a, b | a >= b | None | HANDLED | test_next.js |
| 22 | AND | none | a, b | a and b | Short-circuit | HANDLED | test_next.js |
| 23 | OR | none | a, b | a or b | Short-circuit | HANDLED | test_next.js |
| 24 | NOT | none | a | not a | None | HANDLED | test_next.js |
| 25 | UNM | none | a | -a | None | HANDLED | test_next.js |
| 26 | LEN | none | a | #a | None | HANDLED | test_next.js |
| 27 | NEW_TABLE | none | none | table | Creates table binding | HANDLED | test_next.js |
| 28 | GET_TABLE | none | obj, key | obj[key] | None | HANDLED | test_next.js |
| 29 | SET_TABLE | none | obj, key, value | none | Mutates table | HANDLED | test_next.js |
| 30 | CALL | nArgs | f, args... | call result | May have side effects | HANDLED | test_next.js |
| 31 | RETURN | nRet | values... | none | Returns from function | HANDLED | test_next.js |
| 32 | JMP | target | none | none | Control flow | WARNING | controlflow.js |
| 33 | JMP_F | target | cond | none | Conditional jump | WARNING | controlflow.js |
| 34 | POP | n | n values | none | Stack cleanup | HANDLED | test_next.js |
| 35 | CLOSURE | proto index | none | function | Creates closure | HANDLED | test_next.js |
| 36 | DUP | none | value | value, value | None | HANDLED | test_next.js |
| 37 | LOAD_UPVAL | index | none | upvalue | Reads upvalue | HANDLED | test_next.js |
| 38 | STORE_UPVAL | index | value | none | Writes upvalue | HANDLED | test_next.js |
| 39 | CALL_MULTI | nArgs | f, args... | results | May have side effects | PUSHES NIL | test_next.js |
| 40 | LOAD_VARARG | n | none | vararg values | Reads vararg | HANDLED | test_next.js |
| 41 | TAILCALL | nArgs | f, args... | result | Tail call | PUSHES NIL | test_next.js |
| 42 | FORPREP | none | init, limit, step | none | Loop init | UNHANDLED | None |
| 43 | FORLOOP | none | var, limit, step | var | Loop step | UNHANDLED | None |
| 44 | CONCAT_MULTI | none | values... | result | None | UNHANDLED | None |
| 45 | PUSH_NILS | n | none | n×nil | None | HANDLED | test_next.js |
| 46 | MARK | index | none | marker | Stack marker | HANDLED | test_next.js |
| 47 | CALL_DYNAMIC | none | f, args... | result | Dynamic call | PUSHES NIL | test_next.js |
| 48 | IDIV | none | a, b | a // b | None | HANDLED | test_next.js |
| 49 | CLOSE_UPVAL | none | none | none | Closes upvalues | HANDLED | test_next.js |
| 50 | SETLIST | none | table, values | none | List field set | UNHANDLED | None |
| 51 | SWAP | none | a, b | b, a | None | HANDLED | test_next.js |
| 52 | NAMECALL | nArgs | obj, method, args... | method result | Method call | HANDLED | test_next.js |
| 53 | TFOR | none | f, state, var | iter values | Generic for iter | UNHANDLED | None |
| 54 | PCALL | none | f, args... | ok, result | Protected call | PUSHES NIL+BOOL | test_next.js |
| 55 | XPCALL | none | f, err, args... | ok, result | Protected call | PUSHES NIL+BOOL | test_next.js |
| 56 | ITER_PREP | none | none | none | For-in prep | UNHANDLED | None |
| 57 | SO_ADD_LLL | slotD, slotA, slotB | slotA, slotB | slotD := A+B | Writes slot | HANDLED | test_next.js |
| 58 | SO_SUB_LLL | slotD, slotA, slotB | slotA, slotB | slotD := A-B | Writes slot | HANDLED | test_next.js |
| 59 | SO_MUL_LLL | slotD, slotA, slotB | slotA, slotB | slotD := A*B | Writes slot | HANDLED | test_next.js |
| 60 | SO_LOADK_L | slotD, K idx | none | slotD := K | Writes slot | HANDLED | test_next.js |
| 61 | SO_MOVE_LL | slotD, slotA | slotA | slotD := A | Writes slot | HANDLED | test_next.js |
| 62 | SO_ADD_LLK | slotD, slotA, K idx | slotA, K | slotD := A+K | Writes slot | HANDLED | test_next.js |
| 63 | SO_CONCAT_LLL | slotD, slotA, slotB | slotA, slotB | slotD := A..B | Writes slot | HANDLED | test_next.js |
| 64 | SO_TOP | none | none | top value | None | UNHANDLED | None |
| 65 | SO_STACKREAD | slot | slot value | slot value | Reads slot | HANDLED | test_next.js |
| 66 | SO_BXOR | none | a, b | a ~ b | None | UNHANDLED | None |
| 67 | CTX_LOAD | slot | none | slot value | Reads slot | HANDLED | test_next.js |
| 68 | UNKNOWN_68 | none | none | none | Treated as NOP | HANDLED | test_next.js |
| 69-75 | OP_69-OP_75 | unknown | unknown | unknown | Unknown | UNHANDLED | None |
| 76 | UNKNOWN_76 | unknown | unknown | unknown | Unknown | UNHANDLED | None |

## Status Legend

- **HANDLED** — Opcode has a case in the IR builder and produces correct IR
- **WARNING** — Opcode is handled but emits a warning (e.g., jumps deferred to control-flow)
- **PUSHES NIL** — Opcode is handled but pushes nil (result not modeled)
- **UNHANDLED** — No case in IR builder; produces "Unhandled opcode" error

## Stack Value Tracking

Clyde Next tracks expressions on the VM stack rather than emitting one
statement per instruction. Each stack entry is an IR expression node:

- **Constants**: nil, bool, num, str
- **Names**: variable references resolved to Binding objects
- **Bin/Un**: arithmetic, comparison, boolean, unary expressions
- **Index**: table field access (obj[key])
- **Call**: function calls (f(args))
- **Method**: method calls (obj:method(args))
- **Table**: table constructors ({k = v, ...})
- **Func**: function expressions (function(p) ... end)

### Table Identity Tracking

Tables are tracked via Binding objects. When NEW_TABLE creates a table,
a Binding is created and the table expression is pushed onto the stack.
Subsequent GET_TABLE/SET_TABLE operations use the Binding reference,
preserving table identity across stack operations.

### Known Limitation

Self-referential table patterns (e.g., `t[t] = t`) are preserved as-is
rather than being "corrected" to guessed variable names. This is valid
Lua but semantically suspicious and may indicate a decompilation artifact.

## Slot Lifetime Analysis

VM slots are often reused for unrelated values (e.g., `l0 = service`,
then `l0 = {}`). Clyde Next performs slot lifetime analysis:

1. **Pre-scan**: Find maximum slot number used by STORE_L/LOAD_L
2. **Binding points**: Every STORE_L after the first write to a slot
   creates a new Binding (old value is dead when overwritten)
3. **nextLocalSlot**: Starts at maxSlot+1 to avoid collisions with STORE_L slots
4. **Binding stacks**: Per-slot stack of {wordIndex, Binding} for correct
   LOAD_L resolution at any point in the instruction stream

## Maximum V2 Support

Maximum V2 fixtures use a multi-stage decoding pipeline:

1. **decodeMaximumStub** / **peelStub**: Extract outer payload
2. **peelNested**: Extract nested payload
3. **peelCipher**: Decrypt inner cipher
4. **liftMaskedCore** (legacy backend): Lift inner VM to Lua
5. **Fallback**: Full legacy `deobfuscateClyde` as final resort

Supported fixtures:
- `stack-v2-site-maximum.lua` (via decodeMaximumStub path)
- `stack-v2-attached-maximum.lua` (via peelStub path)
- `max-v2-binary.lua` (via legacy deobfuscator fallback)

## Files

- `decoder.js` — Protection layer decoding + Maximum V2 fallback
- `ir/builder.js` — Stack VM simulation and IR construction
- `ir/slotlifetime.js` — VM slot lifetime analysis
- `ir/optimize.js` — Redundant/dead store elimination, local consolidation
- `analysis/scope.js` — Lexical scope analysis
- `analysis/dataflow.js` — Data-flow analysis (def-use, copy propagation)
- `reconstruction/controlflow.js` — Control-flow reconstruction
- `reconstruction/expressions.js` — Expression reconstruction
- `reconstruction/functions.js` — Function/closure reconstruction
- `reconstruction/tables.js` — Table reconstruction
- `naming/semantic.js` — Evidence-based semantic naming
- `emitter/lua.js` — Lua/Luau source emission
- `validation/semantic.js` — Syntax and semantic validation
- `diagnostics/index.js` — Undeclared/unassigned diagnostics
