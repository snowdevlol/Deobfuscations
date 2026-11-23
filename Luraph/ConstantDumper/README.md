# Static Luraph constant dumper — experimental legacy profiles

This is a new, separate prototype. It **does not execute input Lua** or recover
source code. It supports one observed wrapper fingerprint each for v1, v2,
v3, v4 and v5.1; **it does not generally support all files or variants of
these versions**. The payload literal, comments and formatting may differ; otherwise the
wrapper AST must match a known profile. Changed executable expressions, names,
unknown tags and unrelated wrappers are rejected. In particular, the corpus used here has
no v5.0 sample, so v5.0 has not been tested. A banner is not proof of
compatibility. Unsupported tags or instruction layouts, truncated payloads,
excessive counts/depth and unexpected trailing data fail closed without a
partial dump. Input controls the payload; output is a static interpretation,
not a guarantee that the original program would use it or that all original
constants are represented.

Each profile implements the observed wrapper's prototype order, count biases,
tag values, string encoding and numeric reader. v1/v2 strings use scaled words;
v3/v4/v5.1 use XOR. In v5.1 the wrapper returns `string:sub(2)` when accessing
a stored constant, so the output string reflects that operation and records the
removed byte as `storedPrefixHex`. The observed v5.1 tag 239 does not have a
value assigned by the wrapper: it is labeled `unassigned`, not guessed as a
known constant type. Unknown tags are rejected.

Strings are byte values: base64 and hex are always provided; `utf8` is present
only for valid UTF-8. Prototype paths and indices are zero-based. Non-finite
numeric results are represented as strings. These checks do not authenticate a
forged payload or establish semantic equivalence.

## Try it locally

Install the bot dependencies first (`cd DiscordBot && npm ci`), then from the
repository root run:

```sh
node Luraph/ConstantDumper/cli.js /path/to/input.lua > constants.json
```

The CLI writes JSON, not executable Lua, and exits nonzero without printing a
partial dump for unsupported input. The bot routes `.lur` and the owner-only
`.detect` button to a separate static Node worker with bounded input and output,
a 30-second timeout, CPU and file-size limits and a V8 heap cap. These limits
are **not an OS sandbox or a full process-memory limit**; use an additional
container/VM and resource isolation for a public service. Discord live
deployment and the Docker image were not tested here.

Run the self-contained tests from the repository root:

```sh
node --test DiscordBot/test/luraph-constant-dumper.test.js DiscordBot/test/luraph-legacy-dumper.test.js
```

The optional real-corpus regression requires locally obtained copies, which
are not redistributed here. Name them `v1.lua`, `v2.lua`, `v3.lua`, `v4.lua`,
and `v5.1.lua` in the same directory:

```sh
LURAPH_V1_SAMPLE=/path/to/samples/v1.lua LURAPH_LEGACY_SAMPLES=/path/to/samples \
  node --test DiscordBot/test/luraph-constant-dumper.test.js DiscordBot/test/luraph-legacy-dumper.test.js
```

## Evidence and limitations

Corpus: `terrorlua/obfuscator-samples`, commit
`6fe426e556401fe204e704f3d424f0cdc90232dc`, directories `Luraph/v1`–`v5.1`.
Each blob was verified before analysis. Independent static binary readers
matched every resulting entry and consumed the entire payload. No samples
were executed or compared with their original programs.

| Corpus label | Git blob | Prototypes | Entries |
| --- | --- | ---: | ---: |
| v1 | `1ceb1be7632bcdffa8ff8ab692eee0180bf35f52` | 1 | 27 |
| v2 | `e850c803987a55951b9bd10cf94ef4961cdbbf29` | 1 | 3 |
| v3 | `75d978b4ae659692c9763a538e8b94262cf9c3b6` | 2 | 177 |
| v4 | `df315c5cf7cde5cc332580e411d43d8c876d4eec` | 1 | 10 |
| v5.1 | `48224c01979ae38f74652435c103e404ceb03bfe` | 9 | 43, including one unassigned tag |

A second v1 blob `f6c24f8c845b257652b4a8a403c7c4763b094f7f` is the same
sample with an extra trailing newline, not an independent variant. Synthetic
tests cover formatting/comment changes, rejected executable changes, booleans, binary strings, child prototypes, instruction layouts
where applicable, malformed/truncated input and rejected wrapper changes.
The old C# execution path has been replaced by this reader; historical corpus
reports document the earlier engine rather than claims about this one.

## Compare wrapper variants

The direct v1 API now uses the same pinned canonical-AST fallback as the legacy
entry point for formatting/comment-only changes to the observed v1 wrapper; it
still rejects changed executable expressions and other profiles. This does not
add support for a new Luraph version.

For investigation of an unsupported sample against a known reference:

```sh
node Luraph/ConstantDumper/compare-wrappers.js known-v1.lua candidate.lua
```

This compares Lua 5.2 AST structure while excluding comments, formatting, raw
literal spelling and the last call's string payload. It reports at most 32
structural paths and value/type differences without printing literal values or
the source. Inputs are bounded to 2 MiB each and comparisons to 400,000 nodes.
It needs a final identifier call with one literal argument, so other wrappers or
Luau syntax can be rejected. Equal ASTs do **not** authenticate the input, prove
the payload is valid, or establish runtime equivalence/version support. Neither
file is executed. As with other parsers, limits are not an OS sandbox.
