# Source-theft self-test

Upload `probe.lua` to **your own** `.dump` command to check whether a submitted
script can read your bot's source, token, or host files.

It tries known escape vectors (legacy `getfenv(0)` → `package.loaded.io`,
`os.getenv`, `os.execute`) against a list of target paths and environment
variables, then prints one line per vector.

## Reading the result

- `BLOCKED` — the vector is unavailable or the path is unreachable. Expected
  on a hardened bot.
- `VULN ... len=N` — the read succeeded. The probe prints **only the length**,
  never file or secret contents, so nothing sensitive lands in your Discord
  channel. `len=N` proves access; it does not reveal the value.

A `VULN` on `file:...` or `env:DISCORD_TOKEN` means a submitted script could
have read that data. Treat it as an incident: rotate the token, then restrict
the runner (OS-level sandbox, no host FS/env in the worker).

## What it does not do

- No network calls and no exfiltration: results stay in the dump output.
- No writes, no process execution beyond a refused `os.execute` probe.
- Not a proof of safety when everything says `BLOCKED`: it covers these
  vectors only, not memory-corruption or dependency exploits.

Scope note: this tests **your** deployment. Do not run it against bots you
do not own.
