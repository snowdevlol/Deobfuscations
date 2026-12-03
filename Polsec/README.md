# Polsec / Fulcrum path lift (`.flc`)

A file that starts with

```
-- This file was obfuscated by Fulcrum [ https://polsec.net ]
```

does not contain a readable script. Strip the outer junk and it is three lines:

```lua
local L, aI, aM, …            -- mangled locals
…                             -- 21 junk assignments
b = function(…) … end         -- a 453 KB dispatch loop
Z = b; return Z(…)
```

Inside `b` nothing is stored as source. The program is a **state machine**: a
small generator produces a word, the loop splits it into three numbers —

```lua
while true do local J = m(U, g); local x = J // 256; local h = J % 256
  local s = (x // 6 + 416392) % 17
  if s == 4 then if 1323209 == x then if h <= 28 then … end end … end
```

— and the branches those numbers select *are* the program. There is no hidden
string to decrypt: the "encryption" is that the order of the branches is
produced by the generator, not written down.

So `.flc` does not guess at a body. It runs the wrapper with a loop budget,
records the `(s, x, h)` of every dispatch step, and then resolves each step back
to the branch in the file that produced it. What it writes out is those branches,
in execution order, with pure arithmetic folded:

```lua
-- ==== executed path ====
W[107] = getfenv();
W[89] = string.char;
ad = function(ag,bs,A) … end;          -- the wrapper's own string decoders
ae = function(A,bs,ag) … end;
ah = function(A,ag,bs) … end;
af = function(A,bs,ag) … end;
notice = table.concat({ 'Polsec is a Lua whitelisting service, ' }, '');
W[1] = 102;                             -- was (125+256-23)-((125+256-23)//256)*256
-- ==== end of path ====
```

## The plain-Lua view: no VM at all

The readable and clean files are still built out of the wrapper — decoder calls,
cells, a dispatch record. `--source` is the other direction: what the file *does*,
written as ordinary Lua, with nothing of the machine left in it.

```bash
node DiscordBot/scripts/polsec-source.js report.flc.all.lua --out source.luau
```

Everything in it is quoted from the run's own report:

- `local licence = "1877729079e77f27:2110b36bd2979af9"` — the licence the wrapper carries;
- `local digest = "9c92e1fa…"` — the digest it carries (of something that is not this file);
- `local notice = "Polsec is a Lua whitelisting service, …"` — its refusal, verbatim;
- `local built = { "format", "Wait", "getmetatable", "IsLoaded", … }` — the strings it
  built, in the order it built them;
- `local env = getfenv()` and `local players = game:GetService("Players")` — written as
  code only because the run made those calls, and `print(notice)` only if it printed.

On the newer build that is a 40-line file
(`samples/polsec-loader-2110b36bd2979af9.source.luau`) that the Luau compiler accepts,
and every line of it can be checked against the report it came from.

It is written only for a gate. A report whose run decoded a body is refused
(`--force` overrides), because in that case the statements *are* the program and a
gate-shaped file would misrepresent them.

## Decoder engine, or deobfuscation?

The distinction matters, so every report now states which one it produced. A
Fulcrum file that turns out to be a licence gate contains the wrapper's own
machinery — the string decoders and the refusal path — and no protected program.
Lifting it gives back that machinery, exactly and completely, and calling that
"deobfuscated source" would be wrong in a way the numbers can show:

| reading | newer build `2110b36bd2979af9` |
|---|---|
| statements the path holds | 377 |
| of them, inside the wrapper's own decoders | 294 (**78%**) |
| top-level statements (bindings, decoded literals, the gate's steps) | 83 |
| statements belonging to a protected body | **0** |
| decoded literals | 14, none of them a URL |
| network calls | none |

So the report says, in its own header:

```
-- composition: 377 statement(s); 4 decoder(s) holding 294 of them (78%); 83 top-level
--              (3 binding(s), 0 decoded literal(s), the gate's own steps)
-- what this is: the protected program is not in this file: what is here is the
--              wrapper's decoder engine and the gate it ran
```

When a run *does* get a body — from the runtime capture in `CAPTURE-RUNTIME.md`,
or from an answer recorded for a request (`CAPTURE.md`) — the second line changes
to `a protected body was decoded in this run and its statements are part of the
path`. That sentence is the difference between "the wrapper, read correctly" and
"the program, recovered"; it is derived from what the run saw, not from what the
report would like to say.

## Before a run: the two files it needs

A gate that has not moved is not a bug in the lift — the program it protects is not
in the file, and the wrapper stops when the service answers nothing. Two files from
outside decide whether a run can go further: the payload, and the response bodies a
real client received. `CAPTURE.md` says what each looks like and how to record it;
`polsec-intake.js` refuses the ones that only look right:

## A readable view, next to the record

The executed path is a record: every statement the run took, in order, each with
the dispatch step that selected it. That is what makes it checkable, and it is
also why it reads like a machine — the wrapper's own bookkeeping sits between the
statements that do the work:

```lua
O = J(O, 27);                                     -- the generator's next word
f, W2, W3, F, m, W1 = F, f, W1, W2, h[1], W3;     -- a rotation of six cells
X[146](102, 111, 114, 109, 97, 116)               -- `format`, as char codes
```

`-- readable` writes the same path with exactly those three shapes folded away,
and nothing else touched:

| shape | what happens to it |
|---|---|
| `O = J(…)`, `M = J(…)` | dropped and counted — a transition picks the next branch and computes no value used later |
| `X[146] = string.char` and the calls to it | the calls use the name `string_char`, the binding is dropped, the mapping is listed in the header |
| `string.char(102, 111, …)` with literal bytes | folded into the string it builds, so `X[94] = "format"` |
| `a, b, c = b, c, a` | kept as a comment — it moves values between cells and changes none |
| `X[537][1][1]`, `h[1]`, `P[1]` | named `cell1`, `h1`, `P1`; only the tables the path itself writes into are renamed |
| everything else | byte for byte as it ran |

```bash
node DiscordBot/scripts/polsec-full.js payload.lua --out out/   # writes both files
node DiscordBot/scripts/polsec-readable.js out/report.flc.all.lua --out readable.lua
```

Every `polsec-full` run now writes `<name>.flc.all.readable.lua` beside its
report. Its header states how many statements of each kind were rewritten, so the
readable file can always be checked line for line against the record it came
from — and it compiles: on the newer build the readable view is 390 lines
(`samples/polsec-loader-2110b36bd2979af9.flc.readable.lua`), of which 16
transitions, 4 cleanups, 1 binding and 16 rotations are folded, one string is
folded to `"format"`, and the Luau compiler accepts the result.

## A clean Luau file

The readable view keeps the record honest: a label per step, a name per cell, a
semicolon per statement. The cleaner writes what reads like a script instead — and
still changes nothing but the shapes it can prove:

| what | becomes |
|---|---|
| `-- step N: …`, `-- shuffle: …`, every other comment | removed, counted in the header |
| `cell1 = ''` … a cell written once with a literal or a global, then read | the value at every read: `X[159][X[94]]` with `X[94] = "format"` becomes `string["format"]` |
| a write of a literal nobody reads | removed; a write with a call on the right is kept, because a call can do something even when its result is dropped |
| `string.char(102, 111, …)` | the text it builds, `"format"` |
| `E = function(…)`, `k`, `ab`, `j` | `local decode_v1 = function(…)` … in definition order, with the mapping in the header |
| `X[230]` still live | `v230`, and the header says the index is the wrapper's own |
| `string_char(cM)` (a name the readable view invented) | back to `string.char(cM)` |
| a trailing `;`, runs of blank lines | gone |

```bash
node DiscordBot/scripts/polsec-full.js payload.lua --out out/    # report + readable + clean
node DiscordBot/scripts/polsec-clean.js report.flc.all.lua --out clean.luau --check
```

`<name>.clean.luau` is written beside the other two on every run. On the newer
build it is **350 lines / 9,803 bytes** against 390 for the readable view and 480
for the raw path: 48 comments and step labels removed, 1 binding and 2 constant
cells inlined, 4 decoders named, and the Luau compiler accepts it. The report,
the path section and the readable file all clean to the same bytes.

## Every link a file carries

A wrapper builds its strings at run time, so `grep https://` finds the banner and
nothing else. `polsec-links.js` reads the file the way the wrapper does — every
numeric array and every `string.char(...)` list whose entries are all bytes is
decoded to text, then scanned — and prints every URL, host, `ip:port`, endpoint
path and fetch call it finds, each with the line it came from:

```bash
node DiscordBot/scripts/polsec-links.js payload.lua
```

```
-- links: 6 found (4 url, 1 ip, 1 endpoint); 2 numeric array(s) decoded as text
-- link: url https://polsec.net  (literal, line 1)
-- link: url https://api.example.com/v1/loader?key=1  (literal, line 3)
-- link: ip 192.168.1.9:8080  (literal, line 6)
-- link: url https://evil.net/abc  (string.char at line 4)
-- link: url http://bad.xyz/x  (byte array at line 5)
-- link: endpoint /api/v2/verify  (literal, line 7)
-- link calls: HttpGet at line 3, request at line 9, syn.request at line 9, HttpService at line 2, loadstring at line 3
```

`(literal, line N)` is text that is in the file as text; the other origins are
text that only exists once the numbers are read, and the line is where those
numbers are. Every `polsec-full` report carries the same list under its
`-- literals:` line, capped at twenty entries, and a file with no link prints
`-- links: none` rather than nothing at all.

```bash
node DiscordBot/scripts/polsec-intake.js payload.lua --answers host.json --coverage
```

```
ok   payload  payload.lua
ok   evidence high (banner, vendor, numericSweep, registerTriples, …)
ok   answers  host.json
     1 answer(s), 4 byte(s)
no   coverage 1 request(s) asked, 1 without an answer
     - http https://service.example/body
```

`--coverage` runs the payload once with a short wall clock, so the list is what this
payload really asks for. `--out host.json` writes a skeleton whose `null` entries are
the requests still to be recorded — a `null` is reported unanswered, never turned
into an empty answer.

## What the output contains

| section | meaning |
|---|---|
| header | engine, confidence and the signals behind it |
| `-- status` | `complete`, `budget`, `timeout` or `error`, plus whether a body was decoded |
| `-- stop` | step count, budget, wall clock, loops instrumented, dispatch sites traced |
| `-- dispatch` | distinct steps after collapsing repeats, fetch sites, state groups, statements lifted, steps that selected no branch |
| `-- gate.*` | the licence gate when there is one: notice text, `id:key`, digest |
| `-- literal (…)` | every literal the wrapper decoded, in order |
| `-- ==== executed path ====` | the lifted statements, one per line, each step labelled `s`, `x`, `h`, `J` |
| `-- ==== contents ====` | only with `--all`: every site with its kind, its count and the line this file lists it on |
| `-- ==== every state block ====` | only with `--all`: every state block of every fetch site, written as the file has it and resolved nowhere |

Rules the code enforces:

1. **A banner is not proof.** Banner plus vendor URL alone stops at `low`
   confidence; a structural signal (register triples, numeric sweep, decoder
   calls, environment probe) has to agree with it.
2. **A branch is emitted, not invented.** A condition is answered only from
   evidence: the step's numbers, a probe, or an assignment the pass walked. One
   that has none of those keeps the file's own conditional — both sides, folded —
   under one `-- unresolved:` comment. No condition is answered by guessing.
   For this sample there are no such conditions left.
3. **A gate is not a body.** A run that stops before a dynamic load or a host
   request is reported as the gate it ran.
4. **One loop per step.** This file has thirty-two dispatch loops and their
   state numbers collide, so every step carries the index and the five constants
   of its own fetch and is resolved only against that loop. The names inside a
   fetch (`J`, `x`, `h`, `s` here) are read from it, not assumed, and the three
   statements must agree before a text counts as a fetch at all. A loop is a site
   only if its body tests the state it computed (`if s == 4 then`): without that
   test the state selects nothing, so tracing the loop would add events and never
   a statement.
5. **Three outcomes, never two.** A step either lifted a statement, selected no
   branch (the generator moved on and nothing ran), or depended on state this
   pass does not model. The last two are counts in the header, not code.
6. **State is read where it is still in scope.** The branch tests ask two things
   the step's numbers do not carry: whether a memo flag is still `nil`, and what a
   register holds. Both are read at the fetch, in the same scope as the tests, and
   travel with the step. Names are collected per site *and per function*: a test
   inside a nested function names that function's own variables, so it is not
   probed at the fetch, and no probe can read a name that is not a local there and
   turn into a fake environment read. A write the pass walks overrides a stale
   probe with the value it just wrote.
7. **The dispatch word is arithmetic, not a secret.** The split is written
   either `x = J // D; h = J % D` or the other way round, `x = J % D; h = J // D`;
   both give the word back exactly (`x * D + h`, or `h * D + x`). The state is
   `(x // S + A) % M`, or `(x + A) % M` when there is no division in it. Nothing
   is assumed about which shape a variant uses — the two statements of the split
   must name the same word and the same divisor with opposite operators — and the
   word is restored from the trace, so every number built from it is folded. A
   listing therefore shows the constants the wrapper really used, not `J` as an
   unknown name.
8. **Whitespace is the only thing the printer adds.** One statement per line,
   blocks indented, tokens re-spaced; a test asserts the token sequence is
   unchanged.
9. **The table is not the path.** `--all` appends every state block of every
   fetch site, which is code the file has and no run decided: the conditions
   inside a block are the file's own, the arithmetic is unresolved, and a block
   is listed because it exists. The executed path above it is the part that ran.
   The two sections never mix, and the table says so in its own header.
10. **A loop with no state is still a dispatch.** Some loops split the word and
   test the halves themselves (`if 419869 < x then if 1013270 > x then …`), so
   there is no number to look up. Those loops are sites too: a step from one is
   resolved by descending its fork with the step's own `x` and `h`, and the leaf
   it reached is lifted — or, when a condition in the fork asks about something
   the trace does not carry, counted as unresolved. `--all` lists their leaves
   with the conditions that lead to each one.
11. **A condition that is arithmetic is also a range.** Each leaf is summed up
   as bounds on the two halves: nesting is an intersection, `or` a union, `not` a
   complement, and the `else` of a level the complement of every branch before
   it. The halves are integers, so `< 4700` is `<= 4699`, and `419869 < x and
   x < 468427` reads `x in 419870..468426`. A condition bounds cannot hold — a
   register, a memo flag, two variables compared to each other — takes the leaf's
   interval away instead of leaving a wrong one, and a leaf no value can reach is
   printed as `unreachable` rather than as an empty bound.
12. **A table is only useful if it can be navigated.** `--all` opens with a
   contents list: every site, what kind it is, how many states or leaves it has,
   and the line it starts on in that same file. The numbers are counted after the
   path above it, so they point where the reader is looking, and a test follows
   every one of them back to its site.

## What runnable Luau would need

The listing above is the code the wrapper *ran*, not the program it protects, and
it is not a program in its own right: every name in it (`W`, `m`, `ad`) belongs to
the wrapper. Turning a wrapper into Luau that runs, reads like source and can be
executed is a decompiler, and a decompiler needs five things this pass does not
produce.

| # | what | why it is needed | state |
|---|---|---|---|
| 1 | a run that reaches the body | this sample stops at the gate (`status: budget; body decoded: no`), so the protected program never enters the trace at all | needs a valid key/response — `scripts/polsec-full.js --answers` takes it; nothing is ever invented to stand in for it |
| 2 | the VM image | the program is built into the wrapper's register file; a lifter wants that file as data — cells, constants, closures — not a trace of dispatches | done: `dumpFile` writes the register file at the first host call (see below) |
| 3 | named instructions | `vm-isa.md`: 241 state branches, 19,861 operations, 59% of them bookkeeping | done (`src/polsec-vm.js`) |
| 4 | structure and registers | fold the dispatch back into `while`/`if`, delete `swap`/`advance`, name the surviving cells, then rename by use | partly: the shuffle, the empty `do` blocks, the dead writes and the tests with the same expression on both sides are gone; `luau-semantic-renamer.js` restores names on decompiled Luau |
| 5 | a run that proves it | `validateLuau` on the output, then run it in the sandbox and compare with the wrapper on the same inputs | partly: `validate: true` compiles the listing (the sample compiles in 0.6 s) and `sandbox: true` executes it under stubs, seeded by the image; comparing it with the wrapper on the same inputs is still todo |

### Recording the host answers

Row 1 above is the blocker, and it does not need a bypass: it needs the traffic a
real client gets. The pass replays answers, it never fabricates one.

```js
const { runPolsec } = require('./src/polsec');
await runPolsec('in.lua', 'out.flc.all.lua', {
  allStates: true,
  // key is `kind key`; either pass the answers directly or point at a JSON file
  hostAnswers: { 'http https://example.test/body': '<the response body>' },
  // hostFile: 'host.json',
});
```

`host.json` is one flat object keyed `kind key`. Every request the run has no
answer for is listed in the header as unanswered, with its URL, so the list can be
filled from a real session and the run repeated. The header always says how many
answers came from the recording, and the `note` line says the body was reached on
replayed traffic — a stubbed run can never be mistaken for a real one.

The prelude asks the sandbox first and only then falls back to its permissive
mock, so a wrapper that refuses on an empty answer behaves exactly as it does in a
stock state when no recording is supplied.

### The register image

Row 2 asks for the register file as data rather than a trace. The wrapper keeps
its state in one table per loop, built once as `W = {}`; the run marks that line,
and the prelude writes the table out when the run first asks the host something —
the moment the state stops being the wrapper's own bookkeeping.

```js
await runPolsec('in.lua', 'out.flc.all.lua', { dumpFile: 'registers.json' });
```

`registers.json` is `{"tables":[{"cells":{…}}]}`: numbers, strings, booleans,
table shapes, functions as functions, cycles and depth marked as such, and a
budget so a large file stays a file. The header gains one line —
`-- registers: 1 table(s), 2 cells at the first host call (image 40 bytes)` — and
`runPolsec` returns the same counts. A run that is not asked for an image
captures nothing and says nothing.

The image is a reading of the run, so it is only as good as the run: at a gate
that has not moved yet the table is nearly empty, which is exactly what it says.

What it held is printed next to it, one line per cell, spelled the way the listing
spells it:

```
-- registers: 1 table(s), 2 cells at the first host call (image 40 bytes)
-- cell: W[7] = 42
-- cell: W[9] = "AB"
```

Those are values, not names. Nothing is called anything the run did not show, so
the legend can be read next to the code without a naming decision having been made
for the reader.

What no tool can recover is the author's identifiers: a compiled chunk does not
carry them. What can be restored is what the code still shows — the operation, the
registers it touches, the constants, the library names (`string.char`,
`table.concat`), and the role names a renamer infers from how a value is used.

### Running it under stubs

Compiling says the file is Luau; it says nothing about whether it executes.
`sandbox: true` answers that with a run: the listing is loaded into a Luau state
where **every name it does not define is a stub** — a table that answers any
index, any call and any arithmetic instead of stopping the run — every loop is
bounded, and the cells the register image recorded start with the values the
wrapper held.

```js
await runPolsec('in.lua', 'out.flc.all.lua', { allStates: true, dumpFile: 'registers.json', sandbox: true });
```

```
-- sandbox: the listing ran 0 step(s) with every name it does not define stubbed, then ended
```

Three outcomes are reported, in their own words so a refusal cannot read like a
pass: it finished, it stopped somewhere (with the step count and the compiler's or
the runtime's own message), or it never started (and why). The sample in
`samples/` stops on the first place a real value meets a real operation:

```
-- sandbox: the listing stopped after 491 step(s): listing:259: attempt to perform arithmetic (add) on string and number
```

That is the finding, not a defect: the path continues into code that needs the
values the wrapper held, which is what the register image is for. Which is why the
image seeds the sandbox — a cell the image recorded is set before the run starts,
so a comparison against it is a comparison against a real value.

### Compiling the listing

A listing is Luau only if the Luau compiler says so — the tree-sitter grammar and
the formatter are approximations of that answer. `validate: true` puts the report,
header and all, in front of the compiler that ships inside `luau-web` and prints
the verdict under the anatomy:

```js
await runPolsec('in.lua', 'out.flc.all.lua', { allStates: true, validate: true });
```

```
-- luau: the compiler accepts this listing as Luau
```

The line is a comment, which is why it is added after the check and not before
it: a comment cannot change whether a file compiles. A listing that does not
compile gets the compiler's own words instead, first three errors only.

The sample in `samples/` is 2.7 MB and 39,060 lines, and the compiler reads it in
about 0.6 s; a test in `DiscordBot/test/polsec.test.js` compiles it on every run,
so the claim in its header cannot drift away from the file.

What compiling does *not* claim is that the listing runs on its own: it is the
path the wrapper took, so the names in it are the wrapper's registers and its
helper functions. See the table above for what is still missing there.

### One command

```bash
node DiscordBot/scripts/polsec-full.js payload.lua [--answers host.json] [--out DIR]
```

Runs the payload, lists the path it took and the states it did not, writes the
register image, compiles the listing, runs it under stubs, and then says — in
plain words — what still stands between the report and the protected body:

```
registers    1 table(s), 0 cells -> out/payload.registers.json
luau         compiler accepts the listing
sandbox      ran 0 step(s)

what is missing: an answer for every request below, keyed `kind key` in a JSON file,
passed back with `--answers`. A guessed answer is never used: an empty one stops the run,
which is exactly what a stock client sees.
  "http https://example.test/body": "<the response body a real client received>"
```

If every request it made was answered and it still ended without a body, it says
that too, with the status it ended on, so a run that got past the gate is never
confused with one that reached the program.

### The decoders, lifted out

The gate does its own arithmetic, and it does it in four functions: `ad`, `ae`, `ah`,
`af` — the only top-level functions the path defines, each a pure function of
(key table, bytes, seed) that reads no register, dispatches nothing and calls no
host. They are the one part of the wrapper that lifts out whole, and the part a
reader needs the moment a body arrives.

```bash
node DiscordBot/scripts/extract-polsec-decoders.js
```

`samples/polsec-gate-cb77e75b9ed3962e.decoders.lua` is the result: 285 lines, every
line the file ran, with a header naming the line each function came from and up to
four lines that call it. Two changes are written in the header rather than made
quietly:

* `W[89]` is written `string.char` — the path assigns `W[89] = string.char` at line
  45, and uses it only as that;
* one line is added, `local unpack = unpack or table.unpack`, because the wrapper ran
  where `unpack` is a global and stock Luau answers `table.unpack`.

The script refuses to write the file unless it compiles **and** round-trips: a
message is encoded with the same arithmetic, the extracted `ad` is asked to decode
it, and the answer has to be the message. That proves the lifted source runs and
belongs to the same arithmetic as the listing. It does not decode a body, because
there is no body yet.

## How it runs

```bash
cd DiscordBot
node -e "require('./src/polsec').runPolsec('input.lua','out.flc.path.lua')"
```

In Discord:

```
.flc            (attachment or link)
.flc --deep     (a million steps instead of 200k)
.flc --all      (also append the whole dispatch table and the range leaves)
.deobf          (auto-detects Fulcrum / Polsec and routes here)
.detect         (names the family without running anything)
```

Limits: a separate child process (`--max-old-space-size=256`,
`--wasm-max-mem-pages=4096`), 200,000 instrumented steps, a 20-second wall clock
owned by the parent, 4 MiB in and out. Events stream to the parent as they
happen, so a wrapper that ends in a non-yielding loop still leaves its path. This
is a simulated Luau state, not an OS sandbox — the same boundary `.dump` states.

## Findings for the sample in `samples/`

Input: `response (19).txt`, 454,643 bytes — one 61-byte banner line and one
454,581-byte line — sha256 `cb77e75b9ed3962e…`.

| reading | result |
|---|---|
| family | Fulcrum (polsec.net), confidence **high** |
| shape | 222 register cells, 273 loops, 4,752 branch tests, 35 `string.char` sites, 4,047 long numeric constants |
| dispatch | 32 fetch sites traced; 33 distinct steps; 19 state groups (the executed path uses 8 of the 32; the rest never ran) |
| lifted | **82 statements** (four string decoders, the notice, register writes, the tables they are called with); 16 steps selected no branch; 0 depended on unmodelled state |
| decoded literals | **14**, including the vendor notice, `1877729079e77f27:dced58f1da1e6b93`, `1cda2d6e…78cc25e` |
| static table (`--all`) | **211 state blocks** across the 32 state sites, plus **379 leaves** in the 8 range-dispatched loops, behind a contents list of 40 line-numbered entries; the whole table parses as Luau |
| range loops | 8 loops branch on a range of the halves, not a state number; 379 leaves, 349 of them with a computed interval; none of these loops ran in this execution (40 sites traced, 33 steps) |
| host calls | `game:GetService("Players")` only |
| dynamic loads / network | none |
| stop | loop budget at 200,001 steps; no new dispatch state after the first pass |
| rerun | `--deep` (1,000,000 steps, 45 s) found the same states: the wrapper stops decoding after its first pass |
| output | 911 lines, 16,672 bytes; the path parses as Luau with no error node |
| `bodySeen` | **false** |

The reading is that this file is the **licence gate**. It builds its own notice
and identifiers, asks for the Polsec runtime, then holds the caller in a loop
that never yields — which is what its notice describes. Everything it decoded and
executed is in `samples/`; nothing beyond it exists in this file.

The one thing this pass cannot do is recover a *source* that was never in the
file: the wrapper's own 453 KB of branch bodies are the compiled program, and
lifting all of them (rather than the executed path) is a devirtualisation job
this tool does not claim to finish.

## The second sample: `2110b36bd2979af9`, a newer build of the same licence

`samples/polsec-loader-2110b36bd2979af9.lua` was fetched from
`https://api.polsec.net/loader/1877729079e77f27/2110b36bd2979af9` — 448,065 bytes,
one 61-byte banner line and one 448,004-byte line, sha256
`82f4aa2148285b0c5d256a707b4fd660434674914cf1f90a8db4045b9d56d1fb`. The licence
half is the one the first sample decodes, so this is the same customer's loader,
rebuilt: 225 register cells instead of 222, 4,702 branch tests instead of 4,752.

| reading | result |
|---|---|
| `polsec-intake --coverage` | `ok payload`, `ok evidence high`, **`coverage 0 request(s) asked`** |
| lift | 79 statements, 34 dispatch steps, 2 unresolved, 137 states |
| output | `polsec-loader-2110b36bd2979af9.flc.path.lua` (451 lines, the executed path) and `.flc.all.lua` (4,551,577 bytes, the static tables); both compile |
| compiler | the whole listing parses as Luau; the executed path is what the machine under it stops on |
| stop | `sandbox: attempt to compare number < table` — the wrapper compares a value it has not been given |
| host calls | `game:GetService("Players")`; environment reads `getfenv`, `print` |
| network | **none** — the gate asks the host for nothing |

`coverage 0` is the finding: this build does not reach a request, so there is no
body to record and no answer to supply. `X[167] = 666910` is written only inside
the wrapper's own setup function, not at load time, so a run without the runtime
leaves it `nil` and stops at the comparison above; whether a licensed client stops
in the same place cannot be settled from this file, and is not claimed here.

Two bugs came out of running this build, both fixed here:

- `foldNumericConstants` turned `then(199+1)else` into `then200else` — one compile
  error that stopped every listing. A folded value now keeps the space it needs.
- the report cap was 4 MB, older than a 4.55 MB listing; `MAX_OUTPUT_BYTES` is 16 MB.

The fourteen strings it decodes name the boundary it uses instead: `PolSec`,
`Loaded`, `IsLoaded`, `Wait`, `format`, `getgenv`, `_G`, `getmetatable` — a
runtime already inside the process, asked for the body in place of a URL. A second
experiment backs that up: the runtime mock was changed from "any name is another
table" to "any name is a function answering `true`", because `type(PolSec.Loaded)`
is what a gate like this usually asks, and the lift came back identical (34 steps,
79 statements, 137 states, the same stop). This build refuses before it asks.

So `CAPTURE.md`'s recording cannot exist for this build, and `CAPTURE-RUNTIME.md`
takes over: `samples/polsec-runtime-capture.luau` runs in the executor before the
loader and keeps anything of 32 bytes or more that crosses `getgenv().PolSec`,
`loadstring`/`load`/`require` or the executor's HTTP surface, one file per capture
with a log saying which call produced it. A body captured that way is a normal
input to `polsec-full`.

## `.hook`: the copy the user runs

`CAPTURE-RUNTIME.md` describes a recorder the user pastes in before the loader.
`.hook` packages the same idea as one file: the bot prepends the logging block and
appends the uploaded file below it, byte for byte, and sends the result back. The
bot runs nothing — the copy is built here and executed there, in the client where
the loader's gate is satisfied.

When the wrapper decodes its body and hands it to `loadstring`, that string is the
decrypted source. The block prints it between `captured source` markers in that
console and, when the executor has `writefile`, also writes `hook-capture-N.lua`.
Either way it is a normal file that `polsec-full` can read.

Bytes for the second sample are in `samples/polsec-loader-2110b36bd2979af9.hook.luau`
(457,667 bytes: 9,601 of block and header, then the 448,065-byte input unchanged,
sha256 `82f4aa21…`). The block copies each capture to the clipboard with
`setclipboard`, writes one `hook-capture-all.lua` whose header lists the URLs the file
touched, and pcall-wraps every step so a broken logger cannot break the script.

Three limits are worth saying out loud, because the command is easy to over-read:

* A wrapper that inspects `loadstring` (its identity, its closure kind) can see the
  wrapper around it and refuse to run. `OPTIONS.wrapLoadstring = false` at the top
  of the file disables that hook; `OPTIONS` also controls the HTTP and runtime
  hooks and whether a capture is saved.
* A capture only exists if the wrapper actually decodes something in that session.
  A build that refuses before it fetches its body — this sample does — produces a
  log and no capture, which is a finding about the gate, not a failure of the hook.
* Nothing is recovered on the bot's side, so `.hook` is not a deobfuscation and its
  output is not source. It is the input, plus a logger, for the user to run.
