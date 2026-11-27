# SnowVeil v3.9 sample archive — test report

Input: [`snowveilsmpl.zip`](https://github.com/z-7z/Deobfuscations/blob/d046ca689/snowveilsmpl.zip), SHA-256 `a69f861db04a95d5c29c55eda17a0acf2751a59d92fd9e6404b9b630c228ff67`. The archive contains 11 flat Lua files (1,175,608 bytes total). It was inspected before extraction; archive files are not included in this report.

Each input was tested individually through the same Luau backend and automatic comment-free cleaner used by `.snv`, once normally and once with `--compat`. The cleaner does not reconstruct original source. `--compat` deliberately changes selected introspection and mock type results.

| File | Bytes | Normal `.snv` | `.snv --compat` |
|---|---:|---|---|
| `dem.envlog.snowveil.lua` | 38,223 | Observed `print("v3.9 passed")`, `print("L$D BRO GIMME JOB")` | Observed `print("v3.9 passed")`, `print("L$D BRO GIMME JOB")` |
| `f.snowveil.lua` | 37,412 | Observed `print("test")` | Observed `print("test")` |
| `hi.snowveil.lua` | 269,082 | No file — no cleanable code observed | No file — no cleanable code observed |
| `hitboxzumhub.snowveil.lua` | 346,620 | No file — no cleanable code observed | No file — no cleanable code observed |
| `output1.snowveil.lua` | 42,271 | Observed `print("v3.9 passed lmao")` | Observed `print("v3.9 passed lmao")` |
| `output2.snowveil.lua` | 36,162 | Observed `print("v3.9 passed lmao")` | Observed `print("v3.9 passed lmao")` |
| `output3.snowveil.lua` | 40,676 | Observed `print("v3.9 passed lmao")` | Observed `print("v3.9 passed lmao")` |
| `output4.snowveil.lua` | 40,673 | Observed `print("v3.9 passed lmao")` | Observed `print("v3.9 passed lmao")` |
| `pOwnOauf.snowveil.lua` | 49,460 | No file — no cleanable code observed | Observed `print("Hello, World!")`, `print("Hello, World!", 6)` |
| `printhello.snowveil.lua` | 37,216 | Observed `print("hi")` | Observed `print("hi")` |
| `tlg.snowveil.lua` | 237,813 | No file — no cleanable code observed | No file — no cleanable code observed |

## Interpretation and limits

- Seven of 11 inputs yielded a cleaned trace in normal mode; eight yielded one with compatibility mode. These totals refer to these files and this run, not a general success rate.
- For `hi`, `hitboxzumhub`, and `tlg`, the uncleaned normal Luau backend reported `completed` but emitted no observed events. In compatibility mode only compatibility-warning events were emitted. No usable code was attached. A completed top-level run is not proof that the intended payload executed.
- For `pOwnOauf`, normal mode stopped with an empty runtime-error message; the comment-free cleaner could not produce code. Compatibility mode produced the two observed prints shown above. This is not evidence of a general bypass.
- The large samples were approximately 237–347 KB each, below the bot’s default 4 MiB input limit. Their missing output was not caused by the configured input-size cap.
- All outputs are partial observations in a simulated environment. Prints are observations, not proof of source recovery, full execution, Roblox equivalence, or bypass. Files may contain behavior not exercised during the run.

## Sample SHA-256

- `dem.envlog.snowveil.lua`: `e93cc5f4c6c6cd604b8d90be0307da11e8bcf8436058e2d7ac3c318454f6f720`
- `f.snowveil.lua`: `b6136230a8262ef577279c841f88ec1d96085867c7095caafa1fee205c15a4e9`
- `hi.snowveil.lua`: `53f2ec027c3eb8793fb9de8eb1403f98181d3e40a9aeb976e6df1f1ba8928095`
- `hitboxzumhub.snowveil.lua`: `55e3ee3d5f36ea7e41c18b7c8a427b450c5c74783cf787b9c1e37d58b8522f95`
- `output1.snowveil.lua`: `480bc9905c52006f84fad180498636def71c5ebd353ddccd52d6752f6236b189`
- `output2.snowveil.lua`: `44657a5177e27086ae93922fab2d1c853324168bb7db7bc71b5cee23c853b0d5`
- `output3.snowveil.lua`: `b9bdee4115b8d6a3494f02cbe6e97a22925f6be24efdd0411ce381084f79832c`
- `output4.snowveil.lua`: `1c6280631023b9837f6059e86b4c2e198b6d191c49297c33b6d46e9c4f35797e`
- `pOwnOauf.snowveil.lua`: `79aff752b70395e1925e8116cd2b544f3c6052382bcb2c9804526c127e692b69`
- `printhello.snowveil.lua`: `039e59dc24c23c4fb66117c4c425e28d8231dba316d3c1c0990ec30fd7787334`
- `tlg.snowveil.lua`: `7235dddd90203f094e528bec14371ca02b2ef7c27dc7f047bf3cb8e7e8e52c76`

## Follow-up investigation

Re-tested all 11 original inputs in both modes after protecting compatibility facades from `setfenv` and adding simulated legacy `spawn`/`wait`. The result remains seven cleaned traces in normal mode and eight in compatibility mode; `hi`, `hitboxzumhub`, and `tlg` still produce no usable trace in either mode. These changes do not resolve those samples.

Separately instrumented copies, not the original files, exposed errors swallowed inside `pcall`: normal runs reported invalid `debug.info` subjects. Before the facade protection, compatibility runs could mutate the Lua environments of native-like wrappers; the guard prevents that corruption but the instrumented runs still encounter invalid `debug.info` subjects. Optional missing-global tracing observed absent `spawn` and `wait` in two copies before their simulation was added, but also changes introspection and is not a faithful original execution. These observations are diagnostic leads, not proof of original behavior or bypass.
