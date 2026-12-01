# Vendored MoonVeil deobfuscators

Two third-party MoonVeil projects, kept **verbatim**. This directory is a
research archive, not bot code: nothing here is wired into the bot, and nothing
in it is imported, executed or trusted by anything under `DiscordBot/`.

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
