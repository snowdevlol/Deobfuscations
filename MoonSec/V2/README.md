# MoonSec V2 (prototype, separate from V3)

`main.py` is a separate static deobfuscator copied from the current main branch of [neosnappp/moonsec-v2-deobfuscator](https://github.com/neosnappp/moonsec-v2-deobfuscator). The MoonSec V3 C# project, its web service, and its CLI are not modified by this copy. This Python prototype is not yet connected to the Discord bot or to a `.ms2` command.

## Compatibility checked

The Discord-attached version of `main.py` was run through its static `recv()` path on a size-stratified sample of 20 files from [terrorlua/obfuscator-samples/MoonSec/V2](https://github.com/terrorlua/obfuscator-samples/tree/main/MoonSec/V2). The current GitHub copy placed here differs from that attachment only by attribution comments and whitespace. Nineteen samples produced nonempty Lua output accepted by the tool's own AST validation; `dd269b07f78bb7f4.lua` failed with `encoded symbol absent from alphabet at byte 70`. The in-project copy was syntax-checked and tested on one representative sample. The V2 folder contains 883 samples; the full set was not downloaded or tested.

The sample embedded in the separately supplied obfuscator archive is not supported by this copy yet. It currently fails while identifying the byte reader (`reader cursor initial value absent`); skipping the first false-positive table in a temporary in-memory test exposed an additional float-reader mismatch (`float scale operation unresolved`). Treat this directory as a starting copy for manual fixes, not as complete MoonSec V2 support.

## Running locally

The original command is `python3 main.py input.lua`. It writes a fixed `output.lua` in the current working directory. The CLI then tries to open the output with `code`, `open`, or `xdg-open` through `subprocess`; do not run this unmodified as a server or bot engine. Any bot integration should call the static parser in an isolated temporary directory, remove the editor-launch step, enforce time and size limits, and never execute the Lua input or reconstructed output.

## Source and licensing

The source was copied from the upstream repository without code changes. GitHub currently reports no recognized license for that repository. The existing `MoonSec/LICENSE` covers the V3 project; do not assume it grants rights to redistribute this separate V2 file. Confirm the upstream permission/license before publishing or pushing this copy.
