# Vendored MoonVeil deobfuscators

Two third-party MoonVeil projects, kept **verbatim**. Every file here is
upstream's, unmodified, and reviewed as such. Since 2026-11-16 one adapter
(`DiscordBot/src/moonveil-v2/external-analysis.js`) runs the two analyzers as
separate processes, as a fallback reader — nothing is imported from this tree,
and no file here is edited.

## How the bot uses them

Our own MoonVeil path needs a `luau` interpreter, and for 1.x a built CLI. When
that path answers "I cannot read this", `.mnv` / `.mnv2` can instead ask these
two, which are static and need no Lua VM. Two independent switches:

| switch | meaning |
| --- | --- |
| `MOONVEIL_EXTERNAL_ANALYSIS=1` | allows the fallback to run (off by default in a checkout; set in the image) |
| `MOONVEIL_PYTHON` / `MOONVEIL_AXOM_PYTHON` | which interpreter to use |
| `MOONVEIL_AXOM_PYTHONPATH` | where axom's pinned dependencies live |

What each tool accepts, measured against the code that decides it:

| tool | builds | why |
| --- | --- | --- |
| `moonveil-2.1.0/` | **MoonVeil 2.1.0 only** | `extractor.py` refuses any head that is not exactly `MoonVeil 2.1.0` |
| `axom-moonveil-deobfuscator/` | **MoonVeil `v1.x` and `2.x`** | `core.py` branches on the detected family: `v1.*` → v1 lifter, `2.*` → v2 lifter, anything else → `unsupported_family` |

Neither is a Luraph tool: a Luraph 14.x file is not a MoonVeil build and both
refuse it. axom's own samples span v1.0.5, v1.2.1, v1.2.2, v1.3.0, v1.4.3,
v1.4.5, 2.0.5-beta, 2.0.12-beta and 2.0.26.

Two things the wiring refuses to blur:

* A **candidate** from axom is delivered behind a banner naming axom, its commit
  and its own `recovery_complete` / `equivalence_proven` values. It is never
  called source and never presented as this bot's reading.
* A **pure analysis** (the 2.1.0 bundle: constants, VM layout, prototypes,
  opcode handlers) is delivered as a comments-only file, so what arrives holds no
  Lua at all. Its own report says `universal_decompiler: false`; so does the file.

When the fallback is disabled, has no interpreter, or no tool claims the build,
the original refusal is what the user sees — never a downgraded silence.

| directory | upstream | commit | licence |
| --- | --- | --- | --- |
| `moonveil-2.1.0/` | [Nonition/MoonveilDeobfuscator](https://github.com/Nonition/MoonveilDeobfuscator) → `moonveil-2.1.0/` | `f2fcc68bae5b9cfbab92cd58a722db3eabccdf50` | MIT, © 2026 Moonveil Profile Toolkit contributors |
| `axom-moonveil-deobfuscator/` | [axom0022/moonveil-deobfuscator-byaxom](https://github.com/axom0022/moonveil-deobfuscator-byaxom) | `518e8546d341d26e42e423e8ea4f64a46dc4405a` | MIT, © 2026 Axom |

Both upstream licences are MIT, and their licence texts are kept in place at
`moonveil-2.1.0/LICENSE` and `axom-moonveil-deobfuscator/LICENSE`. Their
copyright notices are untouched.

Credit for MoonVeil itself, and for the work these tools build on, goes to
**MooNard** — recorded here at the repository owner's direction.

## What each one is

**`moonveil-2.1.0/`** — an analyzer for the MoonVeil 2.1.0 family. It resolves
constants with a bounded static AST interpreter, detects the VM layout, extracts
prototypes, instructions and opcodes, and exports them as analysis data. It ships
two reconstructed samples under `results/` and says plainly that the analyzer
does not emit full source for arbitrary samples. Python 3.10+ and Node.js 18+
(bundled parser; no npm install, no Lua VM).

**`axom-moonveil-deobfuscator/`** — a Python pipeline that covers several
MoonVeil families (1.4.5, 2.0.12-beta, 2.0.26 and others), with a CLI, an
`examples/` set of `.deobf.txt` outputs and its own test suite. Its dependencies
are listed in `requirements.txt` (`luaparser`, `tree-sitter`, `tree-sitter-luau`)
and are **not** installed here.

## Verbatim, and how that is checked

Every one of the 223 upstream files was compared against the upstream git blob
hash of the same path: 223 matches — nothing added, dropped or reformatted, and
even upstream's own `moonveil-2.1.0/MANIFEST.sha256` is kept as it was published. A test re-checks this
tree against `MANIFEST.sha256` in this directory, so an edit to a vendored file
fails the suite instead of changing the archive quietly. `MANIFEST.sha256` has one
row per upstream file (223); the only files here that are ours are this README and
the manifest itself.

`.git`, `__pycache__`, `*.pyc` and any other build residue are not part of the
upstream trees and are not kept.

## Using them

They are read-only references. Their own READMEs are the source of truth for
running them — including their stated limits, which are honest: neither claims
to recover every MoonVeil file, and neither should be presented as if it does.
