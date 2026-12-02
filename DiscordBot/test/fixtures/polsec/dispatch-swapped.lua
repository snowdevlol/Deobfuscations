-- This file was obfuscated by Fulcrum [ https://polsec.net ]
-- Synthetic fixture: the same dispatch written the other way round. The split is
-- `low = word % D; high = word // D`, so the word is `high * D + low`, and the
-- state is `(low + A) % M` with no division in it.
local W = { }
local gen = function(a, b)
  return 4660 + 7 * 8192
end
local U, g = 1, 2
local t
while true do local word = gen(U, g); local low = word % 8192; local high = word // 8192; local state = (low + 628312) % 13;
  if state == 2 then
    if 4660 == low then
      if not(high ~= 7) then
        t = word
        W[5] = 'swapped'
        U, g = g, gen(U, 3)
      end
    end
  end
end
