# Additional trusted legacy behavior matrix

The programs in `../edited_behavior_matrix/` were each obfuscated twice with
the Original version generator from Obfuscator-Collections/IronBrew2 at
commit `a66f5bd9871f72176426848b4a7c52d6d99918af`, locally retargeted to
.NET Core 3.1 with Lua 5.1 tools. The upstream MIT license is retained in
`IronBrew2/UPSTREAM-LICENSE.txt`. These inputs are locally authored, not
public or user-submitted programs.

All 24 randomly generated VMs passed the bot's static checks and matched both
their original program and recovered candidate on Lua 5.1 stdout, stderr and
exit status. This is a finite regression matrix, not proof of universal support.
