local seed = "hello v6"
local log = {}
local stats = { hits = 0, misses = 0 }

local function join(...)
    local out = ""
    for i = 1, select("#", ...) do
        out = out .. tostring(select(i, ...))
    end
    return out
end

local function fmt(a, n)
    local s = string.format("%s-%s", a, string.rep("*", n))
    table.insert(log, #s)
    return s
end

local function dedupe(list)
    local seen, out = {}, {}
    for _, v in ipairs(list) do
        if not seen[v] then
            seen[v] = true
            out[#out + 1] = v
        end
    end
    return out
end

local function makeCounter(start)
    local total = start
    return function(n)
        total = total + n
        if total % 2 == 0 then
            stats.hits = stats.hits + 1
        else
            stats.misses = stats.misses + 1
        end
        return total
    end
end

local function matmul(A, B)
    local n, m, p = #A, #B, #B[1]
    local C = {}
    for i = 1, n do
        C[i] = {}
        for j = 1, p do
            local sum = 0
            for k = 1, m do
                sum = sum + A[i][k] * B[k][j]
            end
            C[i][j] = sum
        end
    end
    return C
end

local function matToString(m)
    local s = ""
    for i = 1, #m do
        if i > 1 then s = s .. " " end
        s = s .. table.concat(m[i], ",")
    end
    return s
end

local function key(x)
    return (x.w * 31 + x.id) % 100
end

local function rank(items)
    local copy = {}
    for i, v in ipairs(items) do
        copy[i] = v
    end
    table.sort(copy, function(a, b)
        local ka, kb = key(a), key(b)
        if ka ~= kb then
            return ka < kb
        end
        return a.id < b.id
    end)
    local ranks = {}
    for i, v in ipairs(copy) do
        ranks[i] = key(v)
    end
    return ranks
end

local function scrub(s)
    local t = s:gsub("[%c%s]+", "_")
    local digits = 0
    for _ in s:gmatch("%d") do
        digits = digits + 1
    end
    return t, digits
end

for run = 1, 4 do
    if fmt(seed, run) == "h" then
        print("branch found?? no way")
    elseif join("a", "b", #log) == "ab0" then
        print("still no branch for u :)")
    else
        print(string.format("did u got the branchs while deobfuscating ? (v6) run=%d", run))
    end
end

local counter = makeCounter(40)
local a = counter(2)
local b = counter(9)
print("acc=" .. a .. "," .. b .. " hits=" .. stats.hits .. " misses=" .. stats.misses)

local A = { { 1, 2, 3 }, { 4, 5, 6 } }
local B = { { 7, 8 }, { 9, 10 }, { 11, 12 } }
print("mat=" .. matToString(matmul(A, B)))

local ranked = rank({
    { id = 3, w = 2 },
    { id = 1, w = 2 },
    { id = 7, w = 1 },
    { id = 5, w = 2 },
})
print("rank=" .. table.concat(ranked, ","))

local cleaned, digits = scrub("  ab\t12cd  34ef ")
print("scrub=" .. cleaned .. " digits=" .. digits)

local uniq = dedupe({ "x", "y", "x", "z", "y", "w" })
table.sort(log)
print("log=" .. table.concat(log, ",")
    .. " uniq=" .. table.concat(uniq, "")
    .. " join=" .. join(1, 2, 3)
    .. " mask=" .. math.floor(8388608 % 1000))