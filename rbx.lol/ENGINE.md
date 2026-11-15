# Decompiler Engine Architecture

This document describes the rbx.lol decompiler engine (the Python modules in
this directory). It covers the pipeline, the intermediate representations,
recovery passes, validation, testing, and known limitations.

## Pipeline

    Input file
      -> Input detection (detect.py)
      -> VM loader execution + symbolic opcode analysis (vmsem.py, luai.py, luaparse.py, stubs.py)
      -> Register-level IR (ir.py) + basic blocks (cfg.py)
      -> Variable webs, constant/alias propagation (flow.py)
      -> Control-flow structuring (structure.py)
      -> AST cleanup and recovery passes (lift.py, fold.py)
      -> Closure reconstruction + safety gates (decompile.py)
      -> Declaration placement and semantic naming (lift.py, semantic.py)
      -> Output validation (validate.py)
      -> Optional conservative rename pass (../Renamer)
      -> Final Lua source

Entry point: `deobfuscate.py` (CLI). Core driver: `decompile.py`
(`decompile_source`, `decompile_function`).

## Input detection (detect.py)

`classify_input(src)` classifies raw input before analysis and returns
`{kind, confidence, evidence, fatal}`:

- `empty` (fatal): input is empty or whitespace only.
- `binary` (fatal): NUL bytes or a low printable-byte ratio.
- `packed_rbxo_container`: packed rbx.lol bytecode container signature
  (structural check from `vmsem._looks_like_rbx_packed_bytecode`); accepted.
- `lua_source`: a hint only, never used to reject input (the VM loader itself
  is Lua source).
- `unknown`: no strong evidence; accepted so the VM loader can decide.

Fatal kinds are rejected by the CLI with exit code 1 and the evidence is
printed. No input is ever labelled with an obfuscator name without structural
evidence.

## IR and AST

The register-level IR (`ir.py`) is produced by symbolic execution of every VM
instruction (`vmsem.py`). Basic blocks (`cfg.py`) carry statements and
terminators (`ret`, `goto`, `cond`). `flow.py` builds SSA-like variable webs
(`Var` objects with stable identity) and propagates constants.

The lifted AST (`lift.py`) is a tuple-based tree with node kinds:
`s` (statement wrapper), `if`, `while`, `repeat`, `forin`, `fornum`, `return`,
`local`, `break`, `continue`, `goto`. Expressions: `k`, `var`, `up`, `g`,
`vararg`, `vsel`, `newtable`, `tkv`, `idx`, `call`, `mcall`, `func`, `len`,
`un`, `bin`, `cmp`.

## Control-flow recovery

- `structure.py` recovers if/elseif/else, while, repeat and generic-for
  structures from the CFG; irreducible graphs fall back to a faithful
  program-counter dispatcher (`_state_machine_body` in decompile.py) instead
  of dropping edges.
- `pass_generic_for` recovers `for k, v in pairs(t) / ipairs(t)` only when the
  iterator setup, state/control arguments, nil-exit test and break edge all
  agree; otherwise the while form is kept.
- `pass_fornum` recovers numeric `for v = start, limit, step` loops. It fires
  only when every element is provable from the lifted form:
  - a fresh `local` initialiser (assignment to an outer variable is rejected
    because `for` scopes its variable to the loop);
  - a pure, loop-invariant limit;
  - a constant nonzero step whose direction matches the guard operator
    (`<=` for positive step, `>=` for negative), including unwrapping
    `not (a > b)` style guards;
  - no other write to the counter inside the loop;
  - no `continue` in the body (it would skip the increment);
  - no closure capturing the counter (a `for` variable is fresh per iteration);
  - no use of the counter after the loop (the while form leaks the final value).
  When any check fails, the while form is kept unchanged.

## Data flow and scopes

`flow.py` provides variable webs, constant and copy propagation. `lift.py`
places local declarations at the least common ancestor of their uses
(`pass_declare`), merges declaration+assignment pairs, and hoists declarations
out of loops when the first occurrence is not a pure definition. Dead pure
assignments are removed by `pass_dead_locals` (fold.py); anything with side
effects is kept.

## Naming

`lift.Namer` plus `semantic.py` assign names from stable evidence only:
defining expressions (service names, `Instance.new` class, property access),
property/method usage across closures, and event-callback parameter contracts
(e.g. `Touched` -> `hit`). Every name carries a confidence score recorded in
`name_report`; without evidence variables keep neutral names (`variable`,
`argument`). No Roblox API names are invented.

## Output validation (validate.py)

`validate_output(source)` never edits output. It checks:

1. Syntax validity with the project parser (`luaparse.parse`).
2. Printer fallback markers: `?v` (unresolved variable) and `up<N>`
   (unresolved upvalue), which indicate partial reconstruction.

The CLI prints validation warnings on stderr by default; `--strict-validate`
exits with code 2 when issues exist, and `--skip-validation` disables the
stage.

## Error categories

- Rejected input (fatal detection failure): exit 1 with evidence.
- Unsupported script: `Error: this does not look like a supported rbx.lol VM
  script`, exit 1.
- Partial reconstruction: nested prototype errors are raised, never printed as
  comments; validation warnings list unresolved markers.
- Internal decompiler failure: captured per-function in `Func.error` and
  re-raised as a `ValueError` by `decompile_source`.

## Supported features

- Lua 5.1/Luau source loading with Roblox global stubs.
- rbx.lol VM variants: interpreter location, per-opcode symbolic semantics,
  nested prototypes, closures and upvalues.
- Control flow: if/elseif/else, while, repeat, numeric for (evidence-gated),
  generic for (pairs/ipairs, evidence-gated), break, state-machine fallback.
- Expressions with correct precedence and parenthesisation, method calls,
  table constructors, varargs, multiple returns.
- Conservative semantic naming with confidence scores.

## Known limitations

- Only the rbx.lol VM is supported; other obfuscators are out of scope.
- Luau type annotations, type aliases and string interpolation are not
  recoverable from bytecode (types are erased at compile time); generated
  output is plain Lua-compatible Luau.
- `continue` inside a candidate numeric-for loop keeps the while form.
- Source-fidelity and behavioural-equivalence metrics are not measured (no
  original sources are available); only syntactic validity and structural
  checks are claimed.
- Tests were authored in this environment but could not be executed here
  (no Python runtime); run them locally before relying on results.

## Testing

    cd rbx.lol
    python3 -m unittest test_regressions -v   # existing regression suite
    python3 -m unittest test_overhaul -v      # detection, validation, fornum

## CLI usage

    python3 deobfuscate.py input.lua                 # writes input_deobfuscated.lua
    python3 deobfuscate.py input.lua -o out.lua      # custom output path
    python3 deobfuscate.py input.lua --verbose       # progress to stderr
    python3 deobfuscate.py input.lua --no-rename     # skip the rename pass
    python3 deobfuscate.py input.lua --strict-validate  # exit 2 on validation issues
    python3 deobfuscate.py input.lua --skip-validation  # skip output validation
