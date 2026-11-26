# Newly generated Eatfuscator 0.50.0 examples

Three synthetic examples generated with pinned upstream 0.50.0 commit
`61beacf29d798bfeb9169a431d7661a1dd3b28f2` and randomly selected seeds.
Files `*.original.lua` are our test inputs, `*.encrypted.lua` are protected
artifacts, and `*.candidate.lua` are the tool's comment-free output.

The seed was known because we generated each example. The tool inferred the
layout heuristically; neither the layout nor candidate semantics are proven.
All three candidates passed a Lua 5.1 syntax check and a restricted AST output
comparison against the original source. These limited checks do not establish
general behavioral equivalence or recovery without a seed. Do not execute the
protected artifacts.

| Example | Seed | Generator layout | Encrypted SHA-256 | Candidate SHA-256 |
|---|---:|---|---|---|
| nested_cells | 1065095540 | 1,2,3,0 | `824c46b9e59ccd184ffedf3c23a2f10482488f0530c5ffa475a03e4bf2b2eece` | `31dad1e0fcd3651159db76bc7a4c4ae2b03e9a36499d8bdf4d33d31f526b5a78` |
| constant_branch | 4054122462 | 1,2,3,0 | `17bf5ae631fec7760b92bcf3d1d976972507c17391232137178621a25a0fe9d7` | `59acd3303ea9dce602027b36f2fcd91a5a5f48b8c8d59c372b47f0cd2c6028d6` |
| nested_capture | 31240472 | 1,2,3,0 | `78bd8abfe2f2160eabdd080d9421eb4dacaf4756f5e91bf79fc839aa45f1a298` | `b59c84a6e1544d3df6c706d9a9290ec72d86ca20545e229c01db82b68bf45633` |
