# Obscura VM: per-opcode handlers

`opNNN.lua` holds the VM's own handler for that numbered opcode, copied out of the
payload (formatted nowhere, one handler per file). `catalog.json` holds the
machine-readable summary below. Everything here was read statically.

## Architecture, as the payload states it

* **Dispatch**: `return lah[laf[_dop]], _dda, _ddb, _di4, _dc` — a table of
  handlers indexed by the decoded opcode, where `laf` is the per-build opcode map
  and `_dc` is the instruction pointer.
* **Instruction decoding**: `lfg(_dc)` returns three encoded words plus a fourth
  slot; each word is turned into an operand by `lcs(word, _dc, field)` — field
  `0` opcode, `1` and `2` operands.
* **Cache**: decoded operands are memoised in `lal._OCACHE[_dc]`.
* **State**: `lgi` is a rolling value; it is reseeded (`lgi=(56+_dc*75)%256`) when
  `_LDR[_dc]` is set, and advanced after every instruction with
  `lgi=(lgi*221+_dop*9+(lgi%257)*(_dop%263)+30139)%16777213`.
* **Stack**: `lak` with `lal.sp`; `lc(v)` pushes, `ld()` pops, `le()` collects a
  call frame.
* **Constant pool**: `lo`, a *mutable* table. `lh(a, ip)` computes the pool key for
  operand `a` at instruction `ip`:

  ```
  key = lcs(mid, (hi*65536+hi2*256+hi3) + ip*217 + lgi + lgj, 7) - low
  ```

  with `hi/mid/low` the three big-endian 3-byte fields of the record, and a
  string form (`type == 2`) that reads a length-prefixed blob. Opcodes 40–43 read
  and write that pool.

## Why the numeric constants are not printed yet

The pool key depends on `lgi`, and `lgi` changes with **the order instructions are
executed**, not with their position in the file: jumps and the `_LDR` reseed both
change it. So decoding a constant statically means reproducing the control flow,
which is exactly what a lifter has to do anyway. Probing a fixed `K` (already
tried, recorded in `LIFTER.md`) cannot work for that reason.

## What is proven here

* 65 handlers extracted, 31,234 bytes total, largest 1,037 bytes; every handler
  starts at `lah[op]=function` and ends at its matching `end`.
* Opcodes 40–43 touch the constant pool; the rest are stack/arity/jump/arith/
  call/return family, as the `markers` column shows.
* The extraction is reproducible: `DiscordBot/src/obscura/handlers.js` regenerates
  these files, and `test/obscura-handlers.test.js` pins the counts.

## Opcode -> handler mapping (resolved)

`map.json` ties each decoded opcode to the handler it dispatches to:

```
opcode -> handler id -> handler body -> stack effect
```

* `laf` is an array literal in the payload: index = opcode, value = handler id,
  `false` = unused slot. 108 slots, **81 used**.
* Handlers are installed as `lah[<id>]`, where `<id>` is often a local variable
  (`lah[lhm]=function`) — the resolver reads `local lhm=13` to get the id.
* Effects are counted from the handler bodies (`ld()`/`lal.sp-1` pops;
  `lal.sp+1`/`lc(` pushes).

Example, this build: `opcode 100 -> handler 8`, effect `pops 0, pushes 1`
(a push), and `opcode 59 -> handler 31`, effect `0/0` (a branch).

Anchored semantics now cover **all 69 used handlers = 100% of all instructions**
(20,673 / 20,673). The operator tables behind `lf(id,…)`/`lg(id,…)` are read out
of the payload, so `lf(8)` is `a+b`, `lf(2)` is `b>=a`, `lf(9)` is
`math.floor(a/b)`, `lg(2)` is `#a`.

Static stack profile over the decoded program: **152 of 207 blocks** modelled
with the peak depth **416**, 19 of them balanced at the block end. The rest
depend on control flow, which is what the emulator has to resolve.

## Next step (the lifter)

A small JS **VM emulator**: implement each handler's stack effect and operation,
run the bytecode symbolically per block, and emit Lua for the instructions that
are understood — leaving the rest as numbered notes. That also unlocks the
constant pool, because the emulator reproduces `lgi` in execution order.

## Catalog

| opcode | handler bytes | pushes | pops | markers |
| --- | --- | --- | --- | --- |
| 37 | 687 | 1 | 0 | — |
| 38 | 685 | 1 | 0 | — |
| 39 | 665 | 0 | 1 | pop |
| 40 | 637 | 1 | 0 | constant-pool |
| 41 | 602 | 1 | 0 | constant-pool |
| 42 | 635 | 1 | 0 | constant-pool |
| 43 | 651 | 0 | 0 | constant-pool |
| 44 | 686 | 1 | 2 | pop |
| 45 | 769 | 0 | 0 | push |
| 46 | 724 | 1 | 2 | pop |
| 47 | 698 | 1 | 0 | — |
| 48 | 646 | 0 | 0 | push |
| 49 | 675 | 1 | 0 | — |
| 50 | 698 | 1 | 0 | — |
| 51 | 644 | 0 | 1 | pop |
| 52 | 562 | 1 | 0 | — |
| 53 | 562 | 1 | 0 | — |
| 54 | 562 | 1 | 0 | — |
| 55 | 518 | 0 | 0 | push |
| 56 | 525 | 0 | 1 | pop |
| 57 | 571 | 0 | 1 | pop |
| 58 | 525 | 0 | 1 | pop |
| 59 | 525 | 0 | 1 | pop |
| 60 | 509 | 0 | 0 | push |
| 61 | 553 | 1 | 0 | — |
| 62 | 503 | 0 | 0 | — |
| 63 | 747 | 1 | 0 | push |
| 64 | 538 | 0 | 1 | push, pop |
| 65 | 650 | 0 | 1 | push, pop |
| 66 | 697 | 2 | 0 | — |
| 67 | 664 | 1 | 0 | push |
| 68 | 698 | 2 | 0 | — |
| 69 | 661 | 1 | 0 | push |
| 70 | 572 | 1 | 0 | push |
| 71 | 656 | 0 | 1 | push, pop |
| 72 | 617 | 0 | 0 | push |
| 73 | 685 | 0 | 1 | pop |
| 74 | 727 | 1 | 1 | pop |
| 75 | 614 | 0 | 0 | push |
| 76 | 703 | 2 | 0 | — |
| 77 | 1037 | 2 | 1 | push, pop |
| 78 | 1036 | 2 | 1 | push, pop |
| 79 | 770 | 0 | 0 | push |
| 80 | 742 | 1 | 1 | pop |
| 81 | 823 | 1 | 0 | concat |
| 90 | 74 | 0 | 2 | push, pop |
| 91 | 74 | 0 | 2 | push, pop |
| 94 | 104 | 0 | 1 | push, pop |
| 97 | 98 | 0 | 0 | — |
| 99 | 66 | 0 | 0 | — |
| 101 | 67 | 0 | 0 | — |
| 104 | 78 | 0 | 0 | — |
| 107 | 74 | 0 | 2 | push, pop |
| 111 | 99 | 0 | 0 | — |
| 113 | 99 | 0 | 0 | — |
| 116 | 77 | 0 | 0 | — |
| 119 | 54 | 0 | 0 | — |
| 122 | 66 | 0 | 0 | — |
| 123 | 67 | 0 | 0 | — |
| 126 | 75 | 0 | 1 | push, pop |
| 130 | 74 | 0 | 2 | push, pop |
| 134 | 77 | 0 | 0 | — |
| 137 | 107 | 0 | 0 | — |
| 138 | 75 | 0 | 0 | jump |
| 141 | 75 | 0 | 0 | jump |
