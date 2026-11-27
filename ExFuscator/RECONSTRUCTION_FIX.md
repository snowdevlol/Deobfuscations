# Reconstruction regression: captures and table allocation

The source reconstructor previously rejected the whole decoded program if **any** prototype had captures, even when the explored entry path never constructed that prototype. It now checks entry captures and checks a child when a reachable CLOSURE is modeled. Capturing or nested children remain unsupported; no cell binding is guessed. This is conditional on the existing decoded CFG and dispatch model, not a claim that excluded code is unreachable in the actual wrapper.

The decoded `NEWTABLE` operation now emits an ordered fresh local instead of stopping, preserving table identity across register copies and retaining allocations even if a register is overwritten. This is a model-level improvement, not proof of the input's handler binding or VM equivalence. Metadata failures at a CLOSURE now report the parent instruction location; child-instruction errors still report the child's own location.

## Reference sample result

Static test through the real bot sandbox with upstream [`examples/user_sample_v52_obfuscated.lua`](https://github.com/neosnappp/ExFuscator/blob/642f823da4b9c264c211a27d3a1bd2bade3bee74/ExFuscator/examples/user_sample_v52_obfuscated.lua) (SHA-256 `0e371a27e4c76d6a07f1aa94ac0bc1ffc37247caaffb492f11031e0deb97cc29`): previously the bot returned `EXF_RECONSTRUCTION_UNAVAILABLE` because a global capture check had no instruction location. The model now progresses to prototype 0 instruction 3, unsupported opcode 183. The bot returns a guarded incomplete lift and conditional prefix, **not a recovered source**. Opcode 183 is not skipped or assumed harmless. The supplied user file that triggered the Discord error was not available for this test; it may fail for a different reason. Neither the reference sample nor its lifted output was executed.

## User-submitted sample

A separate user-submitted `exfuscator.txt` (SHA-256 `a15d4f4e090c18906ef0b8e3b6a4b62925867cb385eff4491071bb3c3a0085ea`) was analyzed statically in the bot sandbox, without running the input. The first unsupported reachable operation in the decoded model was `SCALL` at prototype 0 instruction 4. A bounded source pass now handles only a fixed-argument SCALL whose packed return is immediately consumed by a single-value SPILL, provided no decoded jump or state points to that SPILL, and emits environment lookup, method lookup and call in order. It also emits a constant-key table lookup without deleting potential `__index` effects. A fixed synthetic program tests lookup order and result count; it is not the user's input.

The user's sample now reaches prototype 0 instruction 21, `GETGF`, whose VM global resolver remains unverified. Source reconstruction still fails closed there; the current bot can attach its existing barrier-protected partial lift, which is **not** a recovered or runnable application. The opcode is not skipped or silently replaced with a host global. No general equivalence or successful devirtualization is claimed. The optional `DiscordBot/test/exfuscator-user-sample.test.js` uses `EXF_USER_SAMPLE` and the hash to retest this exact private sample without committing it.

The reference and user samples are not bundled here. Test with owned samples and do not execute untrusted input or output.
