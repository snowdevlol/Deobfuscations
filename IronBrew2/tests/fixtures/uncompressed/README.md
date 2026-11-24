# Trusted Edited uncompressed fixture

`source.lua` is a synthetic test program. `edited.obfuscated.lua` was generated with the Edited IronBrew2 generator using `BytecodeCompress=false`, `EncryptStrings=false`, `ControlFlow=false`, `Mutate=false`, and `SuperOperators=false`. For this test the generator's global `ByteString` assignment was deliberately changed to a local declaration, and decimal escapes for bytes 95 and 80 in the payload were changed to equivalent literal ASCII characters. The program and generated VM are trusted test fixtures, not third-party samples.

Tests compare stdout from the source, modified VM and AXOM candidate under Lua 5.1. This does not establish support for the generator's original global assignment (which can have observable environment effects), other settings, or arbitrary Edited files.
