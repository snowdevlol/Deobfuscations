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
card reports only this last stage's rename count and explicit unresolved marker
occurrences, not total previous transformations or a semantic-equivalence proof.
Its failure keeps the existing validated candidate. Lua input is not executed.
