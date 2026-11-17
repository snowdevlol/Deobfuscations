# MoonSec V3

The independent MoonSec V3 tool provides a CLI and web service. `dis` produces text disassembly, not Lua source; `dev` produces Lua 5.1 bytecode, which needs a compatible decompiler before it can become source. Support depends on the input variant, and inferred output is not guaranteed equivalent to the original.

## CLI

Requires .NET 9 SDK. From `MoonSec/`:

```sh
dotnet build MoonsecDeobfuscator.csproj -c Release
dotnet run --project MoonsecDeobfuscator.csproj -c Release -- -dis -i input.lua -o output.txt
```

## Web service

From `MoonSec/`, set `MOONSEC_API_KEY` securely in the environment, then run `docker compose up --build`. The service listens on port 10000 by default; `GET /healthz` is public. `POST /api/deobfuscate?mode=dis` or `mode=dev` requires the `X-API-Key` header and a raw input body. Requests are limited to 4 MiB, one at a time, with a 90-second timeout. Do not commit keys; the repository's tracked `.env` must not contain secrets.

The root [`render.yaml`](../render.yaml) deploys this service. Configure its API key as a secret. The separate [V2 README](V2/README.md) describes the Python V2 engine used by `.ms2`.

## Source and license

MoonSec V3 is based on [tupsutumppu/MoonsecDeobfuscator](https://github.com/tupsutumppu/MoonsecDeobfuscator); see [LICENSE](LICENSE) for GPL v3. The V2 copy has separate provenance and licensing conditions.
