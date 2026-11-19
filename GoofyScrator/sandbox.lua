-- Decoder environment. No filesystem, network, package loader, debug or Python.
local E = {}
for _, k in ipairs({"assert", "error", "getmetatable", "ipairs", "next", "pairs",
    "pcall", "rawequal", "rawget", "rawset", "select", "setmetatable", "tonumber",
    "tostring", "type", "xpcall"}) do
    E[k] = _G[k]
end
for _, library in ipairs({"string", "table", "math"}) do
    E[library] = {}
    for k, v in pairs(_G[library]) do E[library][k] = v end
end
E.string.dump = nil
E.unpack = table.unpack
E._G, E._ENV = E, E
E.getfenv = function() return E end
if bit32 then
    E.bit32 = {}
    for k,v in pairs(bit32) do E.bit32[k]=v end
else
E.bit32 = assert(load([[
local function u32(n) return math.floor(n) & 0xffffffff end
return {
    bxor = function(a,b) return (u32(a) ~ u32(b)) & 0xffffffff end,
    band = function(a,b) return (u32(a) & u32(b)) & 0xffffffff end,
    bor = function(a,b) return (u32(a) | u32(b)) & 0xffffffff end,
    bnot = function(a) return (~u32(a)) & 0xffffffff end,
    lshift = function(a,b) if b<0 then return u32(a)>>-b end return (u32(a)<<b)&0xffffffff end,
    rshift = function(a,b) if b<0 then return (u32(a)<<-b)&0xffffffff end return u32(a)>>b end,
}
]]))()
end
return E
