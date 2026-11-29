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

## Gate 1 — opcode semantics (milestone 1 delivered, per build)

**Status:** shipped. `opcode_names.json` maps a build fingerprint
(`sha256(laf | lck | lcl)`) to the opcodes of that build that resolve to exactly
one operation. For build `f3899dd789f7` that is 61 of 69 opcodes; the remaining 8
decode to two different operations depending on VM state, so they keep their
number. A build whose fingerprint is not in the table prints no names at all —
never a guess.

```
; build=f3899dd789f7 named_ops=61 (unnamed opcodes keep their number; …)
  00001  op57     CLEAR_CELL               slot21     5914389        0
  00004  op100    CONSTANT                 slot8         3259        0
```

The names are cross-checked against an independent decode of the same build,
instruction by instruction, over all 20,673 instructions. What remains for this
gate is a *portable* table derived from handler structure, so that a new build
gets names without a prior decode.

### Why the first pass was not shipped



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

## Gate 2 — constants and strings (strings done, numbers open)

**Strings: shipped.** Obscura stores its own literals as decimal escapes XORed
with `241` (`lch` in the payload is `lz(lj(byte, 241))`). Decoding every literal
recovers the payload's readable strings — `pcall`, `gethook`, `integrity`,
`http_request`, and the runtime banner
`Detected and blocked by Obscura | https://obscuravm.com | discord.gg/ obscuravm`.
The bot now attaches them as `*.strings.txt` beside the dump (24 literals for this
payload; strings the loader assembles at run time are not literals and are absent).

**Numbers: open.** Each block has its own constant blob (`nyt="…"`, 207 blobs for
207 blocks). The operand of a `CONSTANT` instruction is a byte offset into that
block's blob, and the tag byte is `0` for every one of the 3,086 constant uses in
this build — validated with zero out-of-range offsets, so the mapping is proven.
Turning a tag-0 record into its value needs `lcs`/`lcq` and the rolling state
`lgi`, which is the remaining work.

### What was tried for the numeric values (negative result, recorded)

1. Re-implemented the payload's own keystream: `_ksbase`, `_nc` (uses `_NST`),
   `_chn` (uses the 17,333,050-entry `_HC` ladder), `lcq` and `lcs`.
2. Read the tag-0 record layout from `lh`: three big-endian 3-byte fields
   (`hi`, `mid`, `lo`), value = `lcs(mid, hi + ip*217 + lgi + lgj, 7) - lo`.
3. Solved for the state term directly: with a known value from an independent
   decode (`CONSTANT 4984 → 23194219662`) the required `lcq(K,7)` was fixed, and
   `K` was searched over 1…400,000. **No hit.** So either the sample's blob is not
   the first blob of the file, or the byte order/state model differs. Recording
   this stops the next attempt from repeating the same search.

Next concrete step: derive `_dop`/`lgi` from the payload's own `lfg` decoder and
validate on an instruction whose block and blob are unambiguous, then widen.

### Original notes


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

## Where the lifter stands

Built and verified, all static:

1. **Front end** — blocks, instructions, operands, the literal table, the
   constant blobs (207 blocks / 20,673 instructions / 3,086 constant uses).
2. **Opcode resolution** — `laf` (108 slots, 81 used) ties each opcode to a
   handler id, and `lah[...]` bodies give the exact Lua the VM would call
   (`handlers.py`: `opcode_table`, `handler_bodies`, `handler_effects`).
3. **Stack discipline** — pushes/pops counted from the handler bodies, so a
   mechanical trace can name slots: `trace_block()` walks a block and writes
   `rN <- rM` for every instruction. Block 0: 2,693 instructions, 0 underflows,
   final depth 416.

**Effects are measured, not counted.** `abstract_lua.py` parses each handler body
and interprets it against an abstract stack (`ld()` pops, `lc(` pushes, `lak` /
`lal.sp` are the stack, `laj`/`lau`/`lo` the other tables). Result over the 81
handlers: **80 have a single stack effect**, and exactly one is genuinely
path-dependent — `op44` (`(0,0)` or `(3,0)`, the call that jumps when the result
is nil). Cross-checking the interpreter against `semantics.py` agreed on 58
handlers and exposed two real mistakes in the table, which are fixed: `op30`
pops **2** (it reads the table without popping it) and `op107` pushes **3**. The
11 remaining disagreements are explained — symbolic arities (`pop a`,
`call a args`) and the five bodies whose `sp` is symbolic — and are pinned in the
test so they cannot drift.

**Control flow is measured too.** `cfg.py` reports the shape of the emitted
statements: 7,310 statements, 540 conditional branches, 3,397 unconditional
jumps, 1,862 back edges (loops), 1,706 loop headers and 522 join points; block 0
alone carries 281 back edges. `structure.py` now folds them: branches whose target post-dominates the
fall-through become `if not (cond) then … end`, headers with a back edge become
`while true do … end`, and everything else keeps an explicit `goto` plus label.
Statements are written at most once and stay in instruction order, which is
asserted by the tests. Across the sample this takes **3,937 gotos down to 1,038**
and 10,707 lines down to 8,298 with **zero statements lost or duplicated**.

**Clean view.** `clean.py` produces the reading copy: it drops the working
comments, folds booleans, renumbers `U[5914389]` -> `u1` and `closure(53)` ->
`function_1`, gives every temporary table a name (`t1 = {}`) and re-indents the
result. The lift also seeds each block with the values it expects on entry, so
the listing no longer contains a single `?` slot. The cleaner also removes stores whose value is never
read (keeping any call they carried) and drops `goto` lines that fall straight
into their own label. `obscura-recovery/lift/source.lua` is the clean view
(5,463 lines, 891 `goto`s, every one landing on a label that exists) and
`program.sample.lua` the annotated one (11,202 lines).

**Constants are environment-keyed, and that is measurable.** Every one of the
3,086 constant loads in this sample is tag `0`, and `lh` decodes that tag as

    value = lcs(key, base + ip*217 + lgi + lgj, 7) - low

so the literal depends on `lgi` (which is reseeded along the execution path),
`lgj` (a startup value the payload picks by sniffing its environment: `0`, `71`,
or `lgi%251+3`) and the run itself. The static parts — `key`, `base`, `low` — are
readable, the value is not, which is exactly why the emulator has to come next
instead of a cleverer guess. Tags `1/3/5/6/8/9` (`nil`, `1/lgj`, environment
booleans, numeric strings) never appear in this sample.

`constants.py` implements that decoder (`lcq`, `lcs`, the `_HC` prefix table,
every tag `lh` handles) and the tests pin its arithmetic by inverting `lcs` and
round-tripping values. What it still needs is `lgi` and `lgj` at the instruction
that loads the constant.

A per-block replay of `lgi` was tried and **rejected by measurement**: assuming
`lgi` evolves only through each block's own opcodes, four configurations
(`_LDR` reseed off/on × `lgj` = 0/71) were decoded and none produced plausible
constants — 300/2,633 values were even small, and **no value repeated at all**,
while real code repeats `0`, `1`, `true`. That is expected: `lgi` is a single
closure-level value shared by every block, so its value inside a block depends on
the caller. Resolving constants therefore needs the emulator, not a smarter guess.

Still missing for source output:

4. **Per-handler semantics** — all **69 used handlers** carry semantics anchored in
   their own body and re-checked before use (`semantics.py`): constant and pool
   loads, table get/set, upvalue get/set, global get/set, dup/swap/pop, tables,
   closures, jumps, conditional jumps, calls, returns, numeric-for setup and step,
   and the `lf(...)`/`lg(...)` builtins whose operator tables are read out of the
   payload (`vmops.py`: `lf(8)` is `a+b`, `lf(2)` is `b>=a`, `lf(9)` is
   `math.floor(a/b)`, `lg(2)` is `#a`, ...). That attributes **20,673 / 20,673
   instructions = 100%**; 12 map entries point at trampolines or duplicate
   encodings of a handler already described.
5. **Emitter** — `emit.py` writes Lua for every anchored kind: block 0 lifts to
   1,679 statements with no open opcode (`obscura-recovery/lift/b0.partial.lua`),
   including calls, upvalue writes and real operators.
6. **Constant pool values** — the pool is *runtime populated*, so values need the
   same execution order the emulator will provide.

## The supplied engine is gone

The external lifter was removed by request, so nothing is borrowed anymore:
gates 2 (numbers) and 3 (emission) have to be finished in this repository for
`.obs` to return source instead of the dump. `.get` and the HTTP fetching paths
are unaffected — they are how Obscura content is obtained.

## What we will not do

* Ship names the data does not support (the 8 state-dependent opcodes).
* Run the protected payload or its handler bodies to learn semantics.
* Present a lifted candidate as the original source: it is a reconstruction and
  is labelled as such.
