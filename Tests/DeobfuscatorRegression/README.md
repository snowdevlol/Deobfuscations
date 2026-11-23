# Cross-engine regression runner

Run selected ExFuscator, Hercules and Luraph tests together and emit a JSON
report with test and skip counts. This covers bounded decoded instruction models,
closure cells, control flow, tables, Luraph constant profiles and wrapper
comparison. It is **not** an end-to-end decryption benchmark for all tools;
ExFuscator/Hercules cases use synthetic instruction models, not obfuscator-
produced input/source pairs. Passing does not prove VM dispatch, equivalence,
or recovery of original source. No bot code is required to run the suite.

Install `ExFuscator/requirements.txt` and `luaparse@0.3.1` (for example with
`cd DiscordBot && npm ci`); Python 3.10+ and Node 22+ are required.

```sh
python3 Tests/DeobfuscatorRegression/run.py
# Opt in to executing fixed trusted synthetic programs only, using an installed
# Lua 5.1-compatible interpreter; no uploaded scripts or deobfuscator outputs
# from unknown inputs are run.
python3 Tests/DeobfuscatorRegression/run.py --lua /path/to/lua51
# Optional pinned public samples; these are only read and statically analyzed.
python3 Tests/DeobfuscatorRegression/run.py --luraph-samples /path/to/luraph-samples
```

The sample directory should contain `v1.lua`, `v2.lua`, `v3.lua`, `v4.lua` and
`v5.1.lua` from the upstream corpus listed in `Luraph/ConstantDumper/README.md`;
the tests verify their blob hashes. Fixtures are not included. Without `--lua`,
execution-dependent cases are skipped; the self-capture regression still runs
its static checks. Without `--luraph-samples` real-corpus cases are skipped.
The report records both flags and skipped counts. Missing dependencies, timeouts,
all-skipped cases and failed tests cause a nonzero exit. Runtime is only a test
of the specified synthetic model, not an isolation mechanism for untrusted code.
An optional `v6.3.lua` enables a hash-pinned negative regression: the current
reader rejects it and the wrapper comparison identifies differences; it does not
support v6.3.
