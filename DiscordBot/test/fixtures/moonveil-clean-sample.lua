-- A MoonVeil 2.x chunk in miniature: the library hop through getfenv, a boxed
-- value, a ring handed over through `:q`, and a dispatch written as intervals.
local machine = {q = function(self, ring) return ring end}
_ = getfenv()
local e, f, p, d, b

e = _["bit32"]["bxor"]
f = _["string"]["len"]
e = {[3] = e}
f = {[1] = 3, [3] = f}
f[2] = f
p = machine:q({e, f})

b = 1
repeat
  if b < 2 then
    d = p[1][3](7, 3)
    b = 5
  elseif b < 9 then
    print(d, p[2][3]("abc"))
    b = 9
  else
    return
  end
until false
