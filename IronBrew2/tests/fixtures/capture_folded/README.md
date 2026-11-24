# String-fold capture fixtures

`shared.lua` is a trusted synthetic source. `legacy-0.lua` and `legacy-1.lua`
were produced by the Original IronBrew 2 generator based on Trollicus/ironbrew-2
revision `4063f3aa6b24d24c0d3ce44da55dbd9d591c2cfd`; `edited-0.lua` and
`edited-1.lua` use the Edited version in Obfuscator-Collections/IronBrew2 at
`a66f5bd9871f72176426848b4a7c52d6d99918af`. In both generator builds,
`ObfuscationSettings.EncryptStrings` was explicitly enabled; build/runtime
adjustments were made for the local environment. No public input is included.

Tests compare source, generated VM and reconstructed candidate under Lua 5.1
for both branch outcomes and 0, 1, and 3 iterations. Separate static tests
verify that the decoded inner function actually contains instructions skipped
by the renderer's string fold, including numeric-loop and `settop` operations,
and that the diagnostic analyzes the unfolded stream. These cases are finite
regressions, not a semantic proof for arbitrary IronBrew inputs.
