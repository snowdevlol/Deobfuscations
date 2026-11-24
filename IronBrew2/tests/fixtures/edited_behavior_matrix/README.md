# Additional trusted Edited behavior matrix

These 12 small, locally authored Lua programs were each obfuscated twice with
randomized handlers by the Edited generator from Obfuscator-Collections/IronBrew2
at commit `a66f5bd9871f72176426848b4a7c52d6d99918af`, retargeted locally to
.NET Core 3.1 and using local Lua 5.1 tooling. The upstream MIT license is in
`IronBrew2/UPSTREAM-LICENSE.txt`. They contain no user or public corpus inputs.

The bot initially accepted 23 of 24 generated VMs; `branch-0` was rejected
with `unresolved jump`. After the unreachable post-return jump repair all 24
were accepted. On trusted Lua 5.1, each candidate matched its VM's exit code,
standard output and standard error, and all VMs also matched their original
programs' outputs. The test executes only these trusted fixtures;
this matrix does not establish general behavioral equivalence or support for
other IronBrew variants.
