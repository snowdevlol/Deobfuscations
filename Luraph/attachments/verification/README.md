# Before and after, byte for byte

## The pair

| | file | bytes | SHA-256 |
|---|---|---|---|
| protected input | [protected.lua](../protected.lua) — [upstream](https://github.com/terrorlua/obfuscator-samples/blob/6fe426e556401fe204e704f3d424f0cdc90232dc/Luraph/v14.7/071ece4a4f154e4a.lua) | 98,468 | `83a4c37622cb7bce7bee4d75d053e6d8f29a703501c4ca8434b45156c44a7734` (git blob `b6f5a3bf…`, same as upstream) |
| recovered interpreter | [`071ece4a4f154e4a.vm.luau`](071ece4a4f154e4a.vm.luau) | 68,286 | `20f1f13e09ef54cbceb5e49c5f6076be79cd5d27dd0a27aa78a231fa30b4567f` |
| recovered data | [`071ece4a4f154e4a.data.bin`](071ece4a4f154e4a.data.bin) | 102,795 | `41cc697fed3a411977fa74b5f77940848229398898979be92062b92e37bde7eb` |

`071ece4a4f154e4a.report.txt` in this folder is the report from the run that produced those two digests.

## Reproduce it

```
node Luraph/recover_envelope.js Luraph/attachments/protected.lua /tmp/rec-071
sha256sum /tmp/rec-071/vm.luau /tmp/rec-071/data.bin
```

The command writes the decoder's bytes with no reformatting, no patching and no execution, refuses to overwrite a previous run, and prints the same digests. The Python reference agrees on the data digest: `python3 Luraph/unpack_147.py Luraph/attachments/protected.lua /tmp/out` prints `LURAPH_DATA_SHA256` equal to the value above.

## What "after" is not

This is the **decoded container**: the interpreter text the wrapper carries and the VM data it feeds it. It is not the protected application. The program's own code stays inside the VM data, still in the VM's format, and is not decompiled here. The two recovered files are stored here exactly as the encoder wrote them — no reformatting, no line breaks inserted, no header added — so their digests can be checked against the report. They are Luraph's output for a sample whose source repository declares no license; permission to redistribute has not been established, and that limitation is unchanged by storing them. `../partial-vm.luau` is the same interpreter text *after formatting*, which is why its digest differs.
