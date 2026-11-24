# Captured-cell branch regressions

These synthetic and trusted sources were built using
Obfuscator-Archives/IronBrew2-DefCon42 commit
`368a36a73285644576e0e4918aa8d5a570190721` (MIT) with a temporary .NET 3.1
retargeting and local Lua 5.1 tools. Before the captured-slot hoist, all six
VM inputs were rejected with captured register crosses reconstructed branch
scope. The branch and stress fixtures check that a captured register mutated
across branches remains shared by multiple closures, and that separate function
invocations have separate cells. The three recursion fixtures check that a
closure can capture its own register, including nested and reassigned functions.
These tests do not establish equivalence for all programs. Only these trusted
fixtures are executed; public/user inputs are never run.
