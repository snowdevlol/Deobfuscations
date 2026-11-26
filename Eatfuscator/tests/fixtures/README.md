# Official 0.50.0 aliasing fixture

`v050_sample_aliasing.lua` is the exact `Samples/sample_aliasing.lua` at the
upstream Eatfuscator 0.50.0 tag (Git blob e5a43e205511c1690400d675e80cab20fb330311,
SHA-256 489fabb4978810407d67da03983692bc3fd393f384f5a24c96f8a14b39e6971b).
The upstream tag's `Samples/manifest.json` records seed 3053701286.

`v050_sample_state_machine.lua` is the exact `Samples/sample_state_machine.lua`
at that tag, Git blob `83b69d4671c3c89703e057aa91e945b377ab3c38`, SHA-256
`af670906341f3df345339200dd0a71db732ae1df2a398e331a05acd92b088d98`;
its published seed is 764685842. Both protected artifacts are untrusted input
and must not be executed. The upstream project is AGPL-3.0; see
`Eatfuscator/UPSTREAM-LICENSE.txt`.

`v029_strings.lua` is `Samples/strings.lua` at upstream tag 0.29.0,
Git blob `523ef916e16734d6853d97769937d1e6dbecd81b`, SHA-256
`6b5025e0c6fe7a50a39344a352d8ed4a1b8bd01e7e94fb30760a5f0dc3880768`.
Static image and constant inspection succeeded on this single fixture; source
recovery and general 0.29.0 support are not established. Do not execute it.
