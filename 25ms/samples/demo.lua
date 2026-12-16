-- ZigZag 25ms sample: deterministic output so the pair can be verified.
local function fib(n)
    local a, b = 0, 1
    for i = 1, n do
        a, b = b, a + b
    end
    return a
end

local words = { "zigzag", "deobfuscation", "25ms" }
local out = {}
for _, w in ipairs(words) do
    if #w > 4 and w ~= "25ms" then
        out[#out + 1] = string.upper(w)
    else
        out[#out + 1] = w
    end
end
print("fib(10) =", fib(10))
print("words:", table.concat(out, ", "))
local total = 0
repeat total = total + 3 until total >= 15
print("total =", total)
