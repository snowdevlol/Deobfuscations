# MoonVeil static analysis

Adapted from [luau-vmp-deobf](https://github.com/binxgtl/luau-vmp-deobf), MIT licensed. This copy supports experimental static analysis of selected MoonVeil v1.4.5 wrappers. It does not execute the input.

Run `PYTHONPATH=LuauVMP python3 -m luauvmp deobf input.lua -o result` to write `result.deobf.lua`. Unknown instructions and other unverified reconstruction can make output incomplete or incorrect; do not assume equivalence or execute untrusted output.
