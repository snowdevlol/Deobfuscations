# Experimental Loader Cracker

`.loader` accepts one HTTPS URL, attachment or fenced code block. A code block
is analyzed as source even when it contains multiple URLs. The bot attempts
recognized MoonSec V2/V3 and Luraph v14.7 engines, tries direct static analysis,
then may try the existing Arena Env logger; the logger is a partial simulation,
not recovered source. Executing engines respect safe mode, and the logger also
respects `DISABLE_ENV_LOGGER`. Other families are not automatically decoded.

`loader-analysis.js` recognizes a deliberately narrow Lua 5.1 shape: a single
direct `loadstring(game:HttpGet("https://..."))()` in a top-level
`game.PlaceId == <integer>` branch, or a two-statement literal table indexed
by `game.PlaceId`. It rejects computed URLs, other conditional shapes, GameId
comparisons, local rebinding and conflicting URLs. Findings are
static candidates, not proof a branch is reached or a URL is a valid payload.
The bounded entry point parses in a subprocess; URL syntax screening does not
replace public DNS and redirect validation at fetch time. Luau-only syntax,
encoded IDs and opaque tables are not yet supported by the recognizer.

When direct extraction finds nothing, the bot can simulate up to four literal
`game.PlaceId == N` comparison IDs individually. Each run uses that PlaceId,
a fresh simulated JobId and HWID, and the existing executor-name simulation.
`GameId` remains the environment's independent mock value; it is not inferred
from PlaceId. The existing optional OS sandbox for Env remains deployment-dependent;
WASM and a worker process alone are not OS isolation. A candidate URL is retained only for an unambiguous observed
`HttpGet` result passed into `loadstring`. These runs do not fetch remote
content; paths, guards, syntax, timeouts and logger fidelity limit the results.
Random identities are synthetic and may not satisfy a real host's checks.

The select menu belongs to the requester and expires after 10 minutes; it is
bound to its originating message. Only the selected URL is fetched. Roblox
public metadata is best-effort and its universe name may not be the precise
sub-place name. The first 10 places get a metadata lookup; other places display
their ID. A selected ID is passed to the existing Obscura host adapter, which
simulates its own random session values. IDs the adapter would silently replace
are refused instead. No arbitrary HWID or PlaceId headers are sent to other
hosts. The command cannot guarantee bypassing gates or authenticated services.

If the selected payload has a recognized supported protection, the bot tries
that engine. Failed, unsupported or partial output returns the fetched text
unchanged, rather than describing it as cracked. Selected downloads use the
existing public-DNS/redirect controls, limits and screening. Results are
unverified and should not be executed. Tests use authored fixtures and mocked
services; they do not establish compatibility with every real-world loader.

## Draft update message (do not publish before release verification)

**Experimental Loader Cracker**
- `.loader` accepts an HTTPS URL, attachment or code block, and offers a
  requester-only map picker for supported PlaceId loader shapes.
- Existing supported deobfuscation engines and a bounded simulated Env fallback
  can produce candidates. Simulated sessions use a candidate PlaceId with fresh
  JobId and HWID; they do not prove reachability or unlock protected content.
- Only the selected link is fetched. If supported deobfuscation cannot produce a
  candidate, the fetched text is returned unchanged. Results remain unverified.
