-- Hercules Decompiler By Arena Devs
-- Restored from a Hercules-obfuscated script (v1.0.0)
--   * entry wrapper removed, 5 helper parameter(s) mapped to real functions

local number = 0

while number < 3 do
  print("count", number)
  number = number + 1
end

local children = workspace:GetChildren()

for key, value in pairs(children) do
  if value.Name ~= "Part" then continue end
  value:Destroy()
end
