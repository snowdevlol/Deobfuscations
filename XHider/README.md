# XHider: experimental static inspection

`inspect_xhider.py` is an initial research tool, **not a deobfuscator** and
not connected to the Discord bot. It recognizes one observed `XHD:` container
shape, extracts the embedded key and candidate referenced entries, and reports
candidate VM header fields, constants and opcode bytes. It never executes the
input. The result is JSON, not Lua source, and all matches and decoded data are
unverified; the regex-based wrapper match is not a Lua parser and can be forged.
Opcode semantics, control flow, guards and behavior remain unresolved. Other
XHider versions may not use `XHD:` and are rejected.

```sh
python3 XHider/inspect_xhider.py input.lua > inspection.json
python3 -m unittest discover -s XHider/tests -v
```

Input, decoded container, referenced entries, VM header counts and output
candidates are bounded; malformed or ambiguous wrappers fail closed. No Lua
loaders, protected artifacts or decoded bytecode are run. The implementation
studies container and image formats in [memcpython/lua-deobfuscators](https://github.com/memcpython/lua-deobfuscators/tree/d14f8520a8191a71f0049ea6af82da252d8a7c08/xhider/src)
commit `d14f8520a8191a71f0049ea6af82da252d8a7c08`, under MIT; see
`LICENSE-MEMCPYTHON.txt`. The upstream tool's decompiler has not been bundled
or independently validated.

The `tests/fixtures` samples are untrusted inputs from
[BlackCatOfficialytb/xhider-deobfuscator](https://github.com/BlackCatOfficialytb/xhider-deobfuscator/tree/c814dbe0de976d236e553f73157d932e4eff4047/basic_mode),
commit `c814dbe0de976d236e553f73157d932e4eff4047`; see
`UPSTREAM-SAMPLE-LICENSE.txt` (AGPL-3.0). `fibo.lua` is `basic_mode/fibo.lua`
(SHA-256 `99464a510b3fa28406bcb8c8221c38e4437f9c240ad019a296d491a871e36c8e`).
`other_variant.lua` is `basic_mode/print_hi.lua` (SHA-256
`a295ec6434985a1fb807f5bb5cde5f323cd3ba4a26beeb93bdefeb32d1c28e42`),
which lacks the recognized `XHD:` shape and is rejected. Their presence does not
prove the decoded image or recovered behavior is correct.
