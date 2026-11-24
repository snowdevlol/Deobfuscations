# Edited-version synthetic regressions

These small trusted programs were generated from the adjacent `.lua` sources
using `Edited version` of Obfuscator-Collections/IronBrew2 at commit
`a66f5bd9871f72176426848b4a7c52d6d99918af`, with a temporary .NET 3.1
retargeting and local Lua 5.1 tools. The generator uses randomized handlers,
mutations and superoperators; these fixtures do not establish general support.
The upstream MIT license is retained in `IronBrew2/UPSTREAM-LICENSE.txt`.

The Lua 5.1 behavior test compares each candidate against its generated VM.
All fixtures also match their original source except `nan2`: this generator
changes NaN comparison behavior, so the expected candidate is the VM's behavior,
not that of the original. The `closure` and `vararg` inputs are regression
cases for multi-result call handlers that must be rejected without partial
output until their behavior can be reconstructed safely. Only these trusted
programs may be executed; public or user-submitted inputs and their candidates
are never executed by tests.
