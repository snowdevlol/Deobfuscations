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
retained. On success `.psu` sends one Lua file without an added banner, together with a
Discord result message; no raw comparison attachment is sent. When unluac output has comments, it is
kept unchanged and formatting is skipped to preserve them. The file is still an unverified reading
candidate and can have missing values or changed behavior. `.psu` processes
Latin-1 source bytes as required by the upstream implementation.

Arena Cleaner runs after the existing candidate stage when available. The result
card reports this last stage's renamed-name and change counts, explicit unresolved
marker occurrences (a lower bound), and unverified confidence. It does not count
previous transformations or provide a semantic-equivalence proof.
Its failure keeps the existing validated candidate. Lua input is not executed.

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
labels the fallback in the result message. This does not fix failures before
unluac or establish that the reconstruction matches the original program.
Unrecognized engine failures and invalid raw Lua now receive distinct fixed
stage codes without exposing input or internal diagnostics.

Some Lua 5.1 bytecode decompilations render control flow with Lua 5.2
`goto`/labels. Such output is labeled Lua 5.2, not Luau. A dedicated optional
static pass shows literal strings directly in numeric stores to a fresh,
unescaped local table, within one straight-line sequence. It retains register
writes, table stores, comments and control flow, stopping at every call, label,
jump, alias, dynamic key or other unrecognized statement. Its facts do not
cross blocks; it does not apply the generic Lua 5.1 cleaner. Debug hooks that
inspect or modify locals may observe differences. The output is an unverified
reconstruction, not proof of the original source or equivalent behavior.

`.psu` keeps the scope-validated raw reconstruction internally and returns it
unchanged if this optional pass fails, produces no changes, exceeds limits, or
fails validation. It still sends one output file. `.decomplier` can apply the
same static pass to a scope-valid Lua 5.2 candidate bearing the PSU source
marker or `.psu.readable-candidate.lua` filename (optionally followed by
`.txt`). These are forgeable routing hints, not proof of PSU origin. No PSU
interpreter runs on that path. Failure retains the submitted bytes. Invalid or
out-of-scope labels, empty/binary/non-UTF-8 raw engine outputs, and unsupported
syntax are rejected. Parsing does not establish behavioral equivalence.
The cause of any previously reported raw-output failure is unknown without
its generated output or a more specific diagnostic.

A separate opt-in `.psulog` command records partial runtime observations from
PSU Luau inputs in a simulated environment; it requires an OS sandbox and
never falls back to unisolated execution. See [LOGGER.md](LOGGER.md).
