# Synthetic XHider VM test cases

These are **not produced by the official XHider obfuscator**. Our test generator
hand-encodes tiny programs into an observed direct-image VM format, then inserts
the encoded image into the public `direct_basic_b1.lua` wrapper. ASCII85 is an
encoding, not encryption. The surrounding wrapper is not a freshly generated
obfuscator output, and its original source and full behavior are not known.
These fixtures only test a small set of VM instructions; they do not establish
compatibility with all XHider programs or modes.

Each case has three files:

- `.expected.lua`: the intended statements for the synthetic VM payload.
- `.synthetic.lua`: the public wrapper with our generated VM payload inserted.
- `.candidate.lua`: static output from this project's experimental engine.

| Case | Intended statements | Generated input | Recovered candidate |
| --- | --- | --- | --- |
| Greeting | [expected](greeting.expected.lua) | [input](greeting.synthetic.lua) | [candidate](greeting.candidate.lua) |
| Arithmetic | [expected](arithmetic.expected.lua) | [input](arithmetic.synthetic.lua) | [candidate](arithmetic.candidate.lua) |
| Escaped strings | [expected](strings.expected.lua) | [input](strings.synthetic.lua) | [candidate](strings.candidate.lua) |
| URL as data | [expected](link.expected.lua) | [input](link.synthetic.lua) | [candidate](link.candidate.lua) |

The link case prints a reserved `example.invalid` URL; it does not fetch it.
Arithmetic is folded in the candidates. Zero unknown opcodes and matching
expected output are not proof of equivalence: the wrapper and emitter remain
experimental. The protected wrappers and candidate programs were **not run**;
the expected and candidate files passed Lua 5.1 syntax parsing only.

Regenerate inputs and expected files with:

```sh
python3 XHider/tests/synthetic_programs.py XHider/Samples/synthetic
```

The candidate files are produced by the XHider worker. Tests also generate
additional deterministic payloads, interpret only the small test instruction
subset in a Python model, and compare the decompiled statements against an
independent expected result. This model is limited to the handcrafted programs;
it does not run the Lua wrapper or model the full VM. The fixture wrapper comes from
[BlackCatOfficialytb/xhider-deobfuscator](https://github.com/BlackCatOfficialytb/xhider-deobfuscator/tree/c814dbe0de976d236e553f73157d932e4eff4047)
`basic_b1_mode/fibo.lua`, licensed under [AGPL-3.0](../../UPSTREAM-SAMPLE-LICENSE.txt).
