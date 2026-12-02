-- This file was obfuscated by Fulcrum [ https://polsec.net ]
-- Synthetic fixture: the same dispatch written behind an extra gate, the shape
-- the wrapper uses for its second and third loops.
local W = { }
local function m(a, b)
  return 0x1234 * 256 + 2
end
local U, g = 1, 2
while true do local J = m(U, g); local x = J // 256; local h = J % 256;
  if g then local s = (x // 6 + 416392) % 17;
    if s == 5 then
      if not(0x1234 ~= x) then
        if 2 == h then
          W[42] = getfenv()
          W[7] = ((9 + 26) - 26) * 8
          U, g = g, m(U, 1)
        end
      end
    end
  end
end
