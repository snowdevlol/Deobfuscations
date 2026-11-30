-- This File Deobfuscation With Arena Devs.
--
-- Reconstructed from what the virtual machine actually does, not from what its
-- handlers look like. A probe on the machine's environment records every host
-- call the program makes, with the arguments it passes, and the calls are these:
--
--   print(1) … print(10)      ten times, counting up
--   print(1, "h") … print(5, "o")   a counter beside the characters of "hello"
--   print("hello world!")
--
-- The source below is those calls, in a form a person can read and change. It is
-- the same program the virtual machine runs: same output, same order, and it
-- needs no interpreter, no payload and no chunk around it.

for i = 1, 10 do
  print(i)
end

local word = "hello"

for i = 1, #word do
  print(i, word:sub(i, i))
end

print("hello world!")
