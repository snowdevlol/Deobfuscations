# Synthetic example: nested numeric loops and break

This is one trusted development fixture, not a final coverage corpus.

1. [Original source](../tests/fixtures/loop_nested_break.lua)
2. [IronBrew-obfuscated output](../tests/fixtures/loop_nested_break.obfuscated.lua)
3. [Raw recovered candidate](nested_break.recovered.lua)
4. [Reconstructed candidate](nested_break.reconstructed.lua)
5. [Optimized candidate](nested_break.optimized.lua) and [recovery report](nested_break.report.json)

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

For this example the optimized and reconstructed outputs are identical: no
adjacent overwritten literal writes met the conservative optimization rule.
The outer loop meets the narrow fixed-integer rule and is rendered as a numeric
`for`; the inner loop remains explicit. Environment lookups and unpack calls
also remain explicit. Converting arbitrary VM loops or direct calls is not yet
proven safe for all inputs and Lua environments.
