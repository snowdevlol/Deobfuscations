# Anti-tamper guard suites (not checked in)

Four guard suites were reviewed to make the simulated environment answer what a
real anti-tamper check reads. They are third-party obfuscator output, so their
bodies are **not** stored in this repository; only the behaviour they demand is
turned into assertions (`test/anti-tamper-fidelity.test.js`) and into detection
markers (`src/detect.js`).

Put the files in a directory and point `ANTI_TAMPER_DIR` at it to run the two
end-to-end cases. Hashes are enforced, so a different program under the same
name fails the test instead of silently changing what is covered.

| File | SHA-256 | Behaviour |
| --- | --- | --- |
| `goofyscator_antitamper-v13.3.lua.txt` | `29d59ee6324bbf69d8a93566ee9f61a275ea8026c29719bd370809b1d5d7ecf3` | Runs at the top level. Reaches its font-metric assertion (`runtime error-1301`). |
| `voltfuscator_antitamper-8.1.lua.txt` | `499211311522cac5baa3618e0f48e858e3a7aa60d4ac831dd976388c63167059` | Returns six `verify_*` functions; none run. |
| `centurion_antitamper-26.2.txt` | `c5d8ab91517a1562a32a22716c32e9850877e50374e584702a892d0f7f59561d` | Returns `collect_environment`; not run. |
| `snowveil_antitamper-v4.txt` | `26b6e1c79a81d24014f18045047648ec8f4510430d576b1cba34bca15448ae3c` | Returns `run_anti_tamper`; not run. |

```sh
cd DiscordBot
ANTI_TAMPER_DIR=/path/to/samples node --test test/anti-tamper-fidelity.test.js
```

## What the guards read

* **Goofy 13.3** — `debug.info(fn, "s") == "[C]"` for `type`, `pcall`, `error`,
  `tostring`, `tonumber`, `rawequal`, `rawget`, `getmetatable`, `xpcall`,
  `select`, `math.floor`; `rawequal`/`rawget` identity and `__index` traps;
  `table.freeze` really freezes and writing raises; `select("#", nil, false, nil)`
  is 3; `tonumber(" -23 ")` and `math.floor(-1.25)`; `InstanceHandle.new`
  identity with `SetAttribute`/`Destroy`; `MaterialService`
  `Set/GetBaseMaterialOverride` round-trip; `TextService:GetTextSize`
  measurements. Error codes: `runtime error-1501` (native fingerprint),
  `runtime error-1301` (text metrics), `runtime error-1010` (tamper flag);
  token `13907906`.
* **Voltfuscator 8.1** — six exported checks: environment (`typeof game`,
  `RunService:IsClient`, `getgenv`), line metadata, identity, native primitives,
  native behaviour with metatable traps, and a loader marker
  (`__voltfuscator_pHjdKmFTwArhAp == "File protected by Voltfuscator v8.1"`).
  Codes `C063 C064 C065 C076 C090 C092 C094`.
* **Centurion 26.2** — `collect_environment` records registers and constant
  pools, hashes them (`112365269`, `4196069975`, `*65599`, `*65521 ^`, mod 2^32),
  masks the record, compares Instance/Enum/`TweenService`/`BrickColor`
  properties, and reports failures as `CTN:<tag>:`.
* **SnowVeil v4** — `is_native_function` (`debug.info` `[C]`/`-1` plus
  `pcall(setfenv, f, {})` failing), a 32-bit API fingerprint
  (`1758982442`, ×33, mod 4294967291), 28 core and 71 extended function names,
  library identity (`getmetatable(lib) == nil`), `utf8.nfcnormalize`/`nfdnormalize`,
  `debug` profiling and memory categories, and `vector` natives. Digest starts at
  `3914134211`.

## Known gap

Goofy pins `TextService:GetTextSize("hi", 67, Enum.Font.TitilliumWeb,
Vector2.new(1, 10000)).X` to `24` and the second measurement's `.Y` to `442`.
Those numbers come from the engine's own font rasteriser, so the environment
models text metrics (advance table, greedy wrapping, frame clamping) and matches
the *shape* of the answer, not those two constants. The trace therefore stops at
`runtime error-1301`: a named rejection rather than a silent wrong answer.
