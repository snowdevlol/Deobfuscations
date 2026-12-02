-- This file was obfuscated by Fulcrum [ https://polsec.net ]
-- Synthetic fixture: the same shape as a Polsec licence gate, small enough to
-- read. It builds its notice at run time, publishes its identifiers, then holds
-- the caller in a loop that never yields.
local W = {}
for aD = 872, 812, -3 do
  if aD > 851 then
    W[1] = aD + 1
  end
end
local cells = { }
cells[4] = { }
cells[4][7] = { }
cells[4][7][1] = W[1]
local notice = table.concat({
  'Polsec is a Lua whitelisting service, and attempting to deobfuscate or ',
  'bypass its protections is against the service Terms of Service.',
}, '')
local subscription = table.concat({ '1877729079e77f27', ':', 'dced58f1da1e6b93' }, '')
local digest = table.concat({ '1cda2d6ede765025', 'ace6c34802500902', 'b97f4e9c650ad35e', 'd74bd78a178cc25e' }, '')
local env = getfenv()
env.print(notice)
env.print(subscription, digest)
local guard = 0
for step = 1, 100000000 do
  guard = guard + (step % 7)
end
return guard
