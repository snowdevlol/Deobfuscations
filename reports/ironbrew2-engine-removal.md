# IronBrew2 engine consolidation

> Historical: the user subsequently requested the original package be restored for testing, so `.ib2` now uses that package rather than AXOM. The AXOM changes and tests remain available independently.

The separate memcpython C# engine and its bot, Docker and CI integration have been removed. The `.ib2` route uses AXOM only; it does not use old alternative-worker environment settings. Output remains subject to AXOM's existing conservative guards, syntax/scope validation and watermarking.

The AXOM byte-string decoder handles Lua 5.1 short-string escape sequences, including mixed literal and decimal bytes, and rejects out-of-range and truncated escapes. AXOM now preserves the long/short delimiter distinction and passes the entire short literal to the uncompressed decoder instead of truncating it with a regex. Long-bracket payloads are conservatively rejected in this path. A trusted synthetic Edited fixture with an uncompressed mixed-byte payload matches its source and generated VM under Lua 5.1; this fixture intentionally localizes the generator's global ByteString assignment. The original global assignment can have observable environment effects and is not claimed as supported. This does not establish general support for arbitrary Edited payloads.

Static rechecks of public samples (none executed): `045a98b481e5b500.lua` and `08f8c04554780afc.lua` are rejected for captured scope; `00917ac838264567.lua` produces a candidate whose semantic equivalence is unverified. The requested full Edited/Cleaner support and successful processing of all samples remain open; no safety guard was bypassed.
