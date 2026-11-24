# Synthetic example: nested numeric loops and break

This is one trusted development fixture, not a final coverage corpus.

1. [Original source](../tests/fixtures/loop_nested_break.lua)
2. [IronBrew-obfuscated output](../tests/fixtures/loop_nested_break.obfuscated.lua)
3. [Raw recovered candidate](nested_break.recovered.lua)
4. [Reconstructed candidate](nested_break.reconstructed.lua)
5. [Optimized candidate](nested_break.optimized.lua) and [optimized report](nested_break.optimized.report.json)
6. [Optional luac → unluac result](nested_break.unluac.lua) (unverified)
7. [Bot-readable output](nested_break.bot.lua), which additionally assumes standard Lua 5.1 `getfenv` and `unpack`

The obfuscated fixture was generated with the modified, instrumented temporary
build of the pinned IronBrew 2.7.0 upstream described in the main README. The
candidate was generated statically from that fixture using:

```sh
python3 IronBrew2/image.py IronBrew2/tests/fixtures/loop_nested_break.obfuscated.lua \
  --infer-profile --source /tmp/nested_break.recovered.lua
```

The result has synthetic register names and reflects reconstructed VM behavior,
not the original variable names or formatting. The local tests compare trusted
synthetic original, VM and candidate traces for several `flag` scenarios. This
does not prove general equivalence or support for arbitrary programs.

For this example both loops meet the restricted numeric-loop proof checks and
are rendered as Lua numeric `for` loops. The optimized candidate removes dead
control and index aliases, but keeps `_env` and `_unpack` to preserve the VM's
observable environment and call behavior. The reconstructed/optimized/unluac
files have 42/16/34 lines and 1369/451/860 bytes respectively, compared with
9 lines and 172 bytes for the original. None is guaranteed to match arbitrary
VM behavior; the unluac round trip is separately unverified.
