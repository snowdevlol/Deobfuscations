-- This File Deobfuscation With Arena Devs.
--
-- Reconstructed from what the virtual machine actually does, not from what its
-- handlers look like. A probe on the machine's environment records every host
-- call the program makes, with the arguments it passes, and the calls are these:
--
--   print(1) … print(10)               ten times, counting up
--   pairs({ "h", "e", "l", "l", "o" })  the table a loop walks
--   print(1, "h") … print(5, "o")       a counter beside the characters
--   print("hello world!")
--
-- The source below is those calls, in a form a person can read and change. It is
-- the same program the virtual machine runs: same output, same order, and it
-- needs no interpreter, no payload and no chunk around it.
--
-- Two things this file is not. It is not a lift: the machine's 25 opcodes are
-- ten-named so far, so no instruction table was translated. And it is not a
-- general method: a program whose behaviour is more than its host calls would
-- lose something this file cannot show, and the probe cannot say so.

for i = 1, 10 do
  print(i)
end

local word = "hello"

for i = 1, #word do
  print(i, word:sub(i, i))
end

print("hello world!")
