# Luraph 14.7: partial static envelope extraction

`.lph` and the Luraph button in `.deobf` attempt to unpack one observed 14.7 envelope without running the submitted Lua. The output is the VM implementation followed by VM data as base64 comments. **This is not the original program, readable deobfuscated source, or standard Lua bytecode**. Do not execute it. Unsupported inputs or worker failure return the original file unchanged with a warning. The original wrapper is not included in a successful extraction, so keep the input for any external dependencies and links.

The implementation is based on inspection of `deobfuscator/deobf/obfuscators/luraph_v147/unpack.py` in the user-provided `deob_Luraph_v14Full` / `fullsrc` material. The 14.7 plugin's own license is unclear; this independently implemented decoder does not incorporate the upstream plugin. Little-endian base85 groups and raw LZMA/Zstandard framing are format observations, not a claim of general version compatibility. `libzstd.so.1` is needed for Zstandard. Input is limited to 4 MiB, each decoded block to 4 MiB, and delivered output to 8 MiB; the bot runs the static worker under process, memory, CPU and time limits. These limits are not a security sandbox.

Tested without execution on synthetic LZMA envelopes and one public sample labelled 14.7: [00fb1d532a4c2096.lua](https://github.com/terrorlua/obfuscator-samples/blob/6fe426e556401fe204e704f3d424f0cdc90232dc/Luraph/v14.7/00fb1d532a4c2096.lua). That file produced 77,936 bytes of VM text and 357,103 bytes of VM data (SHA-256 `8ebcfc8253c404c4605ace0e7f74754bd484bee9d3a9fc79b1558e1f25f7cd95`). Three other public samples labelled 14.7 did not match the two-block envelope. Samples are linked rather than copied; their license is not established. A forgeable banner and successful unpacking do not prove provenance or correctness. No support for 14.2 or other versions is claimed.

The checked-in `synthetic-input.lua` and `synthetic-partial.txt` are a manually generated envelope and its partial extraction, not output from the official Luraph obfuscator.

Run synthetic tests: `python3 -m unittest discover -s Luraph -p 'test_*.py'`.
