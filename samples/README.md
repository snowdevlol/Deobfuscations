# Test samples

The links below were given as a sample set. What each one turned out to be, what
could be read from it here, and what still needs a file attached rather than a URL.

| link | what it is | read here |
|---|---|---|
| `raw.githubusercontent.com/teddyhubdev/diepvy/…/BloxFruits.lua` | 2,158,109 bytes, sha256 `fd050fb47398f880…` | fetched through `api.github.com` (the raw host is not reachable from this sandbox) — `diepvy/BloxFruits-a0697cad.lua` |
| the same file's own `loadstring(...HttpGet(…/main/cantrom))` | 264,291 bytes, sha256 `d8e73045c7a31149…` | fetched — `diepvy/cantrom-aa47fa22.lua`; **Luraph v15.0**, anatomy in `diepvy/cantrom-static.txt` |
| `api.polsec.net/loader/1877729079e77f27/2110b36bd2979af9` | loader build | already read in full: `Polsec/samples/polsec-loader-2110b36bd2979af9.*` |
| `api.polsec.net/loader/1877729079e77f27/dced58f1da1e6b93` | loader build | **already in the repo as a file**: it is the build the first sample decodes, `Polsec/samples/polsec-gate-cb77e75b9ed3962e.lua` |
| `api.polsec.net/loader/1877729079e77f27/c60303f37e1324a8` (listed twice) | loader build | not readable from here — see below |
| `api.polsec.net/loader/1877729079e77f27/dced58f1da1e6b` (14 hex, truncated) | a prefix of `dced58f1da1e6b93` | same as that entry |
| `api.polsec.net/loader/e775a66b9eaa39f8/0cf102764bda667d` | another licence's loader build | not readable from here — see below |

## Why the `api.polsec.net` links cannot be read from this sandbox

The host is not reachable from here at all (`curl` fails at the TLS handshake), and
the one path that does work — fetching the URL as a page — answers with an HTML
document titled *PolSec* whose body is a copy-paste snippet:

```
loadstring(game:HttpGet("https://api.polsec.net/loader/1877729079e77f27/c60303f37e1324a8", true))()
```

That is the service telling a browser how to load the file **inside a game**. The
Lua itself is served to a game client, which is why the earlier payloads had to
arrive as attachments (`response (19).txt`, `response (21).txt`) rather than as
links. Any of the six can be read exactly the same way — attach the file the
client receives, and it goes through the same pipeline:

```bash
node DiscordBot/scripts/polsec-intake.js payload.lua --coverage
node DiscordBot/scripts/polsec-full.js payload.lua --out out/
```

## What was read from the two files that could be fetched

`diepvy/BloxFruits-a0697cad.lua` is two things in one file: a bootstrap that loads
`…/main/cantrom` and a 2.1 MB packed body (`return setmetatable({[96]=…, MZ=function…})`).
`cantrom` is not Fulcrum, so the `.flc` pipeline does not apply to it; it is a
Luraph v15.0 wrapper, and the static anatomy of it is in `diepvy/cantrom-static.txt`:

```
version    : 15.0
supported  : no — this pass reads 14.3 and 14.7; the anatomy below is still the file itself
payloads   : 1 LPH block(s), 119,865 bytes over 1 line, alphabet of 94 characters
wrapper    : parsed as Luau — 198 functions, 17 loops, 28 string literals
dispatcher : not located (ambiguous or unsupported dispatcher)
```

Reading a v15 wrapper as "unrecognised banner" was wrong — the banner is recognised
and the version is stated; whether this pass reads that version is now its own line.

No source is produced for either file, and the anatomy report says so in its own
last lines. What would move them forward: Cantrom is a Luraph wrapper, so the road
is a v15 dispatcher pass (opcode table + prototype layout), not the Fulcrum one.

## Taking the comments out of any file

`samples/diepvy/` is a good place to try the comment cleaner, because one of the
two files is a banner and nothing else while the other is 2.1 MB of packed code:

```bash
node DiscordBot/scripts/lua-comments.js samples/diepvy/cantrom-aa47fa22.lua --keep-banner
node DiscordBot/scripts/lua-comments.js samples/diepvy/BloxFruits-a0697cad.lua --keep-banner --check
```

A `--` is only a comment when it is not inside a string, and Lua has four places
one can hide: `"…"`, `'…'`, `[[…]]` and the levelled `[==[…]==]`. The cleaner walks
the file once instead of applying a regular expression, so a `--` inside any of
those survives, and a `--[[ … ]]` goes whole — newlines included, so a block
comment does not leave a file full of blank lines. `--keep-banner` keeps the
leading comment block, which is what names the tool a file came from; without it
the file is only code (and the Luraph sample then cannot be identified as v15 any
more). `--check` asks the Luau compiler about the result.
