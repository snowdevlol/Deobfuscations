# How `.hook` works, step by step

`.hook` does not run anything and does not decode anything. It hands back a copy of
the file with a small logger in front. You run that copy; the logger prints whatever
the file decrypts.

## The five steps

1. **You send the protected file.** `.hook` with an attachment or a link, the same
   way as the other commands.
2. **The bot builds a copy.** It writes a header (file name, size, sha256), then the
   logger, then your file **unchanged, byte for byte**. Nothing is reformatted,
   cleaned or executed. The copy is what comes back as `<name>.hook.luau`.
3. **You run that copy in the client where the file normally works** — the executor
   the protection expects, not the bot.
4. **The logger catches the decrypted source.** A protected file keeps its real body
   in a string and hands it to `loadstring` when it runs. The logger replaced
   `loadstring` with a function that prints the string first and calls the real one
   after. So the moment the body is decrypted, it appears in that console between
   `captured source` markers.
5. **You send the captured text back.** Either copy it from the console, or — if the
   executor has `writefile` — use the `hook-capture-N.lua` files it also saved. That
   text is a normal file, so `.flc`, `.deobf` or `.hook` again can be run on it.

## A real transcript

The file `fake-loader.lua` below is a stand-in for a protected file: its body is a
string that only becomes source at `loadstring`.

```lua
local body = [[local secret = "this is the hidden body"
print("ran: " .. secret)]]
loadstring(body)()
```

Built with the bot's own code (`runHook`) and executed with a `writefile` and a
`loadstring` stand-in, the console showed exactly this — not a description of it:

```
===== [hook] captured source 1 (65 bytes) from loadstring chunk =====
local secret = "this is the hidden body"
print("ran: " .. secret)
===== [hook] end of captured source 1 =====
[writefile] hook-capture-1.lua (99 bytes)
[hook] saved hook-capture-1.lua (65 bytes)
```

The 65 bytes between the markers are the hidden body, printed as source. The saved
file is 99 bytes because it starts with a `-- captured from loadstring chunk` line.
That log is the stdout of a real run of the generated file (`node /tmp/hook-demo.js`
in the session), pasted unchanged; the same shape appears for any file whose body
reaches `loadstring`.

## What is in front of your file

| Hook | What it watches | Default |
| --- | --- | --- |
| `loadstring` / `load` / `require` | the chunk argument — this is the decrypted body | on |
| `HttpGet` / `HttpGetAsync` / `request` / `http_request` / `HttpService:GetAsync` | the URL, and the answer if it is ≥ 32 bytes | on |
| `PolSec` (via `getgenv()`) | every function on the table, and its arguments | on |
| `print` / `warn` | passed through untouched | — |

`OPTIONS` at the top of the generated file changes all of it. The one that matters
in practice is `wrapLoadstring`: a wrapper that checks *what kind of function*
`loadstring` is can notice it was replaced and refuse to run. Setting it to `false`
turns that hook off (you then get no capture, but the file may run).

Anything shorter than 32 bytes is ignored, and the same string twice is captured
once, so a loader that decodes the same fragment in a loop does not flood the console.
A summary line prints 5 seconds later even if the script errors or returns early.

## What the bot says, and what it does not

The reply says: an instrumented copy, **not a deobfuscation**, nothing executed,
nothing recovered on this side, and the size and sha256 of the input it copied. It
does not claim to have run the file, and it does not promise source.

If the loader refuses to run in your client, that is a finding about its gate — the
log will show the refusal text and no capture. That is what happened with the sample
in `samples/`: `polsec-loader-2110b36bd2979af9.lua` refuses before it asks for its
body, so a hook build of it produces the refusal and no capture, which matches what
`.flc` reports about the same gate.

## Building it by hand

```js
const { runHook } = require('./src/hook');
await runHook('input.lua', 'input.hook.luau', {});
```

## Difference from `.dump` and `.flc`

`.dump` and `.flc` run the file **here**, in a simulated environment, and return what
they observed before the gate stopped them. `.hook` runs **there**, in your client,
and returns the file for you to run — the output is the input plus a logger. The two
are complementary: `.flc` explains the gate, `.hook` is how the body gets out once
the gate is satisfied.
