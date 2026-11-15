# MoonSec V2 (prototype, separate from V3)

`main.py` is a separate static deobfuscator copied from the current main branch of [neosnappp/moonsec-v2-deobfuscator](https://github.com/neosnappp/moonsec-v2-deobfuscator). DiscordBot invokes it through `discord_adapter.py` for `.ms2`; the MoonSec V3 C# project, web service, CLI, and `.ms3`/`.msc` route remain separate and unchanged.

## Compatibility checked

The Discord-attached version of `main.py` was run through its static `recv()` path on a size-stratified sample of 20 files from [terrorlua/obfuscator-samples/MoonSec/V2](https://github.com/terrorlua/obfuscator-samples/tree/main/MoonSec/V2). The current GitHub copy placed here differs from that attachment only by attribution comments and whitespace. Nineteen samples produced nonempty Lua output accepted by the tool's own AST validation; `dd269b07f78bb7f4.lua` failed with `encoded symbol absent from alphabet at byte 70`. The in-project copy was syntax-checked and tested on one representative sample. The V2 folder contains 883 samples; the full set was not downloaded or tested.

The sample embedded in the separately supplied obfuscator archive is not supported by this copy yet. It currently fails while identifying the byte reader (`reader cursor initial value absent`); skipping the first false-positive table in a temporary in-memory test exposed an additional float-reader mismatch (`float scale operation unresolved`). Treat this directory as a starting copy for manual fixes, not as complete MoonSec V2 support.

## Running locally

The original command is `python3 main.py input.lua`. It writes a fixed `output.lua` in the current working directory and then tries to open the output with `code`, `open`, or `xdg-open` through `subprocess`; do not run this CLI as the bot engine. The bot calls `recv()` through `discord_adapter.py`, which accepts explicit input/output paths, enforces size bounds, writes the result with private permissions, and never invokes the editor launcher or executes Lua input/output. The bot process runner also enforces its configured timeout and output limit.

## Source and licensing

GitHub currently reports no recognized license for the upstream repository. The repository owner has confirmed permission to include this copy in this project; that confirmation is specific to this use and is not a general upstream license. The existing `MoonSec/LICENSE` covers the V3 project only.
