-- This file was obfuscated by Fulcrum [ https://polsec.net ]
-- Synthetic fixture: the wrapper writes two registers and then asks the host for
-- the body. The image taken at that call is what the wrapper held at that
-- moment, so it must show both registers, not an empty table.
local W = { }
local words = { 0x2468 * 1024 + 7, 0x3000 * 1024 + 3 }
local index = 0
local function m(a, b)
  index = index + 1
  return words[index] or words[#words]
end
local U, g = 1, 2
while true do local J = m(U, g); local x = J // 1024; local h = J % 1024; local s = (x // 4 + 21) % 19;
  if s == 14 then
    if 0x2468 == x then
      if not(h <= 5 or h >= 8) then
        W[7] = 42
        W[9] = string.char(65, 66)
        request({ Url = 'https://example.test/body' })
      end
    end
  elseif s == 15 then
    if 0x3000 == x then
      if not(h <= 2 or h >= 5) then
        return
      end
    end
  end
end
