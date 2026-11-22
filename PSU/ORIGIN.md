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
uses StyLua's verification; if it fails the validated candidate is retained
and the response reports that formatting was not verified. `.psu` processes
Latin-1 source bytes as required by the upstream implementation.

Local modifications: ambiguous unknown handlers are no longer guessed from
instruction type or treated as NOPs. Three unresolved register-writing shapes
now fail instead of being silently dropped; an exact instruction-table alias
with mapped keys is recognized as MOVE. Incomplete superinstructions are
rejected, and tail calls are classified before plain returns. These changes may reject variants that previously yielded output.
The field map and other upstream pattern heuristics are not proven correct;
no real PSU sample has been validated for these modifications.

Additional local safeguards bound bytecode fields instead of masking overflow,
validate closure capture metadata, and reject SETLIST forms needing an extra
word that this emitter cannot generate. Call argument classification now uses
the call expression rather than TOP or I.B found elsewhere in the handler;
unrecognized argument shapes fail instead of guessing. An unconditional
register copy/jump is lowered as MOVE plus JMP rather than conditional TESTSET.
These checks do not validate every upstream heuristic or establish equivalence.

Within the decoder's current flag model, raw numeric immediates are inserted
into Lua's constant pool for RK/LOADK use, while constant-encoded register
indices are resolved only when they contain valid numeric registers. This is
covered by synthetic IR tests, not by a real PSU compatibility corpus.
