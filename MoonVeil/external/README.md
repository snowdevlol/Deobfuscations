# Vendored MoonVeil deobfuscators

Two third-party MoonVeil projects, kept **verbatim**. Every file here is
upstream's, unmodified, and reviewed as such. Since 2026-11-16 one adapter
(`DiscordBot/src/moonveil-v2/external-analysis.js`) runs the two analyzers as
separate processes, as the first reader for a MoonVeil upload — nothing is
imported from this tree, and no file here is edited.

## How the bot uses them

`.mnv` and `.mnv2` ask **these two first**. They are static — no Lua VM, nothing
executed — and axom exports a readable candidate for the `v1.`/`2.` families, so a
MoonVeil upload is answered with a candidate a person can read instead of our
register dump. Our own reader (which proves a delivery by running it) is asked
when these produce no candidate; its result is what carries the behavioural proof.
Switches:

| switch | meaning |
| --- | --- |
| `MOONVEIL_EXTERNAL_ANALYSIS=1` | allows the vendored tools to run (off by default in a checkout; set in the image) |
| `MOONVEIL_PRIMARY_TOOLS=0` | puts our own reader first again, with the vendored tools as the fallback |
| `MOONVEIL_PYTHON` / `MOONVEIL_AXOM_PYTHON` | which interpreter to use |
| `MOONVEIL_AXOM_PYTHONPATH` | where axom's pinned dependencies live |

What each tool accepts, measured against the code that decides it:

| tool | builds | why |
| --- | --- | --- |
| `moonveil-2.1.0/` | **MoonVeil 2.1.0 only** | `extractor.py` refuses any head that is not exactly `MoonVeil 2.1.0` |
| `axom-moonveil-deobfuscator/` | **MoonVeil `v1.x` and `2.x`** | `core.py` branches on the detected family: `v1.*` → v1 lifter, `2.*` → v2 lifter, anything else → `unsupported_family` |

A MoonVeil build outside those families is refused rather than guessed at.
axom's own samples span v1.0.5, v1.2.1, v1.2.2, v1.3.0, v1.4.3, v1.4.5,
2.0.5-beta, 2.0.12-beta and 2.0.26.

What a delivered file holds:

* A **candidate** travels as the program itself, under the single comment this bot
  puts on every file it hands back, and under the name
  `<name>.deobfuscated.lua`. The tool's own preamble — its banner, channel links
  and per-file warnings — is stripped before delivery.
* A **pure analysis** (the 2.1.0 bundle: constants, VM layout, prototypes, opcode
  handlers) is delivered as a comments-only file, so what arrives holds no Lua at
  all.

Attribution for both projects lives where it is required and where it can be
checked: their own `LICENSE` files, this README, and the pinned commits. It is not
stamped into a user's output file, and neither is the reply: it names the MoonVeil
build that was read and how far the delivered file can be trusted, nothing more.

When the vendored tools are disabled, have no interpreter, or no tool claims the
build, our own reader answers as it did before; when it too has nothing, its
original refusal is what the user sees — never a downgraded silence.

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
