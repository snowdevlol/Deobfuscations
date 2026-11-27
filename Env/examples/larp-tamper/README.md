# Tamper sample: conditional static candidate

`input.lua` is the submitted 15,928-byte sample (SHA-256
`814ee06901f98cc14d4944486fdce45426c3eb17a3ff96e79ba367f2b43ab8d5`).
**Do not execute it in a normal Lua/Roblox environment.** Its anti-tamper branch
can loop indefinitely, spam `larp > skid`, call `loadstring`, and attempt to
modify the clipboard or console. It is stored as a test fixture.

The original input timed out after 2.5 seconds in each of the default, legacy,
Luau, and Luau compatibility logger modes. No completed runtime trace was
recovered. The initial check uses a simulated `Part`, compares `Position` with
`CFrame` coordinates, and expects an invalid property access to throw. Other
checks inspect native debug metadata and error lines. We did not bypass them.

The separate static parser in `DiscordBot/src/tamper-vm-candidate.js` matches the
reviewed VM token signature while excluding its two encrypted data strings. It
uses the embedded additive byte decoder and validates the full 49-byte image:
header `[0,0,1,2]`, four instructions `[19,0,0,0]`, `[4,1,0,1]`,
`[24,0,2,1]`, `[32,0,1,0]`, two string constants `print` and `larp`, and
zero child prototypes. From the matched dispatch handlers this is the
conditional candidate in `candidate.lua`. It describes the VM payload only if
execution reaches it with the expected environment; it is not the original
source, an observed print, or proof of tamper bypass or full equivalence.

Discord `.dump` attempts this narrow parser only after a runtime timeout. The
parser runs in a bounded worker, does not execute input, verifies the VM and
instruction structure, and returns nothing for mismatches. The bot labels the
attachment and message as a conditional candidate. `--trace`, `--explore`, and
`.snv` do not substitute this candidate for a runtime trace. Other loaders,
renamed VM templates, instructions, malformed images and unfamiliar variants
remain unsupported. Source comments/traces and simulated state are not restored.
