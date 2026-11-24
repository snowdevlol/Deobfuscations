local t={x=7};function t:f(x) return self.x+x end
local function g() return 3 end
print(t:f(g()))
