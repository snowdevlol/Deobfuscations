# Bundled AXOM engine

Source: https://github.com/axom0022/ironbrew2-deobfuscator
Revision: `2a98cbbcda5effacb51aee6df76398a6dbf34666`.
The repository did not contain a license at the time of import. The user
confirmed permission to copy, modify and distribute this source in this project;
this notice does not assert an upstream open-source license.

Imported the CLI, Lua engine, opcode templates and required utilities. Local
changes fix template lookup independent of the working directory, reject
unknown/truncated instruction sequences and unsupported source instructions,
conservatively hoist branch-live registers, refuse some unsafe captured-scope
cases, avoid parameter/capture name collisions, and handle some structured
captured-local closes, loop backedges and tail returns. Legacy relative numeric
loops use strict, consistent variable binding and known VM table identities are
checked when matching instruction templates. The bot calls the engine
through `IronBrew2/bot_adapter.py` and imposes its own process and output limits.
These changes do not prove correctness or safety for arbitrary input.
