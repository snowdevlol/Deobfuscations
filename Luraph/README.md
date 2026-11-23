# Luraph (experimental static reader)

The `CSharp/` source was supplied in `luraph-csharp.zip` by the repository owner, uploaded to the repository at commit `088f103b1ab22f030348ac0e1f440865e5af4e1a` (archive SHA-256 `d4a3239fa8f8ec9f18c7ce3cae0757966fea2efbc45b12dba24eb16f9e9a535f`). The original archive says it is open source, **but contains no explicit license or authoritative upstream link**. Redistribution rights have not been independently established; obtain the author's license or permission before external redistribution or deployment. Preserved upstream description is in `CSharp/README.md`. Build products, telemetry, caches, and the uploaded sample are intentionally excluded.

## What changed

The standalone CLI builds with .NET 10 and analyzes bytes statically; it does not evaluate the submitted Lua. The uploaded version silently replaced some unknown operations and incomplete fragments with NOPs and could return an unchanged non-LPH input as success. This integration rejects all NOPs and incomplete trailing fragments, rejects non-LPH input, refuses to overwrite an existing output, and guards any decompile candidate with an execution barrier. It still contains heuristic bytecode profiles, inferred opcode mappings, optimization passes, and fallback structuring: **no candidate is verified original source or behaviorally equivalent**. Never execute an untrusted input or candidate. A rejected instruction does not establish what it would have done. Other CLI analysis commands are also experimental.

`dotnet build CSharp/LuraphDeobfuscator.csproj -c Release` (from this directory). `dotnet run --project CSharp/LuraphDeobfuscator.csproj -- decompile input.lua --output candidate.lua --no-cache` writes a guarded candidate only if analysis succeeds. See the uploaded CLI's `--help` for further diagnostics. Paths and configurations provided to the standalone CLI are trusted operator inputs.

The Discord `.lur` command runs the compiled Linux engine with a private working directory, no inherited tokens, bounded stdout/stderr, CPU time and file size limits, a .NET managed-heap cap and a 30-second deadline. These limits are **not an OS sandbox, do not fully cap process memory**, and do not prove the parser secure. Failed or unrecognized input gets an error and no attachment. A successful candidate is verified for its marker and barrier and sent as a `.txt` inspection artifact. `.detect` recognizes an easily forged leading banner and can route to `.lur` experimentally; identification is not compatibility.

## Test corpus

49 samples, one chosen per labeled directory from [terrorlua/obfuscator-samples/Luraph](https://github.com/terrorlua/obfuscator-samples/tree/6fe426e556401fe204e704f3d424f0cdc90232dc/Luraph), commit `6fe426e556401fe204e704f3d424f0cdc90232dc`. The smallest eligible direct Lua/text file of 3,000–3,000,000 bytes was selected per directory. Labels come from the external dataset and are not independently verified; samples may contain untrusted or third-party material. They were **not executed or redistributed** here.

Final run: **0 guarded candidates, 39 deserialization failures, 8 no-marker rejections, 2 unresolved instruction rejections**, no timeouts. The `input.lua` included in the supplied C# archive was also tested separately and failed deserialization; no candidate was written. The latter were v13.5.8 and v14.6.2; reaching a lift does not prove decoded data or mappings correct. The matrix is `tests/corpus-results.json`, with Git blob hashes and paths in `tests/corpus-manifest.json`. These are single samples, not a determination that every variant in a family fails. No version is currently confirmed supported or equivalent.

To repeat, obtain the manifest-listed files under `<samples>/<version>/<name>`, then run:

```
dotnet build CSharp/LuraphDeobfuscator.csproj -c Release
dotnet run --project tests/Safety/Safety.csproj -c Release
python3 tests/run-corpus.py --samples /path/to/samples --engine CSharp/bin/Release/net10.0/LuraphDeobfuscator --report /tmp/luraph-results.json
```

The corpus runner validates each Git blob hash, caps process time and output size, disables the inferred-profile cache and runs the *static engine*, not the Lua samples. It exits nonzero if samples are missing, altered, time out or produce an invalid candidate. Decode failures are recorded outcomes, not successes. Source build and tests ran with a .NET 10.0.400 SDK verified against Microsoft's published SHA-512; Docker and live Discord deployment were not tested.

## Luraph Dumper

The separately supplied `Luraph_Dumper.zip` executes parts of submitted scripts using Lune, including stage-one code without the later mock environment. Its included binary is Windows-specific, and the mock environment is not demonstrated to be an OS sandbox. Its output contains observed constants, not recovered original source. It is **not bundled or exposed by the bot**; safe isolation, provenance/license review, Linux packaging and explicit labeling are prerequisites for reconsideration.
