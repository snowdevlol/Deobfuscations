-- This file was obfuscated by Fulcrum [ https://polsec.net ]
-- Synthetic fixture: a Fulcrum-shaped dispatch loop small enough to read. The
-- fetch is real (s/x/h out of one word), the branch it selects decodes the
-- vendor notice and then holds its caller, like the wrapper it imitates.
local W = { }
local function m(a, b)
  return 0x1234 * 256 + 2
end
local U, g = 1, 2
local notice = ''
local cells = { }
cells[3] = { }
cells[3][7] = { }
cells[3][7][1] = W
while true do local J = m(U, g); local x = J // 256; local h = J % 256; local s = (x // 6 + 416392) % 17;
  if s == 5 then
    if 0x1234 == x then
      if not(h <= 1 or h >= 3) then
        W[107] = getfenv()
        W[89] = string.char
        notice = table.concat({ 'Polsec is a Lua whitelisting service, ', 'and attempting to deobfuscate is against its Terms of Service.' }, '')
        W[1] = ((125 + 256 - 23) - (((125 + 256 - 23)) // 256) * 256)
        U, g = g, m(U, 3)
      end
    end
  end
end
