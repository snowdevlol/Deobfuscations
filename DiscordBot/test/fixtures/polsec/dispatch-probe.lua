-- This file was obfuscated by Fulcrum [ https://polsec.net ]
-- Synthetic fixture: the selected branch asks two questions the step's numbers
-- do not answer — is this memo flag still nil, and what does this register hold —
-- and it writes that register itself before reading it.
local W = { }
local fl
local function m(a, b)
  return 0x1234 * 256 + 2
end
local U, g = 1, 2
local cells = { }
cells[3] = { }
cells[3][7] = { }
cells[3][7][1] = W
while true do local J = m(U, g); local x = J // 256; local h = J % 256; local s = (x // 6 + 416392) % 17;
  if s == 5 then
    if 0x1234 == x then
      if not(h <= 1 or h >= 3) then
        if fl == nil then
          fl = 'set'
          W[9] = 'first'
        end
        if W[7] == 3 then
          W[10] = 'three'
        else
          W[10] = 'other'
        end
        W[7] = 3
        U, g = g, m(U, 3)
      end
    end
  end
end
