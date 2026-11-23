# Upstream provenance and integration

`src/`, `package.json`, `package-lock.json`, and `README.md` are from
https://github.com/memcpython/PSU-Deobfuscator at commit
`7d955d4d8e3bc14b744dc4afd52118787fc2bda4`. The upstream sample runner and
bundled unluac binary are omitted. No license was declared in the upstream
repository at import time; permission for redistribution should be confirmed.

The bot adapter emits raw unluac output first. A separate Decompliers plugin
may rewrite calls and infer names heuristically; its output is an unverified
reading candidate, not the original source or proven equivalent. Syntax checks
are not semantic checks. The upstream partial AST evaluator interprets some
input-derived functions and loops; the input is not run as a Lua program, but
this process is not a security sandbox. Time, heap, file and CPU limits reduce
resource exposure; isolate the service further for untrusted inputs.

Upstream states support for PSU 4.0/4.5, not independently validated here. Its
package test scripts reference tests that were not present in the checkout.

The bot caps input at 4 MiB and the raw/candidate source at 512 KiB; larger
results are rejected. Java and a compatible `UNLUAC_JAR` are required. The
Docker image uses the separately built unluac under `/app/vendor`. Formatting
uses StyLua's verification; if it fails the syntax-validated candidate is
retained. On success `.psu` sends one Lua file and a concise Discord result
message; no raw comparison attachment is sent. The Lua 5.1 formatter skips
commented source to preserve comments. The Lua 5.2 literal pass retains
comments. The file is still an unverified reading candidate and can have missing values or changed behavior. `.psu` processes
Latin-1 source bytes as required by the upstream implementation.

Arena Cleaner runs after the existing Lua 5.1 candidate stage when available.
Its diagnostics are retained internally, not displayed as result logs. Its
failure keeps the existing validated candidate. The cleaner itself does not
execute Lua; the optional runtime observation described below does.

For raw Luau PSU input, Arena Cleaner's experimental CST path can only separate
statement boundaries and compare the parsed CST and tokens; it does not decode
or devirtualize the payload. Static-only analysis of a sample is separate from
the upstream PSU adapter, whose partial evaluator is described above. No
untrusted sample should be executed, and syntax validation is not proof of
safety or equivalence.

Raw PSU is not routed from `.decomplier`: detection does not make the upstream
AST interpreter safe, and the interpreter is not sandboxed. The pipeline now
reports this limitation explicitly instead of the misleading unknown-type error.
The existing `.psu` command is unchanged in this respect and must only be used
in an appropriately isolated environment for untrusted input. Fixed error stage
codes do not expose source or prove why a specific variant failed.

The wrapper parser has limited support for simple-identifier Luau compound
assignments. Complex targets and other unsupported syntax fail closed. The
optional static-only test fixtures are external: set PSU_SAMPLE_28 and
PSU_SAMPLE_1E to the original files to run their parsing/decompression checks;
these checks neither interpret the input AST nor establish devirtualization.

If unluac produces nonempty, valid Lua 5.1 but the optional reading-aid plugin
fails, `.psu` retains that unmodified reconstruction as its single output and
returns a concise unverified-candidate message. This does not fix failures before
unluac or establish that the reconstruction matches the original program.
Unrecognized engine failures and invalid raw Lua now receive distinct fixed
stage codes without exposing input or internal diagnostics.

Some Lua 5.1 bytecode decompilations render control flow with Lua 5.2
`goto`/labels. Such output is labeled Lua 5.2, not Luau. A dedicated optional
pass propagates explicitly known string literals into supported calls, indices,
assignments and returns within a straight-line block. It can remove a fresh
private constant pool when every reference is a recognized store or a proven
constant-index read that was replaced. It removes a literal write only when its
uses were replaced and its value is provably dead, and retains captured writes.
It does not push strings into table stores. Calls and control-flow boundaries
invalidate ordinary facts; a captured literal can be substituted only into an
immediately following simple local call, while retaining the write. Dynamic
indices, escapes, aliases, writes, unknown values and incomplete facts prevent
pool removal. In particular the sample's random selection uses a variable index:
the 201 entries cannot be replaced by one constant or removed while preserving
that behavior. The pass never guesses an omitted argument. It reparses and
structurally checks the output but debug hooks or allocation-sensitive behavior
may observe differences. The prior heuristic text cleaner remains disabled on
Lua 5.2 because it could discard register writes and break calls. A separate conservative register pass folds adjacent field lookups, recovers
supported SELF method calls, and can inline a call result into an immediately
following field store when local bindings are not captured and the result is
provably overwritten before its next use or a control-flow boundary. It does
not change execution order across calls or labels; comments block a rewrite.
It can also split the final lifetime of a reused register into a new local
named for an explicit `Instance.new` class, service/child call, or known
property such as `LocalPlayer` or `Character`, when the write dominates its later
references, no earlier closure can observe it, and the containing function has
no goto/labels. Constructor role detection also handles explicitly supplied
additional arguments without altering them. Lifetime splitting is rejected when
a closure created before or inside the initializer can observe the original
binding. Calls can receive explicitly assigned numeric, boolean or nil
arguments directly; overwritten pure writes can be removed. Captured field
receivers are only treated as stable if no nested function writes the binding.
Adjacent local argument aliases and numeric-for bounds can also be inlined
when snapshots remain valid, while receiver-style method calls are restored
only from explicit alias patterns. Field values may be placed directly into
stores when their source temporary is dead and the receiver is stable. These
passes keep calls and their original arguments; they do not fix missing data.
For an explicit `Connect` register/receiver/callback sequence, the callback can
be moved into the call only when all intermediate bindings are uncaptured and
dead before any subsequent read. Method lookup and callback creation retain
their order, including when callbacks are nested. Redundant assignments from a
local to itself and unused uninitialized generated locals can be removed.
A primitive with a single dominating local write can be substituted in supported
uses only when there are no jumps or captured writes and every read is dominated.
At block boundaries, an uncaptured generated local can be removed only when all
its references are confined to that block, its first access is an unconditional
write, and its containing function has no goto or labels. This permits some
branch-local constructor arguments, call results, and field receivers to be
inlined while remaining conservative about loop re-entry. Generic-for iterator
triples can also be inlined when the snapshots are dead and evaluation order is
preserved. Callback liveness examines supported branches and while loops, with
zero iterations and possible reads accounted for. An explicit one-character
comparison in a KeyDown callback can suggest a `key` parameter name; a table
with a directly stored field can similarly receive a field-derived role label.
These labels are not original names. Prior `valueN` candidate locals are also
eligible for these passes, subject to the same safety checks. Explicit string
register snapshots can be substituted into numeric table stores across other
stores when the source local is uncaptured; the table and its dynamic lookups
are kept. An adjacent call-result index can be folded when the table base is a
stable local. Barriers, captured writes, comments, and evaluation order restrict
these rewrites.
These passes cannot repair a missing argument or safely eliminate a dynamic
pool. Other bindings with a clear source-derived role get a descriptive name, and
remaining local registers get neutral `valueN` or `parameterN` names. Neutral names are
still temporary registers, not recovered variables, and globals with generated
names are left intact. More complex register lifetimes, branches and captured
bindings remain, so this does not remove every temporary or reconstruct the
original program. Debug/local introspection can observe removed assignments.
The candidate is not proven original or behaviorally equivalent.

`.psu` keeps the scope-validated raw reconstruction internally and falls back
to it if this optional pass fails, produces no changes, exceeds limits, or
fails validation. A separate conservative final readability pass may still
apply afterward. It still sends one output file. `.decomplier` can apply the
same static pass to a scope-valid Lua 5.2 candidate bearing the PSU source
marker or `.psu.readable-candidate.lua` filename (optionally followed by
`.txt`). These are forgeable routing hints, not proof of PSU origin. No PSU
interpreter runs on that path. Failure retains the submitted bytes. Invalid or
out-of-scope labels, empty/binary/non-UTF-8 raw engine outputs, and unsupported
syntax are rejected. Parsing does not establish behavioral equivalence.
The cause of any previously reported raw-output failure is unknown without
its generated output or a more specific diagnostic.

The former separate `.psulog` Discord command is retired; its isolated
internal test harness remains documented in [LOGGER.md](LOGGER.md).

`.psu` now optionally observes the original Luau wrapper in the same disposable
Luau/WASM simulated environment used by `.dump`, without requiring bubblewrap.
This is runtime execution, not static analysis and not an OS security sandbox;
operators must use a hardened isolated deployment for untrusted inputs. Set
`PSU_RUNTIME_TRACE=0` to disable the new runtime step. No synthetic callbacks
are replayed simply because they were registered. Execution is bounded and
failure/timeout leaves the validated candidate unchanged.

Only exact observed `Instance.new` and `game:GetService` calls with a single
simple literal argument are used to provide role labels for single-write local
bindings whose own explicit call matches. Exact register-pattern matches are
counted internally and no observation log is inserted in the Lua file. These
labels are not recovered original names, and matching events cannot prove a correspondence to the
unluac candidate. No observed call is inserted as executable code. Simulated
values, unexecuted paths, unsupported APIs and runtime errors can all limit or
change observations. The command still returns one unverified Lua file.

A bounded baseline check of external sample `1e56b5fe5feb9a94` (SHA-256
`1e56b5fe5feb9a94c754a4d44a447aebb1ab9c12528b30d4680d8cf254948708`)
was performed in an additional OS-isolated test environment. It recorded 98
simulated events on its initial path; the supplied Lua 5.2 candidate had 11
matching register patterns, 8 distinct supported observed calls and no
safe single-write local role labels. This test supplied the reconstruction to
the pipeline rather than testing a complete unluac run. Registered callbacks
and other unexecuted paths were not explored; neither the counts nor the
matching patterns establish original source or behavior.

The Lua 5.1 writer rejects out-of-range operands, invalid opcode modes and
jump offsets rather than masking them into unrelated instructions. It also
preserves raw byte-string constants. SETLIST with an unrepresented extra word
is rejected. These checks are not a bytecode verifier or proof of the VM model.
The bot's final optional, bounded decoded-source pass removes only local
register self-assignments, unreferenced uninitialized generated locals,
immediate same-block goto/label jumps and unreferenced unique labels; it can inline a literal assigned immediately before a single
return when the local is not referenced by nested functions. It checks the AST
after precisely these changes and retains the earlier candidate on failure.
Debug hooks/local introspection may still observe differences. It can switch
the reported output syntax to Lua 5.1 if the result parses as such, but it does
not remove arbitrary goto or recover original local names. The unmodified
unluac source is kept internally for comparison when this pass changes output.
