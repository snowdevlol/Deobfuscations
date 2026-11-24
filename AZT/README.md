# AZT static inspector and AST candidate

Experimental standalone tooling for the output of [`AZT-Obfuscator-Soucre` commit
`0e9deef928aee9db388ea72f3ce5e7b8661876e2`](https://github.com/aztvn/AZT-Obfuscator-Soucre/tree/0e9deef928aee9db388ea72f3ce5e7b8661876e2).
Python 3.10+; no external Python packages. **The tools do not execute input Luau
or candidate output.** The Discord bot supports `.azt` and offers AZT in `.deobf`;
`.detect` recognizes this exact wrapper profile as advisory evidence.

## Usage

From the repository root:

```sh
# Parse the pinned wrapper, decrypt its container and inspect its AST/constant pool.
python3 AZT/inspect_azt.py input.lua -o analysis.json

# Optional readable Luau-like AST candidate, explicitly unverified:
python3 AZT/candidate.py input.lua -o output.candidate.txt

# Try the included generated sample:
python3 AZT/candidate.py AZT/samples/encrypted/sample-01.lua

# Optional: use an independently installed trusted Luau compiler to check
# candidate syntax before publishing the output (does not execute it).
python3 AZT/candidate.py input.lua -o output.candidate.txt --luau-compile /path/to/luau-compile
```

Without `-o`, output goes to stdout. With `-o`, a fully generated result is
written to a temporary file and atomically replaces the destination only on
success. Existing output is preserved on error (check the exit code); input
aliases, symlink destinations and non-regular destinations are rejected. A
shell `>` redirection is not protected by this behavior. Optional compile
checking uses a caller-supplied **trusted** compiler, times out after 10 seconds,
and suppresses raw diagnostics; compilation is not an OS sandbox or a proof of
runtime equivalence. On a failed or unavailable check, no new candidate is
published. Without the option, candidate syntax is not automatically checked.

The JSON contains 1-based constant references, byte-preserving `raw_hex`, and
`byte_text_latin1` for strings (Latin-1 is just a reversible byte display, **not**
a claim that the original text was Latin-1 or UTF-8). It also includes the
serialized AST as a structured candidate and raw four-byte IR records. IR
opcodes are intentionally numeric: the upstream compiler permutes them by seed,
and the runtime's behavior is not proven by an inferred number. AST operator
codes refer to this pinned serializer's format, not to the randomized IR.

The candidate renderer emits code-shaped text for inspection. It **omits the
runtime guards**, does not reproduce the wrapper's injected effects or global
and environment handling, and must not be treated as original source or an
equivalent executable. Original whitespace, comments, types, and spelling are
not retained by the upstream AST serializer; in particular the upstream
constant builder stores the low byte of each JavaScript UTF-16 code unit, so
non-ASCII source may already have lost information. Names outside the supported
ASCII identifier subset and non-finite numbers are rejected by the renderer.
Some malformed, unsupported or complex inputs are rejected rather than guessed;
valid syntax is not guaranteed for every possible payload. Do not execute
candidates from unknown inputs.

## Scope and trust

The supported profile is an exact byte-for-byte emitted wrapper fingerprint,
with only the payload literal and 16 checksum words masked. Wrapper whitespace,
renaming, different runtimes, and other versions are rejected. In particular,
public samples labeled AZT Moon 1.0.8 and AZT Obfuscator V3.0.2 are not supported;
see the [static reconnaissance report](../reports/azt-public-samples-84c9b399.md).
Those labels do not identify the user's closed-source version. A fingerprint is
not authentication: payload and checksum words remain attacker-controlled. The
32-bit container tag is checked but is not a MAC or proof of authenticity.
Container, constant pool, AST references, record counts, trailer and boundaries
are checked; decoding does not establish runtime behavior, reachability, original
source, or semantic equivalence. The embedded IR header is capped at 256
instructions by the upstream serializer; this is not a full VM disassembler.
The upstream runtime performs extra environment handling and effects, and the
candidate does not reproduce them. No general Random VM recovery is claimed.

Files are limited to 1 MiB, decoded container to 768 KiB, AST to 20,000 nodes
and depth 80, and report/candidate output to 4 MiB. These are resource bounds,
**not an OS sandbox**. The CLI rejects non-regular inputs and writes diagnostics
to stderr on failure; shell output redirection can still create an empty file.

## Tests and fixture provenance

```sh
python3 -m unittest discover -s AZT/tests -v
# Optional syntax-only Luau compilation of generated candidates; never runs them:
AZT_LUAU_COMPILE=/path/to/luau-compile python3 -m unittest discover -s AZT/tests -v
# Optional behavior comparison: runs ONLY the three hardcoded, reviewed
# synthetic originals and their exact SHA-256-pinned candidate outputs.
AZT_TEST_LUAU=/path/to/luau python3 -m unittest discover -s AZT/tests -v
```

The included `tests/fixtures/generated-wrapper.lua` is a generated wrapper
from the pinned upstream generator (SHA-256
`324b194904aa4b81fc586b559713c04a32045589d7c8d51d6efc735212149f89`),
produced from a harmless synthetic source using seed 42. Upstream requires a
local `assets/lph_vm_template.lua`; its checkout places the template at the
root, so we copied it into `assets/` in the temporary generator checkout.
`generator-oracles.json` records payloads and checksum words for eight synthetic
sources/seeds (42, 314159, 987654321, 700–704) and independently generated
plaintext AST hashes and pool bytes. Tests replace only the two variable wrapper
fields, check all eight against those generator oracles, verify random IR codes
are not given fixed meanings, exercise rejection paths, and optionally compile
the candidate syntax. These checks do not demonstrate semantic equivalence or
compatibility with arbitrary deployed versions.

The generated wrapper contains upstream VM template text. The upstream MIT
license is retained at `tests/fixtures/UPSTREAM-LICENSE.txt`.

## Three randomized samples

[`samples/encrypted/`](samples/encrypted) contains three independent outputs
from the pinned generator using cryptographically random 32-bit seeds;
[`samples/original/`](samples/original) contains the corresponding harmless
inputs. [`samples/manifest.json`](samples/manifest.json) records seeds, SHA-256
hashes and independently generated plaintext AST and constant-pool oracles.
Tests compare all three byte-for-byte against the relevant generator oracles and
optionally compile both originals and candidates for syntax only. A separate
opt-in runtime test executes only the three hardcoded, hash-pinned synthetic
originals and their exact pinned candidates, comparing specific printed and
returned values. It never executes obfuscated wrappers or arbitrary input. That
small test does not compare the wrapper's injected behavior or prove general
semantic equivalence.
