# Arena Deobfuscation Discord bot

The bot routes Lua/Luau files to independent local engines. Submit one `.lua`, `.luau` or `.txt` attachment, a direct HTTPS file URL, or reply to a message containing one. Output is not executed by the bot. A valid syntax check does not prove that reconstructed code preserves the original behavior.

| Command | Purpose |
|---|---|
| `.deobf` | Detect a supported protection and route to its engine |
| `.wrd`, `.lob` | WeAreDevs/Prometheus or LuaObfuscator static deobfuscation |
| `.ms3` / `.msc`, `.ms2` | MoonSec V3 or experimental V2 |
| `.clyd`, `.rbx` | Clyde or rbx.lol static deobfuscation |
| `.dump` | Arena Env partial behavioral trace; executes input in a simulated environment |
| `.rename`, `.format`, `.reconstruct` | Conservative rename, formatting, or experimental Lua 5.1 reconstruction |

Use `.dump --luau` to force the Luau backend or `.dump --legacy` to prevent fallback. Its mocked Roblox environment is not Roblox; see [Env/README.md](../Env/README.md). The Clyde default may reconstruct native operators that differ from VM arithmetic; review warnings. MoonSec V2 and other engines support only some variants. The MoonSec V3 and rbx.lol post-processing paths are local and do not use Gemini or BetterDecompiler.

## Local setup

Node.js 22+, Python 3, Java 17+, and .NET 9 are needed for the complete local toolchain; some engines can run with fewer dependencies. The supplied unluac JAR is used when applicable. jte, darklua and an official Luau compiler can be supplied via `LUA_DECOMPILER_EXECUTABLE`, `DARKLUA_EXECUTABLE`, and `LUAU_COMPILE_EXECUTABLE`. Without the compiler, the bot uses the StyLua parser for syntax validation.

Create a Discord application and bot, enable **Message Content Intent**, and grant channel view, send messages, read history and attach files permissions. Set `DISCORD_TOKEN` as a secret environment variable; **do not commit tokens**. The checked-in `.env` is not a safe place for secrets.

```sh
cd DiscordBot
npm ci
# Set DISCORD_TOKEN securely in your environment before starting.
npm test
npm start
```

`ALLOWED_GUILD_IDS` and `ALLOWED_USER_IDS` optionally restrict access. Other configuration includes `MAX_INPUT_BYTES` (default 4 MiB), `MAX_OUTPUT_BYTES` (8 MiB), `PROCESS_TIMEOUT_MS` (150 seconds), and `USER_COOLDOWN_MS`. Gemini renaming is currently disabled in the bot routing; setting `GEMINI_API_KEY` alone does not enable it. Never send sensitive source to an external service.

## Docker and deployment

Build from the **repository root**, because the image needs the engine directories:

```sh
docker build -f DiscordBot/Dockerfile -t arena-deobfuscation-bot .
# Export DISCORD_TOKEN securely first; Docker reads it from the environment.
docker run --rm -e DISCORD_TOKEN arena-deobfuscation-bot
```

`railway.json` points to this Dockerfile. On Railway use the repository root as the build context, configure the token as a secret, and run one instance. The bot is a worker, not a web server. `DiscordBot/render.yaml` defines a Render background worker; inspect its branch setting and plan before deploying. The root `render.yaml` instead deploys MoonSec's web service.

Tests cover routing, formatting, isolation-related checks and supported engine paths; they do not validate a Discord token or all possible protected inputs. Output limits, timeouts and sandboxing reduce risk but are not a general security guarantee.
