# MoonSec V2 (prototype, separate from V3)

`main.py` is a separate static deobfuscator copied from the current main branch of [neosnappp/moonsec-v2-deobfuscator](https://github.com/neosnappp/moonsec-v2-deobfuscator). DiscordBot invokes it through `discord_adapter.py` for `.ms2`; the MoonSec V3 C# project, web service, CLI, and `.ms3`/`.msc` route remain separate and unchanged.

## Compatibility checked

The static `recv()` path has been checked against representative files from [terrorlua/obfuscator-samples/MoonSec/V2](https://github.com/terrorlua/obfuscator-samples/tree/main/MoonSec/V2). In the current local regression run, `f59111719bb6d92c.lua`, `0165d0a7afe68fd0.lua`, and `d0fab42b7e19ef22.lua` produced nonempty Lua output; `dd269b07f78bb7f4.lua` still fails with `encoded symbol absent from alphabet at byte 70` and remains an explicitly unsupported alphabet layout. The complete 883-file collection is not treated as supported until it is tested.

The sample embedded in the separately supplied obfuscator archive is not supported by this copy yet. It currently fails while identifying the byte reader (`reader cursor initial value absent`); skipping the first false-positive table in a temporary in-memory test exposed an additional float-reader mismatch (`float scale operation unresolved`). Treat this directory as a starting copy for manual fixes, not as complete MoonSec V2 support.

## Running locally

The original command is `python3 main.py input.lua`. It writes a fixed `output.lua` in the current working directory and then tries to open the output with `code`, `open`, or `xdg-open` through `subprocess`; do not run this CLI as the bot engine. The bot calls `recv()` through `discord_adapter.py`, which accepts explicit input/output paths, enforces size bounds, writes the result with private permissions, and never invokes the editor launcher or executes Lua input/output. The bot process runner also enforces its configured timeout and output limit.

The focused reconstruction checks can be run with:

```sh
python3 -m unittest discover -s . -p 'test_*.py'
python3 ../DiscordBot/test/moonsec_v2_adapter_test.py
```

The quality regression tests cover confident Roblox identifier casing, preservation of
uncertain names, and semantics-preserving unary-expression formatting. They do not claim
that the unsupported alphabet layout is decoded.

Environment aliases created through `getgenv()` are tracked as well, so a property written
through an obfuscated environment alias is emitted through that same alias instead of
being misreported as an unrelated global.

The parser also accepts the Luau constructs needed by recovered Roblox scripts, including
typed numeric and generic `for` variables, generic functions, exported type declarations,
type casts (`::`), compound assignments, `continue`, and interpolated strings. Type-only
annotations may be omitted from reconstructed function signatures because they do not
affect runtime Lua semantics; source-backed type declarations remain preserved.

## Source and licensing

GitHub currently reports no recognized license for the upstream repository. The repository owner has confirmed permission to include this copy in this project; that confirmation is specific to this use and is not a general upstream license. The existing `MoonSec/LICENSE` covers the V3 project only.
