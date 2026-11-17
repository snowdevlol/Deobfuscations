# MoonSec V2

This experimental static deobfuscator is separate from MoonSec V3. It was copied from [neosnappp/moonsec-v2-deobfuscator](https://github.com/neosnappp/moonsec-v2-deobfuscator); DiscordBot uses `discord_adapter.py` for `.ms2`. Some samples from the [MoonSec V2 collection](https://github.com/terrorlua/obfuscator-samples/tree/main/MoonSec/V2) were decoded, but unsupported alphabet and byte-reader variants remain. The full collection has not been verified.

From the repository root, use the adapter with explicit input and output paths:

```sh
python3 MoonSec/V2/discord_adapter.py input.lua output.lua
python3 MoonSec/V2/test_quality.py
python3 DiscordBot/test/moonsec_v2_adapter_test.py
```

The adapter calls `recv()` without executing Lua or launching an editor. In contrast, the original `main.py` CLI writes a fixed `output.lua` and attempts to open an editor. The parser covers some Luau constructs but is not complete, and successful decoding does not prove semantic equivalence.

## Source and licensing

GitHub reports no recognized license for the upstream repository. The repository owner confirmed permission to include this copy in this project; that confirmation is specific to this use and is not a general upstream license. `MoonSec/LICENSE` covers V3 only.
