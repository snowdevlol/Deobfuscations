# MoonVeil deobfuscator

- Licence: MIT, see `LICENSE`

Source only (`bin/`, `obj/` excluded), with the changes this repository makes
listed below.

## Local changes

1. `MoonVeil/Cli/Program.cs` reads `MOONVEIL_WORKDIR` and falls back to
   `<binary dir>/work`. The CLI used to write its dump scratch space next to the
   binary, which a multi-tenant bot cannot allow: concurrent submissions would
   share one directory. `DiscordBot/src/moonveil-engine.js` sets that variable to
   a fresh per-run directory and deletes it afterwards.
2. `EntryRe` in `Bytecode/Dump.cs` and `Verify/Trace.cs` tolerates whitespace
   inside the loader entry it hooks. The entry had to be written
   with no spaces at all (`=(function(E,fc)E=Ha(E)`), so an obfuscator run that
   emitted `=(function(Wa,sb)\n    Wa=Tb(Wa)` was reported as `no entry` even
   though the construct is the same one. The pattern still requires the same
   shape — two parameters, the first reassigned from a call of itself — so the
   hook lands on the same statement it always did.

## Why it is opt-in

The CLI reaches the VM program by **executing the submitted script** with a
standalone `luau` interpreter and hooking the VM entry (`Dump.Run`), then
decompiling the dump it captured. Every other engine in `DiscordBot/` analyses
statically, so this one is gated behind `MOONVEIL_CS_ENABLED=1` and labelled as a
runtime result in the reply.

## Building it

Requires the .NET 10 SDK and `luau` on PATH:

```sh
cd MoonVeil && dotnet build MoonVeil.slnx -c Release
```

The bot finds `MoonVeil/bin/<Configuration>/net*/MoonVeil.dll` (or
`MoonVeil/MoonVeil/bin/...`), or an explicit `MOONVEIL_EXECUTABLE` /
`MOONVEIL_DLL`, and needs `luau` on PATH or `LUAU_BIN` set.

## It is the only `.mnv` engine

`DiscordBot/src/luauvmp.js` used to hold a static LuauVMP worker that tried to
lift the VM without running it. Its output named no opcodes it had not proved
and left whole ranges as `unhandled OP228`, which is why `.mnv` files looked
like failures. `.mnv` now delegates straight to this project: if the CLI or
`luau` is missing the command says which one, and if the CLI rejects an input it
repeats the CLI's own `FAILED: …` line. Nothing else answers to `.mnv`.

## How the image ships it

`DiscordBot/Dockerfile` builds this project in a `mcr.microsoft.com/dotnet/sdk:10.0`
stage (`dotnet publish -c Release -r linux-x64 --self-contained true`,
single file), copies the published tree to `/app/tools/moonveil/`, and ships
`luau` as `/usr/local/bin/luau`. The interpreter is built from the pinned tag
(`codeload.github.com/luau-lang/luau/tar.gz/refs/tags/0.747`, target
`Luau.Repl.CLI`) rather than taken from the release archive: the archive's
contents are not contractual, and a missing `luau` used to break the whole
deobfuscator silently. The runtime stage then sets:

```sh
MOONVEIL_EXECUTABLE=/app/tools/moonveil/MoonVeil
MOONVEIL_CS_ENABLED=1
LUAU_BIN=/usr/local/bin/luau
```

`dump_prelude.luau` and `mock.luau` are `CopyToOutputDirectory` items, so they
land next to the published binary where the CLI expects them. The image also
creates `<binary dir>/work` as `node` for anyone running the CLI by hand; the bot
does not use it, because it sets `MOONVEIL_WORKDIR` to a per-run directory and
serialises runs so two submissions cannot read each other's dump.

The image also refuses to build quietly into a broken state: it checks the
published binary, both `.luau` files, the interpreter, the CLI's usage exit code,
and finally `moonveil-engine.availability()` inside the finished stage.

To run MoonVeil outside this image, build it yourself and point
`MOONVEIL_EXECUTABLE`/`MOONVEIL_DLL` and `LUAU_BIN` at the results. Without those
`.mnv` says which piece is missing; there is no second engine behind the command,
so an unbuilt host has nothing to fall back to.

## What the dump stage can and cannot do

`Dump.Run` executes the submission in a bare `luau` interpreter whose only
concession to Roblox is `require` being disabled (`dump_prelude.luau`). A file
that touches `game`, `Instance` or `workspace` while it loads therefore raises a
Lua error. That is harmless when the VM entry has already been hooked — the dump
is captured first and the error arrives afterwards, which is why a genuine
v1.4.5 sample still yields one layer of `@@MVDUMP_*` output — but a file whose
load-time path dies before the entry produces `VM program extraction failed:
<lua error>` and nothing else. The bot reports that as a missing environment
rather than as a broken input.

## Coverage, measured

All 709 samples in `terrorlua/obfuscator-samples` (`MoonVeil/`, 18 versions) were
run through `Split`/`EntryRe`/`Patch` and `dump_prelude.luau` under `luau` 0.747
on 2026-11-16:

| | files |
|---|---|
| dump captured | 529 (75%) |
| `no entry` | 180 |
| per-layer budget of 60 s exceeded | 2 |

By version: 1.3.1–1.3.3 and 1.4.1–1.4.2 are 100%, 1.4.0 23/25, 1.4.3 10/11,
1.4.4 18/19, 1.4.5 391/471, 1.3.0 48/106, 1.2.x 4/30, 1.0.x and 2.0.x 0/15.

The remainder is not a matching problem that a wider regex fixes. Two shapes
account for it, and both would need new code, not a new pattern:

- **Flattened loaders.** 42 of the failing v1.4.5 files keep the whole loader in
  one state machine and their only two-parameter functions are string decoders
  (`(function(Jh,fv) … Ya[1]=Ya[1]..Ko(ti(Vh(…`). Hooking one of those dumps the
  decoder's input, not the VM program.
- **Other formats.** MoonVeil 2.0.x has a different prologue and no entry
  construct at all; 1.0.x and 1.2.x are older layouts. MoonVeil 1.4.5 does not
  claim them.

Extraction is also not decompilation: this table counts dumps, not recovered
source. The .NET stage is what consumes the dump, and it was not exercised here.

## MoonVeil 2.x is a different machine

`2.0.x` files carry `-- This script was generated using MoonVeil 2.0.x-beta` and
open with `return({v=…, r=…, a=bit32.bxor, …}):H(…)`: a table of single-letter
functions, one per handler, called through `H`. There is no loader entry of the
`a = f(a)` shape and no program table, so `Dump.Patch` has nothing to hook and
`VmSpecBuilder` has no spec to build — the 1.4.x decompiler cannot read it, and
the same file run under `luau` with the 1.4.5 prelude produces no `@@MVDUMP`
layer because the hook never lands.

### What the bot does with 2.x instead

The 1.4.x decompiler still cannot read it, and a wider 1.x pattern does not
help. What 2.x does expose is its operands: in the older builds every one is
fetched through `a.i[k] or a:j(x, y, k)`, and `j`, `k`, `l`, `E`, `F`, `G` are
pure functions of their literal arguments — `a.i[d] = bxor(b, K1) - bxor(c, K2)`
and the like. `DiscordBot/src/moonveil-v2.js` parses the chunk, collects every
such site, generates a `luau` probe that asks the chunk's **own** decoders for
each value, writes each value back as a literal, and cuts the `:H(...)` call off
before the probe runs: the decoder closures are called, the program body is not.

Measured over every 2.x sample published in
`terrorlua/obfuscator-samples` (four builds, ten files):

| build | files | operands read | what comes back |
|---|---|---|---|
| `2.0.5-beta` | 1 | 924 / 924 | decoded, folded, flat dispatch chain, branches written out, 4054 lines |
| `2.0.12-beta` | 1 | 0 (literals already) | folded, flattened, original line structure |
| `2.0.15-beta` | 2 | 319 / 319, 331 / 331 | decoded and folded; keeps its own lines, whose placement this build depends on |
| `2.0.26` | 6 | 0 / 1, rest literals | folded, flattened and laid out, all six |

### The cleanup pass

What the 2.x pass does to the program's shape is one thing; what the chunk is
called is another, and that is `DiscordBot/src/moonveil-clean.js`. It runs last,
on the chunk the other steps produced, and each of its steps is offered and then
kept only if the file still runs like the upload:

- `resolveGlobals` / `foldLibraryReads` — the `getfenv()` hop the chunk builds
  (`a.a.a.a.a.a.a._["bit32"]["bxor"]`) becomes `bit32.bxor`, and a local that
  holds one of those functions takes its name (`local bxor = bit32.bxor`).
- `unboxLocals` / `dropRingBoxReads` — `X = {[3] = X}` (both spellings, with and
  without the `[1] = 3` key) is read back to the value it holds, and the ring the
  machine hands over through `:q({…})` is read by slot instead of by box, when
  every reader of that ring can be told apart from the other rings in the file.
- `nameLocals` — a local is named after the value it was proved to hold, never
  after a library it merely shares a letter with.
- `statesToCases` — the dispatch stops being a search: a leaf written as
  `if b < N` becomes one test per state that lands in it, `if b == 9402`.
- `dropUnusedLocals`, `structureLayout` — the dead header line and the layout.

The boxed variant is tried first because it reads best, and the plain one second
because some builds hand the ring to more than one consumer: on
`2.0.5-beta` the ring readers (`c[9][3]`) look exactly like the readers of
another ring (`a[1][3]`), so unboxing the ring that the second one feeds would
change what the first one reads. The run catches that and the delivered file
keeps its boxes; everything else in it is still named.

### Where the program actually is

A 2.x chunk carries no Lua text. What it carries is bytecode that it assembles
at runtime — `string.char` + `string.pack` + `table.concat` — and then runs on
the machine it ships with. `DiscordBot/src/moonveil-payload.js` gets that blob
out: it swaps the `getfenv()` the chunk starts from for one whose `string` and
`table` are instrumented, runs the chunk under `luau`, and prints every string
of 200 bytes or more that gets assembled. On the `2.0.5-beta` sample that is one
blob of 1658 bytes, and its string table still spells the program's own
identifiers and library calls:

```
game · GetService · workspace · Enum · Font · Material · pcall · debug · type ·
find · userdata
```

So the program is recoverable as bytecode, in a format of the machine's own
(header `01 03 00 00`, not Luau's `\x06 03`). Turning that into source is a
devirtualisation job: the opcode table has to be read out of the machine's
handlers — the same table this repository already folds — and each opcode
written back as the Lua it means.

`DiscordBot/src/moonveil-devirt.js` is the first pass of it, and it only claims
what the bytes prove. Of the 1658 bytes, 24 are strings — the program's own
names, in load order — and the rest is code:

```
@0044 "{"
@0231 "game"      @0237 "Enum"      @023d "debug"   @0244 "pcall"
@025f "find"      @029b "type"      @02a1 "userdata"
@0364 "GetService" @03fa "workspace" @048f "Font"    @0550 "Material"
```

The marker `l_dmscXnKJjpMhNEzT` is byte-identical in all five places it appears
and sits immediately after `pcall`, `GetService`, `workspace`, `Font` and
`Material`, so it is a marker the build puts beside a global, not a name.

What is *not* settled is how the code bytes group into tokens, and two things are
known about it. The chunk joins **754 pieces** in its `table.concat`, but those
pieces are the output of its decryption — some one byte, some twenty — so they are
not tokens. And the machine hands the finished blob to its VM as one array
(`string.byte(payload)` returns every byte at once, which was checked by wrapping
`string.byte` in the environment the chunk starts from); there is no byte-at-a-time
fetch to follow, so the grouping lives entirely inside the interpreter's own
arithmetic.

That makes the remaining work a static read of the interpreter — ~400 handler
states — rather than a trace. Until it is done, this pass prints the string table
and a hexdump and names no opcodes: a listing that guessed which byte is a call
would be worse than none.

### Folding the dispatch back into code

A 2.x chunk keeps no source: there is no `loadstring` in it and no bytecode
chunk, so what a reader can be given is the program as the machine spells it.
`DiscordBot/src/moonveil-deflat.js` is the last step and the closest thing to
source the file allows. It reads the state variable as a graph: each `b = N` is
an edge, `if cond then b = A else b = B end` is a branch, and a jump back to a
state still being emitted is a loop. Two graph facts decide the shape rather
than a guess — *dominators* (which states a loop body cannot leave) say where a
loop starts and ends, and *post-dominators* (with one virtual exit, so two sides
that both `return` are seen to end together) say where the two sides of a branch
come back together.

It is strict: a state it has to emit twice is shared code and is written again
where it is arrived at; a state reached more often than that, a terminator it
does not recognise, or a graph whose states it cannot all reach, and that loop
is left exactly as it was — still readable as a chain of state tests. On
`2.0.5-beta` it folds 41 of the 430 states: the payload decoder and the small
handlers come back as `while` and `if` with real conditions, and the 413-state
main handler, whose body is one cycle the compiler's optimiser folded together,
still arrives as a chain.

Ten of ten come back as the same program: each delivered file was run next to
its upload and behaved identically. One of the six `2.0.26` samples keeps an
operand as written — its machine table has no `Q`, so the decoder the chunk
calls is attached later, during a run the pass does not do — and that is
delivered rather than refused, because everything else in it was proved.

### The dispatch is a search, and it does not have to be read as one

Every handler body is `while true do` around a binary search over the state
variable — `if b <= 30448 then if b <= ... else ... end` — nested fifteen
levels deep, each leaf assigning the next state. The search is over integers
and its leaves partition the state space, so the same program is a chain of
`elseif` tests, one per leaf: `if b < 3 then ... elseif b < 5 then ...`. The
flattening only runs when every condition is `var <op> literal` (the operand
pass is what makes them literals), every leaf carries code, and the intervals
join without a gap, because reordering comparisons is only free when they are
pure. A chain costs more comparisons per step than a search; it is delivered
for reading, and it is the same program, not a faster one.

### Some builds count their lines

`2.0.15-beta` takes its layout with it. Inserting a **single** newline anywhere
in the first third of `9af820f37859182f` — one character of whitespace, nothing
else, and the two files compile to the same disassembly — changes which error
the chunk raises (`attempt to index nil with 'GetService'` becomes
`... with number`). Put the newline past 35% and the chunk behaves as uploaded
again. Nothing in it mentions `debug`, `getinfo` or `error`, so this is not
something a pass can read and respect: the only line structure that provably
works is the one the file already has.

Which is why that build ships with its own line breaks. Its operands are read,
its boxes are folded, and every change is proved by running it; the layout is
offered, refused by that proof, and reported as refused. `2.0.26` and
`2.0.12-beta` have no such attachment and get the full layout.

### The branch is written out

Every handler picks its next state with `b = cond and 417 or 918`, which means
`if cond then b = 417 else b = 918 end` only because a number is always truthy.
Both outcomes are numbers, so the branch is spelled out and a reader stops
having to know the idiom. Only the literal form is touched: one target, one
expression, both arms numeric.

### The box fold is read out of the chunk

Both generations hide a value behind an index table: `2.0.5-beta` writes
`d = {[1] = 3, [3] = d} d[2] = d` and reads `c[2][c[1]]`, `2.0.26` writes
`d = {[3] = 2, [2] = d} d[1] = d` and reads `c[1][c[3]]`. Both mean one plain
index. The shape is parsed from the chunk's own declarations — all of them have
to agree — and every matching read and write is folded, so
`a[1][2][a[1][1]](i, j + 1, k)` comes back as `a[1][3](i, j + 1, k)`.

### The declaration loses its decoy too

Once nothing reads a box's recorded index or its self-pointer, the two
statements that install them — `X = {[1] = 3, [3] = X}` and `X[2] = X` —
carry nothing but the payload, so they become one: `X = {[3] = X}`. 52 of the
63 declarations in `2.0.5-beta` go that way; the rest name a variable that is
still read at `[1]` or `[2]` somewhere else, and a pass without scope
analysis has no business guessing about those. One of the ten published samples
rejects the change when run — the name is a local, and a read the scan did not
see is enough — so it keeps its declarations and everything else, because the
result is proved, not assumed.

### The parentheses the rewrite had to add are dropped

A decoded operand is written back as `(value)` only because the original text
has no space for it (`b =(4534)repeat` would be a malformed number). Once the
chunk is re-emitted with real spacing that group is noise, so it is dropped
where the tokens on either side say it is a group rather than a call: `f(5)`
stays, `x = (5)` becomes `x = 5`, and `x - (-5)` keeps its group because
`x--5` is a comment. 854 of the 924 parentheses in `2.0.5-beta` go.

### The layout is a real parse

`tree-sitter-luau` gives the statement boundaries a token scan cannot see, so
every statement of every `block` gets its own line and `end`, `else`,
`elseif` and `until` come back out to the level of the construct that owns
them. Nothing inside an expression is ever broken.

### Nothing is trusted on inspection

`luau` compiles the same tokens to the same bytecode for `2.0.15-beta` whether
the file is one line or four thousand, and the two still decode their payload
differently: some of these builds number their lines as part of the program, so
a reflow is a semantic edit that no token comparison can see. Every rewrite is
therefore proved by behaviour. The upload is run once under `luau`, and each
candidate — operands, box fold, parentheses, dispatch, then the layouts — has to
end exactly like it: same output, same diagnostics, same exit status, after the
file name and line numbers are stripped. A candidate that fails is dropped.
Only a build where nothing at all was proved is refused, with
`MNV_V2_UNSUPPORTED` and its version.

What that is: decoded operands, folded box reads, a dispatch a reader can
follow, one statement per line where that can be proved, and a file that still
runs. What it is not: recovered source — the handlers are still generated code. What it is not: a decompilation. The generated
handlers, the boxed values (`{[1]=3,[3]=v}`), the flattened dispatch and the
string pool stay as they are. `.detect` reports `MoonVeil 2.x` as its own family
and offers `.mnv` for it, since that command is what reads it.

## Reading the interpreter (2.0.5-beta)

The virtual machine is not a black box: it is Lua, and it can be made to say
which block it runs. `DiscordBot/src/moonveil-vmtrace.js` injects one
`print` at the top of the dispatch loop and dumps the blocks in the order the
machine executes them. For the sample here that is **413 states, 10,769 steps**
to print its sixteen lines and `hello world!`.

The payload's own path was settled first, statically:

| step | what | size |
| --- | --- | --- |
| `a:n` | XOR over the literal in the chunk (`string.gsub` + `char`, key `_dmscXnKJjpMhNEzT`) | 1239 chars |
| `a:p` | base64 (`>I2`, `bit32.rshift/band`) | **929 bytes** |
| `a:C`/`a:f` | LZSS, 2048-byte window, `length = (w & 31) + 3`, `distance = w >> 5` | **1658 bytes** |

The 929 bytes are the *compressed* stream, which is why a captured
`string.byte(…, 1)` returns 929 while the program is 1658 long. The 1658-byte
form is byte-identical to the payload this repository already extracts, so the
whole path is reproducible without running the chunk.

What the state trace then shows, in the machine's own words:

```lua
-- state 5309
e, f, g, h = c[1][3], "B", c[2][3], c[3][3]   -- unpack, "B", bytes, pc
-- state 1891
e = e(f, g, h)                                 -- string.unpack("B", bytes, pc)
g, h = c[3][3], 1
f = g + h                                      -- pc = pc + 1
c[3][3], d = f, e                              -- store pc, d = the byte
-- state 44793
f = 1
e = d == f                                     -- header byte must be 1
-- state 15975
k, l, m, n, o, p = c[4][3], f, c[5][3], c[6][3], j, 127
-- state 32492 / 29796
n = n(o, p)                                    -- bit32.band(j, 127)
m = a.c(m(n, o))                               -- handler = decoder(opcode, flag * 7)
```

So an instruction is read **one byte at a time** with `string.unpack("B", …)` and
the program counter is a cell, `c[3][3]`. The low seven bits of a byte are the
opcode; the eighth bit is a flag that picks between two handler tables, and the
handler number itself is produced by the chunk's constant decoder (`a.c`) rather
than sitting in the stream. That is why no opcode number in the stream can be
matched to a statement by reading alone — and it is what the next step has to
undo.

### The instruction stream

`DiscordBot/src/moonveil-opmap.js` reads the stream without running it:

| offset | what |
| --- | --- |
| 1 | version, must be `1` |
| 2..5 | four header bytes (`03 00 00 08` in the 2.0.5-beta sample) |
| 5.. | instructions |

An instruction is an opcode byte followed by its operands, and **every number is
a 7-bit little-endian varint**: `value |= (byte & 0x7F) << shift`, with the high
bit meaning "one more group". The interpreter says so itself — it accumulates
with `bit32.bor(value, bit32.band(byte, 127))`, shifts by `7 * continuation` and
tests with `bit32.btest(byte, 128)`.

The opcode selects a **shape** out of a comparison tree (`m > 99`, `m <= 123`,
…): 30 ranges over 0..255, each leaf a state that stores one number and jumps.
The width of the operands is then a property of the opcode — measured, not
assumed, and constant for every opcode seen except **77**, which carries an
11-byte blob at the entry point and 2 bytes elsewhere. That one is left open in
the table rather than guessed.

What this buys, checked against the interpreter step for step: the first
instructions of the sample come out as

```
    5:  99   1  0  1     (shape 251)
    9:  95   3  1        (shape 196)
   12:  32   3  1  2
   16:  29   2  0  3  2
   21:  95   3  2
   24: 218   4  0
   27:  32   0  0  8
```

`test/moonveil-opmap.test.js` pins those bytes, the varint rule and the two
opcode ranges (`122 → 238`, `123 → 196`) that a careless interval walk gets
wrong. What is still missing is the meaning of each opcode: the handlers are
not named yet, so the listing is an address space, not source.

### Naming the pipeline for what it is

Reading the builders settles what each stage is, rather than what it looks like:

| builder | helpers it closes over | what it is |
| --- | --- | --- |
| `a:m` (1259) | `gsub`, `char` | base64 **decoder** |
| `a:n` (1184) | calls `a:m` | the same decoder, as a stage |
| `a:o` (3923) | `concat`, `byte`, `band`, `sub`, `unpack`, `rshift` | LZSS **decompressor**, 2048-byte window |
| `a:p` (1615) | calls `a:o` | that decompressor, as a stage |
| `a:C` (1486) | the eighteen helpers | the VM **constructor** |

So `a:C(a:p(a:n(literal)))` is: base64 → LZSS → program, and the 929/1658
split is exactly that. `H` wires all five stages once, then calls
`a:f()(...)`, and `f` is the one line that feeds the literal in.

### The LZSS match clamps, and that changes the program

The decompressor copies a match with `string.sub(Y, #Y - distance, … + length - 1)`.
Lua clamps a `string.sub` range, so a match that would overlap the data it is
producing yields **only the bytes that already exist** — it does not repeat them
the way a conventional LZSS decoder does. Decoding it the conventional way gets
the first 28 bytes right and then quietly disagrees: byte 29 comes out `00`
where the machine holds `03`, and everything after is shifted.

The check that catches it is dumping `c[2][3]` out of the running interpreter,
at its entry, and comparing: the program is

```
sha256 330ef32c3028ad314c4e1728c6cd07f106efb528ff22e62d2846925c3fe069e7
```

With the clamp implemented, the decoder reproduces that exactly, and
`test/moonveil-opmap.test.js` pins the hash.

### Running a program of our own

`c[2][3]` is the program cell. Handing the interpreter a different string there
runs a different program — the whole chunk stays as it is:

```lua
__PROG = "<bytes>"
-- at the top of A:
if type(c[2]) == "table" and type(c[2][3]) == "string" and #c[2][3] == 1658 then
  c[2][3] = __PROG
end
```

Verified by feeding the program back in and getting the same sixteen lines out.
That is the lever for naming opcodes: change one instruction, watch what moves.
