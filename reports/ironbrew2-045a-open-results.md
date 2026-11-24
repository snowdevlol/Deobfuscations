# IronBrew2 045a: static capture investigation

The public sample `045a98b481e5b500.lua` (SHA-256 `045a98b481e5b500baea5c2c8e7f5f9b4271e157c7f3d85c31bb392feaa9d88d`) was decoded and inspected **without execution**. It is still rejected by the renderer as `captured_scope`; no equivalent source is claimed.

The original IronBrew 2 generator's `OpCall` open-result handlers pack results and their count into `Stk` and update `Top`. Its `OpClosure` binds an upvalue through a reference to `Stk` and an index; `OpClose` moves those references to a separate closed table. Consequently, a high register may be modified by an open-result call even when its index is absent from the explicit operands, and hoisting one Lua local across a close can incorrectly merge separate cells. The Edited generator has its own handlers and must not be assumed identical.

The first rejection involved register 2 and an open-result call at decoded PC 31. The existing narrow dead-result proof rejected *any* later backedge, even a numeric loop completely after the producer and overwrite. The updated proof permits that case only when no later known backedge targets the producer or earlier, retains the overwrite, entry-edge and observation checks, conservatively includes skipped raw jump/for edges, and rejects later custom operations. The backedge index includes `ForLoop`, `ForPrep`, ordinary jumps and reconstructed branch targets; conditional skip edges are forward. This is a limited structural proof, not general path-sensitive acceptance.

After that change the first remaining rejection is register 136, captured at decoded PCs 3338 and 3352. Many open calls can touch it, starting at PC 31, and `Close` operations at PCs 6080 and 6081 can detach it. A single early overwrite is insufficient to establish safety for all paths and cell lifetimes. More complete reconstruction and validation are needed; bypassing the guard would not establish equivalence.

Regression coverage uses a synthetic legacy instruction chunk and a hand-written VM-style stack reference, checking zero/one/three returned values, nil holes, both branch choices, zero/one/three iterations and consumer calls with zero or one result. Backedges targeting the producer or consumer are rejected. These tests do not execute public samples and cannot prove all programs equivalent.

A separate static run of `00917ac838264567.lua` produced a 120-byte Lua 5.1 syntax candidate; its equivalence remains unverified. `08f8c04554780afc.lua` remains rejected for captured scope. Neither sample nor generated output was executed.
