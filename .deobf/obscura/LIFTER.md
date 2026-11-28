# From bytecode dump to runnable Lua — what actually stands in the way

The bot's `.obs` / `.obsc` output is a **bytecode dump**: block ids, raw opcodes,
operands. It is correct and complete for what it claims, but it is not source and
it cannot be executed. Making it "clean, readable, runnable" needs three gates,
not one. This note records what is already proven and what each gate requires.

## What the payload gives us (measured on the 1,008,822-byte sample)

| Fact | Evidence |
| --- | --- |
| 207 blocks, 20,673 instructions | `bot_adapter.py` dump header, `clean=207/207` |
| 101 handler bodies, one per opcode | `handlers.py` → `out/handlers.json` |
| 108-entry numeric opcode table (`laf`) | mined from the payload, `dispatch=direct` |
| 69 distinct raw opcodes used | counted over all 20,673 instructions |
| **36 distinct operations** behind them | independent decode, cross-checked per instruction |
| Handler bodies are plain Lua | e.g. `CLEAR_CELL`: `a=((a-…)%16777213*…)%16777213 laj[a]={}` |

So the program really is a small register VM with ~36 operations. That is the
good news: the ISA is small.

## Gate 1 — opcode semantics (partially solved)

Each instruction already carries its **handler slot** (`slot_for(op)`), and a
handler's body *is* the operation. The obstacle is naming them safely:

* 8 of the 69 raw opcodes change meaning with the VM's rolling state, so a
  static `raw → name` table would mislabel those instructions.
* Normalising handler bodies (identifiers → `ID`, numbers → `NUM`) yields 83
  unique fingerprints for 101 handlers, i.e. 11 collisions between handlers that
  differ only in which helper they call.

Neither is fatal, but a shipped table would be wrong on roughly a fifth of the
instructions. Rule-based classification of handler bodies (which cells they
read/write, whether they push to `lak`, pop via `ld()`, or loop) is the honest
route, and it must be validated instruction-by-instruction before any name is
printed.

## Gate 2 — constants and strings (open)

`CONSTANT` operands are numeric indices into a table the payload builds at run
time (`lae={}` plus a do-block, driven by `lck`/`lcl` and `_NST`). Strings in the
payload appear as `\ddd` escapes (164,618 of them in this sample). Until that
index → value mapping is reconstructed, a lifted program would contain
placeholders instead of the real strings — readable, but not runnable.

## Gate 3 — emission (open)

Only after 1 and 2: map blocks to `if`/`while`/`goto`, rebuild closures and
upvalues (`CLOSURE`/`GET_UPVALUE`/`SET_UPVALUE`), and reproduce the calling
convention (`CALL`, `CALL_GROUP`, `RETURN*`). The output must then be checked by
`luac`/`luau-ast` and, where possible, diffed against the dump.

## Milestones

1. **Semantic table** — classify all 101 handlers, validate every instruction,
   print `op100 CONSTANT` instead of `op100`. Additive: the dump stays honest.
2. **Constants** — reconstruct `lae` index → value, so operands print as real
   strings/numbers.
3. **Lifter** — emit Lua per function, validate syntax, keep the dump as a
   sidecar.
4. **Verification** — run `luac -p`, then compare structure with the dump.

Nothing in milestones 1–2 executes the payload; milestone 3 emits text, and
`luac -p` only parses it.

## What we will not do

* Ship names the data does not support (the 8 state-dependent opcodes).
* Run the protected payload or its handler bodies to learn semantics.
* Present a lifted candidate as the original source: it is a reconstruction and
  is labelled as such.
