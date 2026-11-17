# Arena Deobfuscations — Hercules

**Copyright © 2026 Arena Deobfuscations** for the bot integration, adapter, branding, tests, and documentation in this repository.

Hercules is processed with a static Python deobfuscator. The bot never executes the submitted Lua or the recovered output.

## Bot commands

- `.hec` — run the Hercules deobfuscator directly.
- `.deobf` — detect supported Hercules payloads automatically.

## Supported formats

The bundled decoder handles Hercules versions **1.6.x, 2.0.0, and 2.0.1** when they contain the supported VirtualMachine payload or Lua 5.4 BytecodeEncoder payload. Recovered source is accepted only after syntax validation as Lua 5.1, 5.3, or 5.4; invalid or disassembly-only results are rejected rather than attached as `.lua`. Some complex VM/BEVM programs may still expose limitations in the upstream decompiler; those outputs are rejected until they pass the syntax gate, rather than being sent as broken Lua.

**Known limitation:** source-only presets such as `--light` and `-vr -se -cf` do not contain a VM/BytecodeEncoder payload and are not decoded by this engine. Hercules versions or payload formats outside the listed variants may also be unsupported.

## Runtime

Python 3.10+ with no third-party Python dependencies. The Docker image bundles the Python adapter and the Lua 5.4 syntax checker.

## License

The included Hercules deobfuscator distribution is provided with its Apache License 2.0 text in [LICENSE](LICENSE), which is retained. Arena-specific bot integration and other additions are identified above.
