-- Deobfed by jamie's deobfuscator at <<https://github.com/JamiesNolandGiggleShi1er/ClydeDeobfuscator>> also join omniDBF pls <<dsc.gg/odbf>>
local v6, v8
v6 = function(p0, p1, ...)
  local v0, v1, v2
  v0 = {}
  v1 = 1
  v2 = p1
  while v1 <= v2 do
    local v5
    v5 = v1
    table.insert(v0, "Hello, " .. p0 .. " #" .. v5)
    v1 = v1 + 1
  end
  return table.concat(v0, " ")
end
local t7 = {}
t7.vm = "register"
t7.opcodes = 57
t7.beta = true
v8 = t7
print(v6("world", 3))
warn(v8.vm)
return