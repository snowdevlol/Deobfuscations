# Engine audit

This is a bounded local audit, not a claim that every version or production deployment works. Input scripts and recovered output were not deliberately executed in the real-sample checks below. Static analysis or syntax validation does not prove behavioral equivalence.

## Results

- Discord bot suite: 2,111 tests, 1,909 passed, 0 failed, 202 skipped. This includes synthetic and mocked checks; skips include missing optional samples and runtimes.
- MoonSec V2: five public, pinned sample inputs went through the actual bot tool path and produced source output. Output behavior was not verified.
- MoonSec V3: a public sample is available locally, but the real engine could not be built or run here because .NET is absent. The previous MoonSec sandbox mount fix has only automated mount/adapter coverage here, not a real bubblewrap or Railway run.
- MoonVeil: the actual bot path returned an unverified candidate for the bundled v1.4.5 sample. With the image's pinned Python dependencies installed, 23 external analyzer tests passed and one runtime-equivalence test was skipped. These include v2.0.12-beta candidate and v2.1.0 analysis paths. A candidate or analysis is not necessarily complete source.
- Actual bot tool paths were exercised with bundled inputs for IronVeil V1, Luast, Clyde, Hercules, AZT and Goofy v14.1. AZT returned an inspection-only candidate. The tests assert each engine's own limits; a successful call is not proof of equivalent output.
- rbx.lol's Python regression suite: 53 passed, using unit/synthetic data. No original rbx.lol protected input was available for a real sample run, and its interpreter is not an OS sandbox.
- Additional engine Python suites: Hercules 129 tests (72 skipped), IronBrew2 334 (82 skipped), Eatfuscator 181 (31 skipped), AZT 19 (4 skipped), Luast 72 (0 skipped), GoofyScrator 100 (8 skipped), ExFuscator 390 (41 skipped); no failures in these runs. These overlap with the bot suite and must not be added to its totals as independent real-sample successes.
- The Goofy v14 bootstrap profile readers still recover bootstrap graphs only for three of the 19 submitted links; the other 16 are unsupported. None of those 19 is claimed as recovered protected source.

## Remaining production/sample checks

The workspace lacks .NET, Java and bubblewrap, so it cannot reproduce the Railway deployment or exercise the compiled MoonSec V3, 77Fuscator, IronBrew2 and XHider binaries under the deployment sandbox. The PSU adapter's successful raw/decompile production path also needs the relevant real dependencies and input. The real-sample rbx.lol path was not run. WeAreDevs, 25ms and PSU have synthetic or mocked tests, but no successful original protected-input bot-path run was established in this audit. Test those on the deployed bot with original protected files; supply the exact command, output/error and input when reporting a failure. Do not include tokens or private credentials.

The shared process adapter now passes the writable job directory separately from the read-only engine directory to bubblewrap. Mount ordering and adapter propagation are regression-tested, but these tests do not substitute for a real bubblewrap integration test.

### Follow-up: real Bubblewrap integration

A locally built Bubblewrap 0.13.1 was used with working user namespaces (not the Railway deployment). Luast's adapter and optional compact candidate needed their sibling project directories mounted read-only. Decomplier's PSU plugin and token comparison worker needed explicit read-only dependencies and a separate writable job directory. AZT and Eatfuscator also needed their engine directories available when launched through `prlimit`. Existing tests exercise these paths under Bubblewrap; the AZT deployed-layout test now uses an input in the job directory, matching production isolation.

The focused real-Bubblewrap pack for these fixes passed 107 tests, with one skipped. A separate full-suite run with actual Bubblewrap enabled, before the AZT/Eatfuscator fixes, reported 78 failures and 207 skips out of 2,114 tests. Several failures were resolved by those fixes, but the other failures have not yet been individually diagnosed: they can reflect sandbox integration defects, test assumptions, missing dependencies, or other causes. No claim is made that the full suite now passes with Bubblewrap. The ordinary full suite after these changes passed 1,912 tests, with 202 skipped and no failures. Local sandbox results do not establish Railway deployment or behavioral equivalence of recovered code.
