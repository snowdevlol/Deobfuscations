-- wYnFuscate v4 recovered data. Static analysis only: the input was never executed.
-- This file holds what was recovered, as data. It is not the protected source,
-- and it does not contain the encrypted body.

local recovered = {}

recovered.variant = "string-blob-vm"
recovered.guardOnly = false
recovered.inputBytes = 245649
recovered.inputLines = 2
recovered.parsedAs = "Lua 5.1"

recovered.strings = { -- 33 readable strings
  "byte",
  "function",
  "func",
  "load",
  "loadstring",
  "setfenv",
  "pcall",
  "\"\\109\\97\\116\\99\\104\"",
  "y!nd&Mc>m]uSQsGErXf.5b)z832vlt4DkPaH#$w1U=VO%/0h:L@TK(I-gpJYF<C{WB^*A7}[6Zi9o+ex?RjNq",
  "__index",
  "__newindex",
  "floor",
  "sub",
  "nan",
  "inf",
  "-inf",
  "__mode",
  "026qkG8w1<5.VJisoy*l4]=Cz#a);D%Et[RKUMpbF}cS|&N{9f`(ehn/!WZHx_A?:$u7g>I@Bd3LYvTj-POX,rm^Q~+",
  "WPT7: bad group id",
  "WPT7: duplicate group id",
  "WPT7: incomplete groups",
  "sc",
  "table",
  "[^.]+",
  "__namecall",
  "string",
  "^%[string%s+\"(.*)\"%]$",
  "^%[string%s+'(.*)'%]$",
  "=[C]",
  "__iter",
  "Wt",
  "\"oN\"",
  "rk_f[2v<D<76PWe0",
}

recovered.numericTables = { -- shape only; roles are not claimed
  { kind = "byte-to-index", entries = 91, minKey = 33, maxKey = 126, asciiKeys = 91, valueRange = "0..90" },
  { kind = "mostly-uniform", entries = 101, minKey = 0, maxKey = 255, dominantValue = 8, dominantCount = 98, exceptions = { 164, 163, 162 } },
}

recovered.payload = { -- the text layer is inverted; the bytes inside it are still compressed
  encodedChars = 33724,
  alphabetSize = 91,
  decodedBytes = 54802,
  entropy = 5.84,
  declaredSize = 966787136,
  declaredIsSentinel = false,
  head = "39 a0 00 40 00 00 20 00 b4 80 00 00",
}

recovered.environment = {
  builtins = {
    { name = "pcall", calls = 3 },
    { name = "getfenv", calls = 5 },
    { name = "setmetatable", calls = 1 },
    { name = "rawget", calls = 24 },
    { name = "load", calls = 1 },
    { name = "loadstring", calls = 1 },
    { name = "setfenv", calls = 1 },
    { name = "type", calls = 22 },
  },
  globals = { "table", "string" },
}

recovered.traceStop = {
  "A range-coded stream gates the payload; decoding it requires the wrapper's own",
  "arithmetic, which this project does not emulate for untrusted input.",
  "Dialect note: this file targets Lua 5.1. Arena Env runs Lua 5.4 (wasmoon).",
  "Lua 5.4 rejects string.char bytes above 255, where 5.1 wraps them. If the",
  "byte naming a builtin wraps, the rebuilt function is nil and the next",
  "arithmetic on it reports \"attempt to perform arithmetic on a nil value\".",
  "This file has no literal out-of-range byte, so the abort comes from a value",
  "computed at run time rather than from a constant.",
}

recovered.destructiveRenames = 3

return recovered
