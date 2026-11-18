# Arena Deobfuscations — Hercules

**Copyright © 2026 Arena Deobfuscations** for the bot integration, adapter, branding, tests, and documentation in this repository.

Hercules is processed with a static Python deobfuscator. The bot never executes the submitted Lua or the recovered output.

## Bot commands

- `.hec` — run the Hercules deobfuscator directly.
- `.deobf` — detect supported Hercules payloads automatically.

## Supported formats

The bundled decoder recognizes certain Hercules **1.6.x, 2.0.0, and 2.0.1** VirtualMachine and Lua 5.4 BytecodeEncoder payloads. Recognition or extraction is not proof of correct reconstruction. The VM source generator currently publishes `SUCCESS` only for a very small, verified control-flow subset; complex programs return a static partial report and are rejected by the bot instead of publishing incomplete Lua. This deliberately changes the previous behavior, which could publish syntactically valid but incorrect source. BytecodeEncoder embedded-source extraction remains available; structural reconstruction of Lua 5.4 bytecode without embedded source is not yet verified.

## Static VM reconstruction and diagnostics

The VM analyzer retains every decoded instruction and prototype, constructs per-prototype control-flow edges, and recognizes closure-capture and extended `SETLIST` data records. A bounded AST generator reconstructs acyclic candidate functions without expression substitution. Register and upvalue names are synthetic; candidate functions with upvalues require the stated mutable capture bindings. Candidates in a partial report are **comments, not a connected executable program**.

The report includes instruction and opcode coverage, reconstructed candidate counts, branches and back edges, unresolved constants, AST/codegen status, and wire-format inferences. Unknown register values are not replaced by `nil` or `false`. The parser rejects truncated children, unknown record layouts, excessive counts and trailing bytes; the historical off-by-one constant-count recovery is explicitly flagged as an inference. Report text is capped and explicitly marks any truncation; `--mode disassembly` remains available for inspecting decoded records.

`SUCCESS` for VM is currently restricted to single-prototype programs using only `MOVE`, `LOADK` (boolean or non-empty ASCII string), `LOADBOOL`, `LOADNIL`, `RETURN`, `JMP`, `TEST`, and `TESTSET`, without inferred wire boundaries or unresolved references. Arithmetic, tables, fixed calls, comparisons, and upvalue access can be represented in isolated **candidates** but are not certified for arbitrary VM/runtime variants. `CLOSE`, `CLOSURE`, `CONCAT`, `FORLOOP`, `FORPREP`, `TFORLOOP`, and `VARARG` have no candidate handlers. Open calls, open returns, open `SETLIST`, loops, and captured closure integration remain unsupported. Lua 5.4 opcode semantics and runtime-dependent debug/environment behavior are not yet generally reconstructed.

For partial VM or Lua 5.4 structural analysis, the CLI writes the report to the requested output path and exits nonzero with `PARTIAL_SUCCESS`, `UNSUPPORTED_OPCODE`, or `RECONSTRUCTION_ERROR`; parse failures report `PARSE_ERROR`. Use a `.txt` output filename for a partial report. The bot does not attach the partial report as executable Lua. The legacy v1/v2 generator APIs remain in the project for explicit analysis, but they must not be treated as semantically verified output.

## Tests

```sh
python3 -m unittest discover -s Hercules/tests -v
# Optional isolated synthetic semantic tests, with locally installed runtimes:
HERCULES_TEST_LUA51=/path/to/lua5.1 HERCULES_TEST_LUA54=/path/to/lua5.4 \
  python3 -m unittest discover -s Hercules/tests -v
# Optional static-only regression of the pinned sample; never executed:
HERCULES_0122_SAMPLE=/path/to/0122f99ff444ae05.lua python3 -m unittest discover -s Hercules/tests -v
```

Some older Discord bot tests expect the previous VM generator to return success for `sample_calculator_maximum.lua`; they currently fail because that output discarded a decoder and generated functions with unbound arguments. Do not restore the false-success path merely to satisfy syntax-only assertions.

**Known limitation:** source-only presets such as `--light` and `-vr -se -cf` do not contain a VM/BytecodeEncoder payload and are not decoded by this engine. Hercules versions or payload formats outside the listed variants may also be unsupported.

## Runtime

Python 3.10+ with no third-party Python dependencies. The Docker image bundles the Python adapter and the Lua 5.4 syntax checker.

## License

The included Hercules deobfuscator distribution is provided with its Apache License 2.0 text in [LICENSE](LICENSE), which is retained. Arena-specific bot integration and other additions are identified above.
