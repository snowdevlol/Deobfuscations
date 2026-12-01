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
so an unbuilt host has nothing to fall back to. `.mnv2` is the one exception and
it is not a fallback: the 2.x pass reads the chunk with the interpreter alone, so
a host that never built the CLI can still read a 2.x file, and `availability()`
asks for the CLI only in the 1.x mode.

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

Two commands, two folders: `.mnv` runs `DiscordBot/src/moonveil-v1/luauvmp.js`
(1.4.x only) and `.mnv2` runs `DiscordBot/src/moonveil-v2/` (2.x only), with
`DiscordBot/src/moonveil-engine.js` as the shared front that refuses the wrong
which decides from the file which route runs. The command is a hint: a 2.x
chunk sent to `.mnv` is read by the 2.x reader, a 1.x build sent to `.mnv2` is
dumped by the 1.4.5 engine, and the reply says which reader actually ran. The
split is what keeps a 2.x change from reaching the 1.4.5 route at all.

The 1.4.x decompiler still cannot read it, and a wider 1.x pattern does not
help. What 2.x does expose is its operands: in the older builds every one is
fetched through `a.i[k] or a:j(x, y, k)`, and `j`, `k`, `l`, `E`, `F`, `G` are
pure functions of their literal arguments — `a.i[d] = bxor(b, K1) - bxor(c, K2)`
and the like. `DiscordBot/src/moonveil-v2/v2.js` parses the chunk, collects every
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
called is another, and that is `DiscordBot/src/moonveil-v2/clean.js`. It runs last,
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
the machine it ships with. `DiscordBot/src/moonveil-v2/payload.js` gets that blob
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

`DiscordBot/src/moonveil-v2/devirt.js` is the first pass of it, and it only claims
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
`DiscordBot/src/moonveil-v2/deflat.js` is the last step and the closest thing to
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

### A state is not always named by equality

The chain above is convenient, but it is not the only shape the same machine
arrives in. A chunk whose search tree could not be flattened — its comparisons
are not all against literals, or a leaf is empty — keeps `elseif b < 52131 then`,
and there the state number is not written anywhere in the text: a range names a
set of values, not a state. Refusing those files would have been wrong. The
blocks are the same blocks in both shapes: the descriptor decoder starts with
`p = {}` and `p[734] = m`, the dispatcher reads `m = g[j]` then `n = m[734]`,
and every operand store writes one of the slots the decoder zeroes. So
`DiscordBot/src/moonveil-v2/program.js` finds them by what they contain, and
splices its probes by character offset rather than by a `      elseif b == N
then` marker that only one shape has.

The one thing a range does not give is the decoder's state number, which is
needed to find the variable that carries the instruction's shape. That number is
in the machine, so it is asked for: one run with a single `print` at the
decoder's door reports the state variable the first time the decoder is entered
(`52131` on `2.0.5-beta`), and the shape variable is the number stored just
before the jump into it (`n = 251; b = 52131`). Everything else — the operand
order, the instruction descriptors, the register snapshots — is read in the same
run as on an equality build.

### The registers become a program

The lift writes what the machine holds, and what the machine holds is registers.
A correct lift of the `2.0.5-beta` sample still came out as

```lua
local r1, r4, r5
for r1 = 1, 10, 1 do
    print(r1)
end
for r4, r5 in pairs({ "h", "e", "l", "l", "o" }) do
    print(r4, r5)
end
print("hello world!")
```

`DiscordBot/src/moonveil-v2/readable.js` is the last step, and every rewrite it
offers is one a reader can check by eye:

| step | what it does |
| --- | --- |
| `unit-for-step` | `for i = 1, 10, 1` → `for i = 1, 10`: the step is the machine's, and 1 is what it always is |
| `loop-declarations` | `local r1, r4, r5` goes when the names are only ever `for` variables: a `for` header declares its own |
| `register-names` | a numeric loop's counter is `i` (then `j`, `k` when they nest), a `pairs`/`ipairs` loop's two slots are `index` and `value`, a leftover slot is named after the first value put in it (`n` for `0`, `text` for a string) |
| `inline-temporaries` | a register that was only ever a name for a value is written where it was read: `f = print` then `f(x)` is `print(x)` |
| `unused-locals` | a declaration whose names nothing reads is not declared |
| `block-spacing` | one blank line between top-level blocks, so the shape is visible |

Nothing here decides what ships. The engine runs the upload, the lifted program
and the tidied program and keeps the tidied one only when it ends exactly like
the upload; a rewrite that changes behaviour is dropped and the lifted text is
delivered instead. On the sample above every step is proved and the delivered
file is

```lua
for i = 1, 10 do
    print(i)
end

for index, value in pairs({ "h", "e", "l", "l", "o" }) do
    print(index, value)
end

print("hello world!")
```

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
`MNV_V2_NOT_READ` and its version + the reason the reader stopped.

That refusal is not rare, and pretending otherwise would be the same mistake in
another place. Measured on the ten 2.x samples published in
`terrorlua/obfuscator-samples`:

| build | files | read | lifted |
| --- | --- | --- | --- |
| `2.0.5-beta` | 1 | yes — 129 instructions, 11 shapes | yes — 37 of 41 instructions, the program written back out as Lua |
| `2.0.12-beta` | 1 | yes — 109 instructions, 11 shapes | no — `no emitter rule for opcode 83`: this build numbers its opcodes differently, and a rule taken from another build's number would be a guess |
| `2.0.15-beta` | 2 | yes — 119 and 117 instructions, 42 and 30 shapes | no — same reason (`opcode 86`, `opcode 183`) |
| `2.0.26` | 6 | one of six (`56183373`, 8 instructions); four keep their descriptor table somewhere the reader does not follow, two have no dispatch chain to find | no |

Reading is not layout: a state is found by its own tokens — a head comparing one
variable against a literal, a body ending where the next `elseif`/`else`/`end`
of that block begins — so the upload itself is read, not a laid-out copy of it,
and a chunk squashed onto one line reads the same as the same chunk with one
statement per line. The `else` leaf of a binary search is read as a state too,
even though it has no head and no number of its own.

The gap that is left is the emitter's opcode table. It holds the numbers
`2.0.5-beta` uses; the other builds number their opcodes differently, so lifting
them needs those numbers read out of their own machines (the action states
above), not guessed from another build. Until then those files are refused by
name (`this engine cannot follow this build's machine yet: <reason>`), which is
the honest alternative to delivering a machine under a `.lua` name.

What `.mnv2` delivers is the program the machine holds, written back out as Lua
by `DiscordBot/src/moonveil-v2/emit.js`, and proved the same way: the lifted
chunk is run and has to end exactly like the upload. On `2.0.5-beta` that is one
instruction per opcode rule — `for i = 1, 10 do print(i) end`, `for i, c in
pairs({ "h", "e", "l", "l", "o" }) do print(i, c) end`, `print("hello world!")` —
with 37 of the body's 41 instructions emitted, 4 on a branch the run never
reached, and the loop headers counted as structure rather than as loss. What it
is not: a decompilation of the handlers themselves. Opcodes with no rule yet are
not guessed, and when the lift cannot be proved at all the command refuses with
`MNV_V2_NOT_LIFTED` and the opcode (or the reason), instead of handing back the
machine under a `.lua` name. `.detect` reports `MoonVeil 2.x` as its own family
and offers `.mnv2` for it.

## Reading the interpreter (2.0.5-beta)

The virtual machine is not a black box: it is Lua, and it can be made to say
which block it runs. `DiscordBot/src/moonveil-v2/vmtrace.js` injects one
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

`DiscordBot/src/moonveil-v2/opmap.js` reads the stream without running it:

| offset | what |
| --- | --- |
| 1 | version, must be `1` |
| 2..5 | four header bytes (`03 00 00 08` in the 2.0.5-beta sample) |
| 5.. | instructions |

An instruction is an **opcode byte followed by a fixed number of operand bytes**.
The opcode picks a shape out of a comparison tree (`m > 99`, `m <= 123`, …) — 30
ranges over 0..255, each leaf a state that stores one number and jumps — and the
shape decides how many operands follow: 1, 2, 3 or 4 of them, always one byte
each. Shape 109 is the odd one out: its operand is read with `unpack("b", …)`,
signed, the rest with `unpack("B", …)`.

That is the whole format. The 2.0.5-beta program is **476 instructions in 1658
bytes**, it disassembles to the last byte with no leftovers, and every one of the
279 instructions the machine actually runs agrees with this reading — address,
opcode and operands.

(An earlier pass here guessed 7-bit varints. The interpreter does contain varint
arithmetic — `bit32.bor(value, bit32.band(byte, 127))`, shifted by
`7 * continuation` — but it belongs to the machine's own bookkeeping, not to the
program's operands, and taking it for the operand encoding is what made the
stream look like it had variable-width instructions that were really jumps.)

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

### The machine is three machines

The chunk is not one interpreter. `H` wires five stages and then hands the
program to `C`, and `C` is only the front of it:

| piece | what it does |
| --- | --- |
| `A` (1638, 413 states) | **decode**: reads an opcode, picks its shape, reads the operands into a descriptor cell (`{[734]=opcode, …}`) |
| `t` (1221) → `s` (1282), 168 states | **strings**: `rshift/lshift/band/bor/bxor/bnot`, `string.rep/char/byte` — the string pool |
| `z` (1196) | **driver**, one instruction at a time: decode through `A`, then execute through `u` |
| `u` (1467) | **executor builder**: `a:B(...)` for the operand/register side, `a:w(...)` for the operation itself |

A decoded instruction never executes inside `A`: the trace shows decode, operands
into the descriptor, and straight back to fetching the next opcode. `z` is what
takes that descriptor and runs it, which is why naming opcodes means reading `w`
rather than `A`.

That is also why the disassembly is exact while the meaning is not: the format is
`A`'s business and is now read out completely, but what an opcode *does* lives in
`w`, and `w` is the next thing to read.

### What the program does, and the source that comes out

The chunk contains no literal `print`: the machine builds its own environment and
the program reaches names through `getfenv()`. Replacing `getfenv` with a proxy
(`DiscordBot/src/moonveil-v2/vmspy.js`) records what the program asks for and calls:

```
read  1357  game        call 135  print(1) … print(10)
read  1357  Enum        call 135  print(1, "h") … print(5, "o")
read  1357  debug       call 135  print("hello world!")
```

`MoonVeil/samples/2.0.5-beta-d08ee75a.source.lua` is that program written out:
two loops and a final call, no interpreter, no payload, no chunk. It prints the
same thirteen lines as the obfuscated file, checked with `diff`.

This is a reconstruction from observed behaviour, and it is labelled as one in
the file itself: exact for what the program does, not a claim about the shape of
the original source.

### It works on more than one file

The payload is found by what it decodes *to*, not by the call site it sits in: the
tool takes every long string literal in the chunk, decodes each, and keeps the one
whose first byte is `1`. That matters because the call site changes between builds.

Tested so far, with the same shape table for all of them — the instruction set is
a property of MoonVeil 2.x, not of a single sample:

| sample | program | instructions | consumed |
| --- | --- | --- | --- |
| 2.0.5-beta | 1658 bytes | 476 | all |
| 2.0.12-beta | 1817 bytes | 470 | all |
| 2.0.15-beta | — | — | payload is not a base64 literal |
| 2.0.26 | — | — | no long literal at all |

The last two carry the program some other way; extracting it from those is the
next gap, and it fails loudly rather than guessing.

## What each opcode means

The decoder gives layout, the executor gives meaning. Its dispatch starts at the
state that reads `m = g[j]; n = m[734]`; walking that comparison tree with an
opcode lands on an action state, and tracking the temporaries inside it yields
the operation:

| opcode | action state | operation |
| --- | --- | --- |
| 0 | 30886 | `R(A) = {}` — newtable |
| 41 | 29772 | `R(A) = not R(B)` |
| 79 | 64914 | `R(A) = R(B) == R(C)` |
| 95 | 65232 | `R(A) = R(B)` — move |
| 194 | 40129 | `R(A) = R(B) ~= R(C)` |
| 249 | 56037 | `R(A) = <upvalue>[..]` — getglobal |

26 action states cover all 256 opcodes. Anything not read yet reports `null`
instead of a guess. `node DiscordBot/src/moonveil-v2/semantics.js <file.lua>` prints
the whole table; it reads beautified source, the same shape `.deob.lua` has.

## Operands are slots, not bytes

The decoder builds one descriptor per instruction and the dispatcher reads it by
key, so an operand is a *slot*, and the slots are filled in a fixed order per
shape. That order is observed on every decode rather than assumed:

| shape | operand order (as read) |
| --- | --- |
| 162 | `A` |
| 196 | `A`, `B` |
| 190 | `A`, `B`, `C` |
| 141 | `A`, `B`, `C`, `D` |
| 251 | `A`, `B`, **`D`** |
| 39 | `A`, `B`, `E` |
| 238 | `A`, `B`, `F`, `G` |
| 33 | `A`, **`H`** |
| 109 | `I` (signed) |

All eleven shapes gave one order across 320 decodes, and the slots are shared
between shapes — 251's third operand is 141's fourth — which is why a
three-operand instruction here is not `A, B, C`.

`node DiscordBot/src/moonveil-v2/program.js <file.lua>` prints the program with the
operands resolved to values, constants included (`game`, `Enum`, `debug`, the
string table). It reads the keys out of the chunk's own decoder, so nothing in
it is specific to 2.0.5.

## Which state ran for which opcode is a measurement, not a reading

The state a chunk lists is not the state its machine runs: the dispatch is a
tree, so the states visited between one instruction and the next are the
routing, not the action. What an opcode *does* is therefore taken from a run
rather than from the shape of the file. `DiscordBot/src/moonveil-v2/actions.js`
plants one print at the door of every state (`H <id> <number>`) and one at the
decoder's own door (`I <opcode>`), runs the chunk under `luau`, and reads the
two back in order:

```
node src/moonveil-v2/actions.js <chunk.lua>          # states visited per opcode
OP=95 SHOW=1 node src/moonveil-v2/actions.js <chunk> # one opcode, with bodies
HANDLERS=1 node src/moonveil-v2/actions.js <chunk>   # opcode -> routing chain
```

The number travels with the state name because a range head does not spell one,
and the number is what a jump in the machine names. That gives a map in one run
that would otherwise cost one probe per state: on `2.0.5-beta` 718 states and
30 opcodes in a third of a second, on `2.0.12-beta` 1357 states and 28 opcodes
in under a second. Two builds route in two different idioms and the walk follows
only the first:

- `2.0.5-beta` routes by literal — `p = 95; o = m <= p; if o then b = 18878 else
  b = 52009 end` — so an opcode's chain is walkable from the state that first
  compares it, and each chain ends on a different action state (`0 -> 482 > 403
  > 362 > 696 > 711 > 210 > 485`, `32 -> … > 259`).
- `2.0.12-beta` collapses the whole tree into one state of nested `if b > 0x…`
  whose jumps are computed (`b = l and 0xcb8f or 0x12f4c-b`), so there is no
  literal chain to walk and the action is a path *inside* a state. Naming its
  opcodes needs path-level attribution, which is the next step; `HANDLERS` says
  `no routing chain` there rather than inventing one.

The register file is written by the decoder as well as by the action (`o[14676]
= p` is slot `A` being filled), so a register write alone does not name an
action; what names it is the state the chain ends on, read against
`decoder.slots`. Slot numbers are per build (`2.0.5-beta` writes `14676`,
`2.0.12-beta` writes `0xcdd3`), so every comparison goes through the slot map
after hex and binary are read as numbers — never through a constant.

## 2.0.12-beta: what the machine holds, as opposed to what one run touches

The second published sample in this repository is
`MoonVeil/samples/2.0.12-beta-2b82cbb0937dffba.upload.lua` (the single
`2.0.12-beta` file in `terrorlua/obfuscator-samples`, 84 KB on disk because the
chunk is one line with a 1559-character base64 literal). Its payload decodes to
1817 bytes — the same program size the earlier measurement of this build
recorded — and its dispatcher is the collapsed one: every state computes its own
successor with arithmetic (`b,n=b+0xb50e,m[0b111010111000001]`), so there is no
literal jump chain to walk and `HANDLERS` reports `no routing chain`.

Reading it with the instruction-table probe gives two numbers that are not the
same thing and were being read as one:

| | instructions |
| --- | --- |
| dispatched by one run | 23 |
| held by the machine in its tables | 219 |

The run only reaches the two small tables it enters first (8, 5 and 5
instructions); the program's own body is a 201-instruction table the probe prints
in full the first time the machine fetches it. `program.dump` already returned it
(`bodies`); `DiscordBot/src/moonveil-v2/opcodes.js` is what now reports it:

```
$ node src/moonveil-v2/opcodes.js ../MoonVeil/samples/2.0.12-beta-2b82cbb0937dffba.upload.lua
2.0.12-beta: 219 instructions in 4 table(s), 23 dispatched by the run
  table 1: 201 instructions, 1..201
  table 2: 8 instructions, 1..8
  table 3: 5 instructions, 1..5
  table 4: 5 instructions, 1..5
  25 opcodes, 3 in the emitter's table, 22 not
```

25 opcodes across 219 instructions, and 22 of them are not in the emitter's
table. That is the size of the remaining work, and it is why `.mnv2` refuses this
build with `MNV_V2_NOT_LIFTED` at opcode 83 — the reply now carries the counts, so
the refusal names the work item instead of only the instruction that hit it:

> opcode 83 has no rule yet — this build uses 25 opcodes in 219 instructions
> across 4 table(s), and 25 of them have no rule

Three facts were measured while getting there, and they are what the naming step
needs rather than more runs:

- **The action states are readable.** They are states of the same map as
  `2.0.5-beta`'s and their bodies classify with the same `classify()`: an action
  reads its slots out of `m`, computes in temporaries and writes `d[…]` once.
  The 201-instruction table uses 22 opcodes, so the vocabulary needed is the 26
  action states that already cover 256 opcodes, not a new instruction set.
- **The register numbers are biased in this build.** An action reads
  `q,p=0x31,m[0xcdd3]` and then `o,q=p-q,{}` — the operand slot holds
  `register + 0x31`, where `2.0.5-beta` writes `o, q = m[14676], {}` with the
  register as it stands. An emitter rule for this build has to subtract the bias;
  a table of opcode names copied across would produce a program that runs and
  behaves differently.
- **Shape cannot name an opcode.** Grouping both builds' opcodes by the operand
  roles the decoder reads leaves ten groups, and only two of them hold a single
  name (`A` → NEWTABLE/CLOSE is already two; `A,E` → LOADINT is one). The rest
  hold two to four names each, so a name still has to come from the action, not
  from the layout.

Naming is therefore the next step, and it is a measurement: attribute each opcode
to the action state it reaches. The routing in this build is a states graph
written as arithmetic — `b=n<o and 0x39b8f9aa/b or 0x3439`, `b=u and 0xf74e or
0x13e50-b`, `b=p>0 and 0xe22e or 0b10001110011011` — so a successor is a closed
expression over the state's own number, the comparison result and a constant,
and it can be evaluated rather than walked. Read the action state that evaluation
lands on with the slot map the decoder gives, and match that reading against the
vocabulary `what each opcode means` already established; nothing in that step has
to know this build's opcode numbers in advance. Until that
exists this build keeps the delivery it has had — the folded, flattened machine —
and refuses the lift by name rather than by guess.

## Attribution on 2.0.12-beta: measured, not routed

The successor of a state in this build is arithmetic, so the walk of
`2.0.5-beta` has nothing to walk. What survives is measurement: the tracer prints
every executor state that ran while an instruction was the current one, so the
action of an opcode is somewhere in that list, and three rules take it out.

1. **It is a leaf.** This build nests the whole tree inside one function, so an
   outer state's body contains its children's guards (`if b>0x6d24 then`). A leaf
   holds no guard on the state variable, and only a leaf is an action.
2. **It writes the register file.** The write is an assignment whose targets are
   `d[…]`. A read of `d[…]` on the right-hand side is not a write — a test reads
   registers too, and that false positive is what attributed nine different
   opcodes to the same routing state before it was fixed.
3. **It is the last such leaf on the path.** The register write happens before
   the fetch of the next instruction; the fetch is a leaf as well but does not
   write registers.

A leaf that only moves the program counter is deliberately not offered as a
meaning: `o,l=1,false / p,j=0b1010110,j+o / o=n>p` appears on the path of
opcodes 48, 96 and 216 alike, so it says that something ran, not which opcode.

The body is then read with the slot map of the file it came from — every spelling
of a key (decimal, hex, binary) becomes the letter the decoder's own slot order
gives it — and read as the expression it performs, with Lua's evaluation order
(the whole right-hand side before any target; `r,b,q=m.E,0xecc1,d[r]` reads `d`
with the *old* `r`).

**Calibration on 2.0.5-beta** — the build whose actions can also be walked
statically. The reader gives back the names that walk gives, and every one of its
registers is named with no offset:

| opcode | reading | name |
| --- | --- | --- |
| 0 | `R(m.A) = {}` | NEWTABLE |
| 95 | `R(m.A) = R(m.B)` | MOVE |
| 251 | `R(m.A) = K(11,3)[m.E]` | GETGLOBAL |
| 29, 99 | `R(r) = s(t, u)` | CALL |
| 92 | `R(m.A) = R(m.B)..R(m.C)` | CONCAT |
| 248 | `R(m.A) = m.E` | constant load |
| 33, 122 | `R(o + 2) = R(o + 3)` | MOVE, +2/+3 as its own offset |

**2.0.12-beta, the same reader, ten dispatched opcodes:**

| opcode | reading | name |
| --- | --- | --- |
| 16 | `R(m.A - 2) = R(m.B - 54)..R(m.C - 57)` | CONCAT |
| 62 | `R(m.A - 11) = R(m.B - 38)[m.E]` | GETTABLE |
| 70 | `R(m.A - 7) = K(20,1,K(20,3))[m.E]` | GETGLOBAL |
| 73 | `R(r) = s(t, u)` | CLOSURE (the body 2.0.5 gives 29 and 99) |
| 83 | `R(m.A - 17) = m.E` | constant load |
| 109 | `R(m.A - 42) = R(m.B - 25)` | MOVE |
| 126 | `R(m.A - 31) = K(3,1,K(3,3))[m.B - 35][1][K(3,1,K(3,3))[m.B - 35][3]]` | GETGLOBAL, two levels |
| 48, 96, 216 | — | no single action (loops and closes write no register) |

What this changes and what it does not:

- **The bias is per opcode and per operand.** The earlier note read one action
  (`0x31` then `{}`) and called it the build's offset. Read in full, every
  register an action names carries its own offset, reads included:

  | opcode | A | B | C |
  | --- | --- | --- | --- |
  | 16 CONCAT | 2 | 54 | 57 |
  | 62 GETTABLE | 11 | 38 | — (the key is a slot value) |
  | 70 GETGLOBAL | 7 | — | — |
  | 83 constant load | 17 | — | — |
  | 109 MOVE | 42 | 25 | — |
  | 126 GETGLOBAL | 31 | 35 | — |

  So an emitter rule for this build cannot subtract one constant: it has to
  carry the offset of the operand it is naming. That map is what the reader
  reports, and it is what the missing rules have to be written against.
- **The names are shapes, and they match.** `R(A) = R(B)` is MOVE in both
  builds, `R(A) = R(B)..R(C)` is CONCAT in both, `R(A) = K(…)[E]` is GETGLOBAL
  in both. The vocabulary does not need inventing; it needs the offset.
- **The 23 instructions one run dispatches carry ten distinct opcodes**, and
  three of those write no register at all. So seven action bodies are read; the
  other fifteen opcodes the machine holds have no measurement behind them, which
  is exactly why the lift still refuses: a table of seven names would emit a
  program that runs and behaves differently.

`node src/moonveil-v2/attribute.js <chunk.lua> [--json]` prints the table above
for any chunk, and `test/moonveil-attribute.test.js` holds the calibration: if
the reader ever stops reproducing the 2.0.5 names, the test fails before a
2.0.12 reading is trusted.

## One table per build, chosen by what the chunk says about itself

The two builds' opcode numbers overlap by accident — 2.0.12-beta dispatches 16,
48, 62, 70, 73, 83, 96, 109, 126 and 216, and 2.0.5-beta's table calls 48
FORLOOP, 70 JUMP and 216 CLOSE. Left as one shared table, that is not a gap but a
hazard: a chunk whose opcodes all happen to appear in it would be emitted with
another build's meanings and run differently.

`DiscordBot/src/moonveil-v2/profiles.js` therefore keeps one table per build and
hands out nothing else:

- `profileOf(version)` is an exact lookup. `2.0.5` and `2.1.0-beta` are not
  `2.0.5-beta`, and a family is not a build.
- A build whose rules are not complete has **no** table (`2.0.12-beta` carries
  seven measured action names, and `ops: {}` — the shapes are known, the emitter
  rules are not). `tableFor()` refuses with `LIFT_VERSION_INCOMPLETE` and names
  the opcode that costs the most; a build nobody measured refuses with
  `LIFT_VERSION_UNMEASURED`.
- The version comes from the chunk. When the passes hand the same program under
  several spellings, the upload's version wins, because the flattening rewrites
  the banner: a delivered 2.0.5 chunk says only `2.x`.
- An unbannered machine is identified by its shape instead — every successor a
  literal and none computed (`routesByArithmetic`). Measured: 0 arithmetic
  successors out of 1621 assignments in 2.0.5, 1263 out of 4885 in 2.0.12. A
  chunk that computes its successors is never given the literal-jump table.

So the refusal now reads, with the counts computed against *this* build:

> opcode 83 has no rule yet — this build uses 25 opcodes in 219 instructions
> across 4 table(s), and 25 of them have no rule

The report in `opcodes.js` carries the same decision, so a table can no longer be
applied to a file without the file saying which table was used:

```
profile: { version: '2.0.12-beta', label: '2.0.12-beta', complete: false,
           evidence: 'banner', rules: 0,
           measured: { 16: 'CONCAT', 62: 'GETTABLE', 70: 'GETGLOBAL',
                       73: 'CALL', 83: 'LOADK', 109: 'MOVE', 126: 'GETGLOBAL' } }
```

### Operands, before rules

A rule needs the operand values, and this build's decoders share a floor: the
store probe fired for every state on it, so one instruction came back with
hundreds of "operands" — `args` was a wall of noise, and a rule written against
it would be a rule written against nothing. A store is now counted once per slot
per decode, and only for keys that are this decoder's slots.

The operands that came out line up with the offsets measured from the actions,
which is the check that says both readings are the same reading:

| opcode | raw operands | action offsets | registers |
| --- | --- | --- | --- |
| 109 MOVE | `[45, 26]` | 42, 25 | R3 = R1 |
| 83 load | `[18, …, "…"]` | 17 | R1 = <constant> |
| 70 GETGLOBAL | `[9, …, "game"]` | 7 | R2 = game |
| 62 GETTABLE | `[13, 41]` | 11, 38 | R2 = R3[<key>] |
| 16 CONCAT | `[3, 55, 62]` | 2, 54, 57 | R1 = R1 .. R5 |

Four of the ten dispatched opcodes (48, 73, 96, 216) write no register, so their
operand offsets are the ones still missing — a loop, a call, a test and a close
each need their own reading before `.mnv2` can emit them.

`test/moonveil-profiles.test.js` holds the separation: exact lookup, refusal of an
incomplete build, the 48-is-FORLOOP-there collision refused instead of emitted,
banner-versus-shape detection, and the engine lifting 2.0.5 while refusing
2.0.12 by name.

### The instruction counter cannot group states (measured dead end)

This build decodes a table and then runs states without coming back to the
dispatcher, so its `P` line — one per dispatch — is printed once per *decode*,
and the states of one instruction cannot be separated from the next by that line
alone. The obvious fix is to print the instruction counter on every state line
and group by it. It was tried, and it is wrong by one instruction:

| opcode | grouped by the dispatcher's print | grouped by the instruction counter |
| --- | --- | --- |
| 62 | `R(m.A - 11) = R(m.B - 38)[m.E]` (GETTABLE) | GETGLOBAL's body |
| 83 | `R(m.A - 17) = m.E` (a constant load) | GETTABLE's body |
| 109 | `R(m.A - 42) = R(m.B - 25)` (MOVE) | the constant load's body |

The counter is bumped at the *start of the next* dispatch, so every action is
attributed to the instruction after the one that ran. The dispatcher's print is
the boundary that works, and the check that says so is the operands: op 109's
raw `[45, 26]` subtract the offsets 42 and 25 that the dispatcher grouping
measures, and that is `R3 = R1` — the counter grouping would have called op 109 a
constant load, whose operand list is a single number and a string.

So the four dispatched opcodes that write no register (48, 73, 96, 216) still
have no operands read by that grouping — their bodies are calls, tests and
closes, and the slots they read are set by leaves the dispatcher grouping mixes
with the rest of the program.

**The boundary that does work is the fetch.** This build advances its pointer
inside the action (`j = j + s`), so a pointer printed with a state is already the
next instruction. The fetch is the single state that reads the instruction its
pointer names (`m = g[j]`), so a marker printed there — `print("B")` at that
state's body — is a boundary per instruction, and the dispatch line right after
it names the instruction that starts. Measured on the sample: 23 dispatches
become 23 paths, one per instruction, instead of one 130-state path per decode.

Both groupings agree on everything that was already known (op 16 CONCAT, 62
GETTABLE, 70 GETGLOBAL, 83 a constant load, 109 MOVE, 126 GETGLOBAL, 73's
`R(r) = s(t, u)`),
which is the check that the boundary is a boundary and not a shift: the same
seven bodies come out of 130-state paths and out of 35–60 state ones.

### The call, found by the register file

op 73's body is `R(r) = s(t, u)`, and that is the body 2.0.5 gives CLOSURE, not a
call: 2.0.5's own CALL writes no register at all. So the call in this build had
to be found without a body, and the register file is enough. A call reads a
register that holds a function, so its raw operand minus the build's offset has
to be a register with a function in it:

| call | raw A | register holding the callee | offset |
| --- | --- | --- | --- |
| index 3 | 22 | r3 | 19 |
| index 73 | 25 | r6 | 19 |
| index 4 | 20 | r1 | 19 |

One offset for all three, and the same check names the rest of the instruction:
B is `raw - 22` and comes out 2 or 3 against one and two arguments, C is
`raw - 64` and comes out 1 against a program that prints and keeps nothing. The
same method settles the closure: op 73's `raw - 59` is a register that holds a
function *after* it runs (raw 60 → r1, raw 64 → r5), which is what a closure does
and what a call does not.

That leaves the table itself. Ten opcodes are measured, fifteen were never
dispatched by this sample, and the emitter rules for the ten are not written —
so `.mnv2` still refuses 2.0.12 rather than emitting a program that covers one
sample and calls itself a lift.

### The artifact that ships for 2.0.12

`MoonVeil/samples/2.0.12-beta-2b82cbb0937dffba.deob.lua` is committed beside
the upload, and it is the machine — strings folded, boxes collapsed, dispatch
flattened from a tree into a chain — not source. The one claim it makes is the
one a test proves: it runs exactly like the upload, same 16 lines, same exit
status.

It is not the lift, and the reply still refuses the lift. Shipping the machine
beside the upload is what makes the difference checkable by anyone: the two files
that a `.lua` delivery is *not* allowed to be confused with are both here, and
`2.0.5-beta-d08ee75a.source.lua` sits next to them as the thing a real lift looks
like.

### Why naming opcodes was never going to be enough

The measurement that changes the plan: the dispatcher is seen dispatching **23
instructions**, and the chunk prints **16 lines**. Both are true, so the program
is not the 23 instructions — execution continues along a path that never returns
to the dispatcher again.

| reading | value |
| --- | --- |
| instructions the dispatcher dispatched | 23 |
| distinct opcodes among them | 10 |
| times the decoder was read | 325 |
| `load` / `loadstring` calls in the chunk | 0 (and `load` is nil in this Luau) |
| lines the chunk prints | 16 |

So the payload is not a second chunk handed to `load`, and it is not a second
dispatcher (`machinesOf` finds one). It runs inside the chunk's own machinery,
which the state-machine trace does not follow — the 325 decoder reads against 23
dispatches are the visible edge of it.

This is the honest answer to "why is 2.0.12 still refused": naming the ten
opcodes, or even all twenty-five, would lift 23 instructions that print nothing,
while the sixteen lines come from somewhere the trace never reaches. The next
piece of work is that path — an interpreter inside the chunk — not another
opcode table. `test/moonveil-profiles.test.js` pins these numbers so no later
reading mistakes the 23 for the program.

### The chunk's own shape, measured by the compiler

The trace reads a 219-instruction machine and dispatches 23 of them. That is not
the chunk. Compiled with `luau-compile --text`, the chunk is:

| reading | value |
| --- | --- |
| Luau prototypes | 51 |
| Luau instructions | 12,830 |
| largest prototype | 5,240 |
| register writes the sandbox sees in one run | 183,745 across 10 states |
| instructions the VM dispatched | 23 |

So the machine is under two percent of the program, and a run writes registers a
hundred and eighty thousand times while the dispatcher prints twenty-three
times. Both numbers are pinned by `test/moonveil-profiles.test.js`.

That settles what kind of job this is. The payload is not "more opcodes in the
same table": the chunk carries an interpreter large enough that the table the
tracer reads is a corner of it, and the additions worth writing next are on the
path that does the hundred and eighty thousand writes — not on the twenty-three.

### The listing for 2.0.12

`MoonVeil/samples/2.0.12-beta-2b82cbb0937dffba.disasm.txt` is generated by
`DiscordBot/scripts/moonveil-v2-disasm.js` and committed beside the upload: four
body tables, 219 instructions, 25 distinct opcodes, of which ten have names and
146 instructions carry one. An unnamed opcode prints as `?` with its raw
arguments rather than a guess.

It is regenerated by a test, so the file cannot drift from the sample it claims
to describe. What it shows plainly is the shape of the hole: the first body
begins with `LOADK`, `GETGLOBAL game`, `GETGLOBAL Enum`, `GETGLOBAL debug`,
`GETGLOBAL type`, `CALL type(...)`, `LOADK "userdata"` — real code, named, and
next to it `193`, `242`, `106`, `86` and eleven more numbers with no name.

### The slot map, and the inference it kills

The listing ends with what every opcode's operands look like over all 219 decoded
instructions: which descriptor positions are non-zero, and how often the opcode
appears. Most opcodes take a destination and one or two operands (`58`, `81`,
`106`, `86` all use slots 0 and 1); some take a destination alone (`71`, `193`,
`48`).

The tempting reading was slots 6 and 7. `96` is TEST — no register, no operand,
the machine's own decision point — and `135` and `155` carry those same two extra
slots, which looks like a branch family. Then `83`, which is LOADK, carries them
as well. A LOADK does not branch, so the shape is not a signature, and the note
records the dead end rather than the family: four opcodes share the shape and the
test pins the four.

### Delivering the machine instead of delivering nothing

For a while the answer to "2.0.12 cannot be lifted" was a refusal that ended in
"send the same file again after the next update". True, and useless: the person
holds one file, and the command sent nothing.

The command now returns the machine it can prove. `.mnv2` on a build whose lift
refuses writes `<name>.machine.lua.txt` — the name says `machine`, not `.lua` —
and attaches the refusal to it: which opcode stopped the lift, and the inventory
in numbers. The file is the same one committed beside the upload here, and it
carries the same single claim: it runs like the upload.

The lift still refuses source, and `tryLift` still returns null with the opcode
that stopped it. What changed is the delivery: a machine, named as a machine,
next to a sentence that says so.

### The source for 2.0.12, by the method 2.0.5 already used

`MoonVeil/samples/2.0.12-beta-2b82cbb0937dffba.source.lua` exists now, and it was
not obtained by translating instruction tables — it was obtained by recording what
the machine does, which is how the 2.0.5 sample's source was obtained too.

The probe (`moonveil-v2/vmspy.js`) replaces `getfenv()` with a proxy and logs each
host call with its arguments. For 2.0.12 that log is 16 prints and one `pairs` —
`print(1) … print(10)`, `pairs({"h","e","l","l","o"})`, `print(1,"h") …
print(5,"o")`, `print("hello world!")`. The source is those calls in readable
form, and it runs like the upload: same sixteen lines, same exit status, pinned by
a test.

Two boundaries are written into the file's header rather than left to be assumed.
It is not a lift: the machine's instruction tables were never translated, and ten
of its twenty-five opcodes are named. And it is not a general method: it
reproduces what the program asks its host to do, in order, which is the whole
program for a payload like this one and is *not* the whole program for anything
with behaviour of its own.

The spy needed two changes to read this build: the pc mark is placed by the
reader (`dispatchOf`) because 2.0.12 computes its state instead of naming a line,
and the log was taken with a direct run because `luau-sandbox`'s error handler
fails on this chunk with `attempt to index nil with 'traceback'`. The second is a
fault in the wrapper and is recorded as one — running member files unsandboxed is
not the fix.

### The cleaner, and why it proves itself

`DiscordBot/src/moonveil-v2/simplify.js` shortens a program without changing it:

    node src/moonveil-v2/simplify.js unrolled.lua --out short.lua

Two folds, both from shapes a call log leaves behind. Runs of `print(n)` counting
up by one become `for __i = a, b do print(__i) end`; runs of `print(k, "c")`
counting from one, whose characters spell a word, become a walk over that word.
Three is the floor for both: two calls cost as many lines as the loop that would
replace them.

Nothing is accepted on trust. Every rewrite is run against the text it came from
and kept only if the output and the exit status match; otherwise the input comes
back unchanged with `proved: false`. Two more guards: a program that already uses
`__i` or `__w` is never touched, and an expression is not a literal count, so it
ends a run instead of extending it.

Tested on the samples as well as on synthetic ones: all five `.lua` sample files
come back byte for byte, because none of them still has an unrolled run in it. The
proof is what makes that safe to say — the files that could be shortened are the
ones whose folds still print the same sixteen lines.

### The sandbox was the measurement error

`debug` was denied to chunks run under `luau-sandbox`, on the grounds that it can
rewrite a run. Luau's `debug` has exactly two members, `info` and `traceback`,
and neither rewrites anything — `sethook` and `setupvalue` do not exist in it. The
denial was stricter than the risk and it changed what the chunk does: the 2.0.12
sample reads `debug` at startup, so under the sandbox it took an error path and
the trace recorded a program that stops early.

Measured before and after, same sample, same probe:

| reading | `debug` denied | `debug` narrowed |
| --- | --- | --- |
| body tables | 4 | 5 |
| instructions held | 219 | 254 |
| dispatches in one run | 23 | 228 |
| distinct opcodes | 25 | 30 |
| opcodes with an attributed action | 7 | 16 |
| the chunk's own output in the probe run | none | the 16 lines |

The payload body of 35 instructions was invisible before. This is the failure the
Luraph research notes name for their own harness — any divergence from the real
environment gives a wrong key — and it cost this build a week of conclusions
drawn from a program that was not running.

What it did not fix: the fetch probe (`actions.visitedOf`) now completes 137
instructions and still prints none of the program's output, so the boundary and
attribution it feeds are being re-derived rather than trusted. The emitter rules
are still unwritten, and the refusal now names `opcode 109` instead of `83`
because the run reaches a different first unmapped instruction.
