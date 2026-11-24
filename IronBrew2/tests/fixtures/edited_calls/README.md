# Edited-version call and vararg regressions

The 14 adjacent synthetic source programs are trusted. Three randomly generated
VM variants of each were produced using `Edited version` of
Obfuscator-Collections/IronBrew2 at commit
`a66f5bd9871f72176426848b4a7c52d6d99918af`, with a temporary .NET 3.1
retargeting and local Lua 5.1 tools. The generator's MIT license is retained in
`IronBrew2/UPSTREAM-LICENSE.txt`.

They exercise fixed and open results, nested calls, tail calls, zero values,
`nil` holes, side effects, captured closures, methods and varargs. Four `extra`
cases exercise fixed returns, method calls, mutation and callable tables. The
`extra05`, `extra13`, and `extra16` cases are deliberately rejected regressions
for still-unsupported tail-call, set-list, and no-argument handlers. Tests
compare supported source, VM and candidate with stock Lua 5.1; they do not
execute public or user-submitted programs. This limited corpus is not proof of
full support.
