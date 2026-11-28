"""Calculate the captured Obscura build's environment seed using probe defaults."""

import argparse
from pathlib import Path

from lupa.lua54 import LuaRuntime


def derive_seed(source: str) -> int:
    import re

    main = source.index("local function la(lar")
    start = source.index("do local _ap=ll[", main)
    finish = source.rindex("return la(lac,{},...)")
    initial = re.search(r"local li=(-?\d+)\s+lh=", source)
    if initial is None:
        raise ValueError("Unsupported environment seed initializer")
    body = source[start:finish]
    if body.count("local lbu=lbq(lac,0)") != 1:
        raise ValueError("Unsupported prototype integrity check")

    body = body.replace("local lbu=lbq(lac,0)", "local lbu=0 ")
    check = "li=li+(lbu-lbx)if lbu~=lbx then"
    if body.count(check) != 1:
        raise ValueError("Unsupported integrity contribution")
    body = body.replace(check, "li=li+0 if false then")
    header = f"""
local li={initial[1]}.0
local function ignored(...) return false,nil end
local ll=setmetatable({{}}, {{__index=function() return ignored end}})
local lm={{}}
local function lcb(s) return s end
local lcw,lcx,ldm,ldg
"""
    runtime = LuaRuntime(
        encoding=None,
        register_eval=False,
        register_builtins=False,
        max_memory=64 * 1024 * 1024,
    )
    evaluate = runtime.eval(b"""function(source)
        local environment = {
            math=math, string=string, table=table, pcall=pcall, error=error,
            type=type, tonumber=tonumber, tostring=tostring, pairs=pairs,
            ipairs=ipairs, next=next, select=select, setmetatable=setmetatable
        }
        local chunk, message = load(source, "environment_seed", "t", environment)
        if not chunk then error(message) end
        local ticks = 0
        debug.sethook(function()
            ticks = ticks + 1
            if ticks > 2000 then error("Environment seed instruction limit") end
        end, "", 1000)
        local ok, result = pcall(chunk)
        debug.sethook()
        if not ok then error(result) end
        return result
    end""")
    result = evaluate((header + body + "\nreturn li").encode("utf-8"))
    if not isinstance(result, (int, float)) or int(result) != result:
        raise ValueError("Invalid environment seed result")
    return int(result)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    args = parser.parse_args()
    print(derive_seed(args.input.read_text(encoding="utf-8-sig")))


if __name__ == "__main__":
    main()
