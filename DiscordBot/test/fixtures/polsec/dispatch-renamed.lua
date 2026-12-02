-- This file was obfuscated by Fulcrum [ https://polsec.net ]
-- Synthetic fixture: the same dispatch, with the wrapper's own choice of names.
-- Nothing here is called `J`, `x`, `h` or `s`; the lift has to read the names out
-- of the fetch instead of assuming them.
local W = { }
local gen = function(a, b)
  return 0x1234 * 256 + 2
end
local U, g = 1, 2
local t, Y
local cells = { }
cells[3] = { }
cells[3][7] = { }
cells[3][7][1] = W
while true do local word = gen(U, g); local low = word // 256; local high = word % 256; local state = (low // 6 + 416392) % 17;
  if state == 5 then
    if 0x1234 == low then
      if not(high <= 1 or high >= 3) then
        Y = { (433667448 - word), (word - 433667252) }
        t = word
        U, g = g, gen(U, 3)
      end
    end
  end
end
