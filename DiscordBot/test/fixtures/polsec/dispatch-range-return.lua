-- This file was obfuscated by Fulcrum [ https://polsec.net ]
-- Synthetic fixture: one range leaf ends in `return` and the next leaf follows it
-- in the rendered table. Lua allows `return` only as the last statement of a
-- block, so the table is not valid Lua unless each leaf gets a block of its own.
local W = { }
local gen = function(a, b)
  return 4660 + 3 * 8192
end
local U, g = 1, 2
while true do local word = gen(U, g); local low = word % 8192; local high = word // 8192;
  if low < 4700 then
    W[7] = 'small'
    return W
  else
    W[8] = 'other'
  end
end
