# luau-vmp-deobf integration

Source: binxgtl/luau-vmp-deobf commit `2ef18387b69e94ce71e42d2b2c2456329f208f99`, MIT. The upstream engine and its profiles are unchanged. `.lph` now invokes `luraph-full --no-lua-expert` for selected Luraph v14.7 wrappers; `.mnv` invokes `deobf` for selected MoonVeil v1.4.5 wrappers. `.lur` remains the separate legacy constant reader. v15/v15.1 is not supported by the new `.lph` engine.

The Docker image bundles Python zstandard and Lune 0.10.5; no lua.expert upload is used. The adapter runs in a private temporary directory with a minimal environment and process limits. **This is not an OS sandbox.** The Luraph pipeline runs recovered input-derived parser/bootstrap code in upstream's lexical sandbox and may read files or interfere with processes if that boundary is escaped; process limits and environment clearing do not prevent access to the host filesystem, network, or same-user processes. Only use with trusted inputs. Upstream decompilation is best-effort and not equivalent to original source. `.mnv` labels results containing unhandled opcodes as partial.

Local validation: upstream's Python unit suite passed 344 tests, and static processing on five public MoonVeil v1.4.5 samples produced three incomplete outputs and failed on two. No public Lua sample was executed. Lune download and Docker are unavailable in the local sandbox; the Luraph pipeline and Railway deployment were not tested here.

## Investigation of reported incomplete outputs

The reported `Moonveil1.txt` output matched byte-for-byte the static result from
`MoonVeil/v1.4.5/0117c58ad59a8954.lua` in the public `terrorlua/obfuscator-samples`
revision `6fe426e556401fe204e704f3d424f0cdc90232dc` (input git blob
`d658455c8bac02a6f6ecbb7b6dff7fb445ac4be3`, output SHA-256
`0b9cb070a440be0cd52b83b58c250d2328e7b1eb61953a15ae0f94c85df11347`).
It contains 19 unhandled instructions across 5 opcode numbers. Some missing
handlers have fingerprints differing from upstream's stored signatures, but
matching loosely or applying another build's opcode profile cannot establish
correct semantics: opcode assignments, masks and keys differ per build.
No inferred opcode mapping was enabled. The other reported output matches the
public `MoonVeil/v1.4.5/0aef49f3f3ef8bc8.lua` (input git blob
`7cd522feb7a354e6bea3436e70d240e6b1b06d13`); its output has 971 unhandled
instructions across 14 opcode numbers. Both submitted outputs were reproduced
byte-for-byte by the unchanged upstream engine. No recovered code was run.

The reported `Luraph/v14.7/01385d4abb32dd0a.lua` (git blob
`8a649db6be6aaa2446c831b83590c3fadd77b393`) is classified as `not-luraph`
by upstream's static loader diagnostic: it finds no LPH streams or long-bracket
payloads. Its version banner alone does not establish compatibility. In
contrast, the upstream corpus fixture `02779a141d5f7738.lua` is recognized as
`single-stream-zstd` by the same detector. No claim is made about the source's
actual protector based on a missing signature. The reported wrapper remains
unsupported; no generic workaround or recovered source has been established.

To repeat the static report tests with the three files named as above in a local
directory, run `LUAUVMP_DEPS=/path/to/deps LUAUVMP_REPORTED_SAMPLES=/path/to/samples node --test DiscordBot/test/luauvmp-reported-samples.test.js`.

On failure the bot logs only a fixed `[lph] worker failure: ...` category,
never raw engine output. User-facing errors distinguish v15 and unsupported
v14 wrappers. The stage number, when present, reflects the last reported stage,
not proof of the exact cause.
