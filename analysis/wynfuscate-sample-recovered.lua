-- wYnFuscate v4 recovered data. Static analysis only: the input was never executed.
-- This file holds what was recovered, as data. It is not the protected source,
-- and it does not contain the encrypted body.

local recovered = {}

recovered.variant = "closure-vm"
recovered.guardOnly = false
recovered.inputBytes = 316089
recovered.inputLines = 3
recovered.parsedAs = "Lua 5.1"

recovered.strings = { -- 49 readable strings
  "Folder",
  "Players",
  "^__no_match__$",
  "^[^:]+:(%d+):",
  "byte",
  "_G",
  "table",
  "func",
  "\"\\109\\97\\116\\99\\104\"",
  "\"\\102\\111\\114\\109\\97\\116\"",
  "pow",
  "__index",
  "__newindex",
  "w2}qca4QuGh=0JimWUy!zfkVt&oD59sL6>pKgIe%H1SYP<R]:nA7Ovx[F$C(.#@/)NBrE3*{ldb-X?Mj8+^TZ",
  "floor",
  "game",
  "Instance",
  "workspace",
  "Vector3int16",
  "Vector3",
  "CFrame",
  "Enum",
  "RaycastParams",
  "math",
  "string",
  "type",
  "pcall",
  "Part",
  "sub",
  "debug",
  "getfenv",
  "nan",
  "inf",
  "-inf",
  "b2eg3:808:2gesrd",
  "808",
  "m4gau:-25:2gesrd",
  "-25",
  "j17yr:2gesrd",
  "2gesrd",
  "__mode",
  "0om&8ZSeK:=G]|>d5ip*QzWr6n{I;7%OsyB1?}4Lqfg$#@H/<U)RE92J.XcxC3-tMTahbN^lj(!,DvY_`PA~w+u[kVF",
  "Q6",
  "function",
  "\"Q6\"",
  "[^.]+",
  "uN",
  "pU5@5osKyF5oE=}i",
  "return ",
}

recovered.numericTables = { -- shape only; roles are not claimed
  { kind = "byte-to-index", entries = 91, minKey = 33, maxKey = 126, asciiKeys = 91, valueRange = "0..90" },
  { kind = "mostly-uniform", entries = 104, minKey = 4, maxKey = 250, dominantValue = 8, dominantCount = 101, exceptions = { 96, 95, 94 } },
}

recovered.environment = {
  builtins = {
    { name = "getfenv (as string.char)", calls = 3 },
    { name = "setmetatable (as string.char)", calls = 3 },
    { name = "rawget (as string.char)", calls = 3 },
    { name = "type", calls = 168 },
    { name = "rawget", calls = 24 },
    { name = "pcall", calls = 4 },
    { name = "getfenv", calls = 3 },
    { name = "newproxy", calls = 1 },
    { name = "load (as string.char)", calls = 3 },
  },
  services = { "Players" },
  classes = { "Folder", "Part" },
  globals = { "table", "game", "Instance", "workspace", "Vector3", "CFrame", "Enum", "math", "string", "debug" },
}

recovered.traceStop = {
  "The wrapper hands its state through a closure, not through named locals.",
  "Its dispatch table is built from values produced by the previous opcode, so the",
  "next instruction cannot be known without executing the one before it.",
  "Dialect note: this file targets Lua 5.1. Arena Env runs Lua 5.4 (wasmoon).",
  "Lua 5.4 rejects string.char bytes above 255, where 5.1 wraps them. If the",
  "byte naming a builtin wraps, the rebuilt function is nil and the next",
  "arithmetic on it reports \"attempt to perform arithmetic on a nil value\".",
  "This file has no literal out-of-range byte, so the abort comes from a value",
  "computed at run time rather than from a constant.",
}

recovered.destructiveRenames = 5

return recovered
