-- This file was obfuscated by Fulcrum [ https://polsec.net ]
-- Synthetic fixture: two dispatch steps. The first asks the host for the body and
-- refuses to go on when the answer is empty, exactly as a real gate stops; the
-- second is the body it would reach. A run with a recorded answer reaches `W[1]`;
-- a run without one ends at the refusal.
local W = { }
local words = { 0x2468 * 1024 + 7, 0x3000 * 1024 + 3 }
local index = 0
local function m(a, b)
  index = index + 1
  return words[index] or words[#words]
end
local U, g = 1, 2
local answer = nil
while true do local J = m(U, g); local x = J // 1024; local h = J % 1024; local s = (x // 4 + 21) % 19;
  if s == 14 then
    if 0x2468 == x then
      if not(h <= 5 or h >= 8) then
        answer = request({ Url = 'https://example.test/body' })
        if type(answer) ~= 'string' or #answer == 0 then return end
      end
    end
  elseif s == 15 then
    if 0x3000 == x then
      if not(h <= 2 or h >= 5) then
        W[1] = string.char(66, 79, 68, 89)
      end
    end
  end
end
