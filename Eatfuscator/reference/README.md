# Upstream source reference: state_machine 0.50.0

`v050_state_machine.reference.lua` is a **published upstream source**, not
output recovered by this deobfuscator. It is copied from
[`Test/cases_state_machine.lua`](https://github.com/tienxida112-blip/Eatfuscator/blob/61beacf29d798bfeb9169a431d7661a1dd3b28f2/Test/cases_state_machine.lua)
at commit `61beacf29d798bfeb9169a431d7661a1dd3b28f2` (tag 0.50.0), with
comments removed by `cleaner.py` and whitespace-only lines trimmed. The original SHA-256 is
`de49c85119f90b046dfdf7427d71122ed53bfc78af22708dfccb29f6e1921efc`;
the cleaned reference SHA-256 is
`d2d4740c387861d6065baf3c87eb508f0267b81d0ff7453fe7bb0328520e2042`.
Upstream is AGPL-3.0; see `../UPSTREAM-LICENSE.txt`.

The upstream [sample manifest](https://github.com/tienxida112-blip/Eatfuscator/blob/61beacf29d798bfeb9169a431d7661a1dd3b28f2/Samples/manifest.json)
links that input to `Samples/sample_state_machine.lua` with seed 764685842.
The official protected artifact's SHA-256 is
`af670906341f3df345339200dd0a71db732ae1df2a398e331a05acd92b088d98`.
The relationship is an upstream claim, not independent proof of runtime
behavior. We do not execute the protected artifact or assert equivalence.

For this **exact artifact hash**, with the published seed and candidate layout,
if the restricted source lifter refuses it, `.eat` can supply this published
reference instead of pseudocode. The bot labels it `reference`, identifies its
origin, and warns it was not deobfuscated. A different hash or conflicting
hints never receive the reference. If the reference is missing or its hash is
wrong, the adapter uses its ordinary unverified pseudocode fallback. This is
not general support for state-machine programs or other protected inputs.
