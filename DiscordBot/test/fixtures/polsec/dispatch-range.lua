-- This file was obfuscated by Fulcrum [ https://polsec.net ]
-- Synthetic fixture: a dispatch loop with no state at all. The branch is chosen
-- by where the low half falls, and the high half has to agree, so the leaf is a
-- range of two numbers rather than one number the wrapper computed.
local W = { }
local gen = function(a, b)
  return 4660 + 3 * 8192
end
local U, g = 1, 2
local t
while true do local word = gen(U, g); local low = word % 8192; local high = word // 8192;
  if low < 5000 then
    if low < 4700 then
      if high == 3 then
        t = word
        W[7] = 'small'
        U, g = g, gen(U, 3)
      end
    end
  end
end
