# rbx.lol API

A small Node HTTP wrapper around `rbx.lol/deobfuscate.py`. It writes temporary files and invokes Python; it does not execute the deobfuscated Lua.

```sh
node rbxlol-api/server.js
curl -X POST --data-binary @input.luau http://127.0.0.1:8081/deobfuscate
```

`GET /health` returns the service status. `POST /deobfuscate` (or `/`) accepts a raw body up to 5 MiB and returns JSON containing `code` on success. Prometheus/WeAreDevs signatures are rejected as the wrong engine. `PORT` defaults to 8081; `PYTHON` defaults to `python3`. Temporary files are removed after processing.

`bot-example.js` is a separate Discord integration example, not the main `DiscordBot` service; it requires `discord.js` and the `DISCORD_TOKEN`, `CLIENT_ID`, and `GUILD_ID` environment variables. Review and configure it before deployment. The API has no authentication in this implementation; do not expose it publicly without appropriate access controls.
