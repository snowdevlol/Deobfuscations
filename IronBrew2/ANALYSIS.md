# IronBrew 2 reconstruction: initial analysis

This repository contains multiple unrelated deobfuscators. The IronBrew 2
implementation is in `IronBrew2/`; `Luast/deobfuscator/luastdeob/` supplies
its lexer, strict parser, AST and printer. This work extends the existing
pipeline rather than replacing it.

* `image.py`: bounded lexer, AST payload extraction, LZW/base36 decompression,
  profile-parameterized XOR reader and recursive chunk/instruction parser.
  Profile and image are heuristic candidates; malformed input fails closed.
* `profile_inference.py`: derives randomized serialization parameters from AST
  shapes; supports the pinned generator only heuristically.
* `dispatch.py`: resolves simple numeric dispatch conditions and retains
  handler ASTs, including unsupported instructions, for inspection. A word's
  virtual opcode does not prove it is executed or an independent instruction.
* `source_candidate.py`: checks a pinned VM skeleton, classifies exact AST
  handlers and lowers a narrow subset directly into register-local Lua AST.
  It has bounded branch expansion and a specific FORPREP/FORLOOP backedge,
  but no general CFG/SSA, full register liveness, variable lifetime splitting,
  or general loop/closure reconstruction.
* The current generator keeps explicit VM environment lookups, custom-unpack
  calls, arithmetic temporaries and numeric-loop mechanics. It does not recover
  original variable names. Scope, non-local control flow, errors, metamethods,
  return arity, and observable global/library replacements constrain cleanup.

In particular, native Lua numeric-for and direct calls are not automatically
interchangeable with the matched VM's loop and unpack handlers: tests already
show discrepancies for metamethods and replaced `unpack`. General loop shaping,
expression folding and elimination need proof of data/control-flow and effect
conditions. Unknown handlers are never guessed or executed; use `--handlers`
to inspect preserved candidate handler ASTs. The extractor is not a sandbox.

The candidate is unverified, and a passing finite synthetic differential suite
is evidence only for those cases. Independent originals, serialized bytes and
VM traces are separate oracles; none establishes equivalence for arbitrary
IronBrew forks or hostile wrappers.
