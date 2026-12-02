-- This file was obfuscated by Fulcrum [ https://polsec.net ]
-- Synthetic fixture: the selected branch reads the dispatch word itself, and it
-- asks a question about wrapper state the trace does not carry. The lift must
-- restore the word exactly and must not answer the question.
local W = { }
local function m(a, b)
  return 0x1234 * 256 + 2
end
local U, g = 1, 2
local Y, t, k
local cells = { }
cells[3] = { }
cells[3][7] = { }
cells[3][7][1] = W
while true do local J = m(U, g); local x = J // 256; local h = J % 256; local s = (x // 6 + 416392) % 17;
  if s == 5 then
    if 0x1234 == x then
      if not(h <= 1 or h >= 3) then
        Y = { (433667448 - J), (J - 433667252) }
        t = J
        W[9] = { 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24 }
        if W[7] == 3 then
          k = 1
        else
          k = 2
        end
        U, g = g, m(U, 3)
      end
    end
  end
end
