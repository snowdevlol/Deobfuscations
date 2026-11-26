# Public XHider sample catalogue

These are externally published examples, not created by this project. Do not
execute them. The URLs point to commit
`c814dbe0de976d236e553f73157d932e4eff4047` of
[BlackCatOfficialytb/xhider-deobfuscator](https://github.com/BlackCatOfficialytb/xhider-deobfuscator)
(AGPL-3.0). The collection labels these XHider modes but the labels and scripts
have not been independently authenticated. The repository also contains files
named `*.decrypted.lua`; their correctness is not independently verified, and
some describe results from dynamic execution. None were executed in our tests.

The table reports the initial Python `inspect_xhider.py` result. Separately,
the C# source was compiled for a local .NET 10 test harness, replacing
`GeneratedRegex` declarations with equivalent ordinary regular expressions
because the harness lacks source generators. After the direct-image addition,
the C# harness produced two source-like candidates (`basic` and `basic_b1`) and
one static partial image report (`basic_1`); the other 12 yielded no output.
A quoted-container heuristic now also returns an unverified source-like candidate
for the separate `basic_mode/print_hi.lua` variant; concise unresolved-opcode
comments are preserved, while the full raw report remains on the partial path. In a wider
local corpus of 82 public `fibo` and `print_hi` files, the current harness
produced three source-like candidates, three partial reports, and no result for 76
files. The partial reports contain
undecoded opcode bytes and constants, not source or verified behavior. No
protected Lua was executed. This is not a test of the
production .NET 8 Docker build, and a candidate is not proven equivalent. See
the repository for more examples.

| Upstream sample | Bytes | SHA-256 | Python inspection result |
|---|---:|---|---|
| [basic](https://github.com/BlackCatOfficialytb/xhider-deobfuscator/blob/c814dbe0de976d236e553f73157d932e4eff4047/basic_mode/fibo.lua) | 5069 | `99464a510b3fa28406bcb8c8221c38e4437f9c240ad019a296d491a871e36c8e` | 1 candidate image |
| [basic_1](https://github.com/BlackCatOfficialytb/xhider-deobfuscator/blob/c814dbe0de976d236e553f73157d932e4eff4047/basic_1_mode/fibo.lua) | 6186 | `05fa5d64af0b9e565a135f0a878c0188cf3718b583a0bc1e2dabddf9a8a34d93` | unsupported: ambiguous or missing key table |
| [basic_b1](https://github.com/BlackCatOfficialytb/xhider-deobfuscator/blob/c814dbe0de976d236e553f73157d932e4eff4047/basic_b1_mode/fibo.lua) | 4679 | `f268bce500aceeaace9df3d56694ba15562ec285224e74a38bd9da2984dc0f1b` | unsupported: ambiguous or missing key table |
| [flow](https://github.com/BlackCatOfficialytb/xhider-deobfuscator/blob/c814dbe0de976d236e553f73157d932e4eff4047/flow_mode/fibo.lua) | 22069 | `04e7590df5d54df7e76322360a0a4460882da8d895ca77a8f1e7a5781259d216` | unsupported: expected exactly one XHD marker |
| [ibs](https://github.com/BlackCatOfficialytb/xhider-deobfuscator/blob/c814dbe0de976d236e553f73157d932e4eff4047/ibs_mode/fibo.lua) | 23059 | `6ff9c7c134309ae2f728a1ba08269b968352ce9222d3b2acec165b7912ad7e4a` | unsupported: expected exactly one XHD marker |
| [ibv](https://github.com/BlackCatOfficialytb/xhider-deobfuscator/blob/c814dbe0de976d236e553f73157d932e4eff4047/ibv_mode/fibo.lua) | 6922 | `bbd6d27c06c7d92eb5e6a5d05de0fc6bf911d14b3878844ff09aa65d2b5209df` | unsupported: expected exactly one XHD marker |
| [l1](https://github.com/BlackCatOfficialytb/xhider-deobfuscator/blob/c814dbe0de976d236e553f73157d932e4eff4047/l1_mode/fibo.lua) | 33761 | `243fd6a6574003f2ef8e748550dc4b8d19764c29e81514d9a7531f320cc7ca5b` | unsupported: expected exactly one XHD marker |
| [l2](https://github.com/BlackCatOfficialytb/xhider-deobfuscator/blob/c814dbe0de976d236e553f73157d932e4eff4047/l2_mode/fibo.lua) | 14450 | `0ba2d85abcd4fe7d73c057e4461810332833ac07b50dae2811b7b6165028acbb` | unsupported: ambiguous or missing key table |
| [l3](https://github.com/BlackCatOfficialytb/xhider-deobfuscator/blob/c814dbe0de976d236e553f73157d932e4eff4047/l3_mode/fibo.lua) | 59388 | `de1fc245df6fb852234c110ae033f166f2d964c74b91044c60aa44a3c4d80f56` | unsupported: ambiguous or missing key table |
| [l4](https://github.com/BlackCatOfficialytb/xhider-deobfuscator/blob/c814dbe0de976d236e553f73157d932e4eff4047/l4_mode/fibo.lua) | 44441 | `2e6adab3d317829b16b77bdd92e1e36db96666570ec6aca64feb13cd6605a021` | unsupported: expected exactly one XHD container |
| [light](https://github.com/BlackCatOfficialytb/xhider-deobfuscator/blob/c814dbe0de976d236e553f73157d932e4eff4047/light_mode/fibo.lua) | 2607 | `854ea9a7cf4a1889d69a449885270dd57f33fb00d685dc70da1b446613fb85a5` | unsupported: expected exactly one XHD marker |
| [max_security](https://github.com/BlackCatOfficialytb/xhider-deobfuscator/blob/c814dbe0de976d236e553f73157d932e4eff4047/max_security_mode/fibo.lua) | 176614 | `0d95f6db3d1dfbc5237e07a7840d6d4fc49718b4ec95cb24c88a3af34ff7ee43` | unsupported: expected exactly one XHD marker |
| [normal](https://github.com/BlackCatOfficialytb/xhider-deobfuscator/blob/c814dbe0de976d236e553f73157d932e4eff4047/normal_mode/fibo.lua) | 17227 | `a88a0098dbbf22e111f8d66143a34d0b2f28efb984ee70dc1051c77b4136201e` | unsupported: expected exactly one XHD marker |
| [strong](https://github.com/BlackCatOfficialytb/xhider-deobfuscator/blob/c814dbe0de976d236e553f73157d932e4eff4047/strong_mode/fibo.lua) | 27888 | `1424b6db7f997d266139ab8ed97b8018ceb185df93dc836c336ccbd07d96ecd8` | unsupported: expected exactly one XHD marker |
| [weak](https://github.com/BlackCatOfficialytb/xhider-deobfuscator/blob/c814dbe0de976d236e553f73157d932e4eff4047/weak_mode/fibo.lua) | 3295 | `0c3008a5406c2a135a6412218eace43b7efa97a667feb2d293cb10fe3755096c` | unsupported: expected exactly one XHD marker |

Another collection has [many XHider-labelled scripts](https://github.com/aztvn/sample-obf/tree/2f9431d28d5522081bf24dd10dce097b6a98d6ca/xhider); no license was identified and those files were not imported or executed.
