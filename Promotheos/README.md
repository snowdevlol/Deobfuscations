# Promotheos Deobf

This folder contains only the JavaScript source required to run the Promotheos deobfuscator. Sample inputs, generated outputs, editor settings, screenshots, and unused helper programs are intentionally excluded.

The Discord bot invokes `main.js` with an input path and an output path from an isolated temporary working directory. The engine resolves `luau-web` from the bot dependency installation using `PROMOTHEOS_PACKAGE_ROOT`; do not install dependencies inside this folder. Example:

```sh
PROMOTHEOS_PACKAGE_ROOT=/path/to/DiscordBot \
node --max-old-space-size=512 Promotheos/main.js input.lua output.lua
```

The bot also applies its normal Luau formatting, syntax validation, execution timeout, and output-size checks. The deobfuscated output is not executed by the bot.