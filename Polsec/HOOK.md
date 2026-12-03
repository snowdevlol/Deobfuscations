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
5. **You send the captured text back.** It is already on your clipboard — the hook
   calls `setclipboard` as each chunk arrives — and, if the executor has `writefile`,
   also in `hook-capture-N.lua` and one `hook-capture-all.lua`. That text is a normal
   file, so `.flc`, `.deobf` or `.hook` again can be run on it.

## A real transcript

The file below is a stand-in for a protected file: its body is a string that only
becomes source at `loadstring`, and it touches one gate URL first.

```lua
local body = [[local secret = "hidden body"
print("ran: " .. secret)]]
HttpGet("https://polsec.net/gate")
loadstring(body)()
```

Built with `runHook` and executed with a clipboard, a `writefile`, an `HttpGet` and a
scheduler stand-in, the console showed exactly this — the log is a real run, not a
description of one:

```
[hook] logger installed: loadstring, http and runtime hooks are on; every chunk of 32+ bytes it decodes is printed and copied
[hook] url https://polsec.net/gate
===== [hook] captured source 1 (53 bytes) from loadstring chunk =====
local secret = "hidden body"
print("ran: " .. secret)
===== [hook] end of captured source 1 =====
[hook] saved hook-capture-1.lua (53 bytes)
[hook] copied source 1 to the clipboard
[hook] summary: captured 1 chunk(s), 164 byte(s)
[hook] summary: urls https://polsec.net/gate
[hook] summary: saved hook-capture-1.lua
[hook] summary: the captured text is on the clipboard (164 bytes)
[hook] summary: wrote hook-capture-all.lua (164 bytes)
```

And the clipboard itself held this, ready to paste — the URL line first, then the body:

```
-- [hook] urls seen: https://polsec.net/gate
-- ===== captured source 1 from loadstring chunk (53 bytes) =====
local secret = "hidden body"
print("ran: " .. secret)
```

The 53 bytes between the markers are the hidden body, as source. `hook-capture-1.lua`
is 99 bytes because it starts with a `-- captured from loadstring chunk` line;
`hook-capture-all.lua` and the clipboard are the same 164 bytes: the URL header plus
every capture with its own header.

## The copy is automatic

`setclipboard` is called **on every capture**, not only at the end, and again by the
summary. A script that loops forever, or is killed before its 5-second summary, still
leaves the text on the clipboard. `hook-capture-all.lua` is rewritten after every
capture for the same reason, so the file on disk never lags behind the console. If the
executor has neither `setclipboard` nor `writefile`, the printed markers are still the
whole result — copy them by hand.

## What is in front of your file

| Hook | What it watches | Default |
| --- | --- | --- |
| `loadstring` / `load` / `require` | the chunk argument — this is the decrypted body; a chunk that fails is reported before the same error is re-raised | on |
| `HttpGet` / `HttpGetAsync` / `request` / `http_request` | the URL, and the answer if it is ≥ 32 bytes. Wrapped in the script's own globals first, then again on `getgenv()` if that is a different table | on |
| `HttpService:GetAsync` | the URL, and the answer | on |
| `PolSec` | every function on the table, and its arguments | on |
| `print` / `warn` | passed through untouched | — |

`OPTIONS` at the top of the generated file changes all of it:

| Option | Default | What it does |
| --- | --- | --- |
| `wrapLoadstring` | `true` | capture `loadstring`/`load`/`require`. A wrapper that checks *what kind of function* `loadstring` is can notice the replacement and refuse to run; set this `false` and the file may run with no capture |
| `wrapHttp` | `true` | wrap the executor's HTTP calls and `HttpService:GetAsync` |
| `wrapRuntime` | `true` | wrap the functions on `PolSec` |
| `printChunks` | `true` | print each capture between markers |
| `saveChunks` | `true` | write `hook-capture-N.lua` per capture |
| `autoCopy` | `true` | put the captured text on the clipboard with `setclipboard` |
| `combinedFile` | `'hook-capture-all.lua'` | every capture in one file, refreshed per capture |
| `minimumBytes` | `32` | ignore shorter strings |
| `relayErrors` | `true` | print why a chunk failed, then re-raise the same error |

Every step is `pcall`ed: a `writefile` that throws, a clipboard the executor refuses,
or an HTTP surface that cannot be wrapped never stops the script it is attached to. A
logger that breaks its host is worse than no logger.

Anything shorter than 32 bytes is ignored, and the same string twice is captured
once, so a loader that decodes the same fragment in a loop does not flood the console.
A summary line prints 5 seconds later even if the script errors or returns early.

## What the bot says, and what it does not

The reply says: an instrumented copy, **not a deobfuscation**, nothing executed,
nothing recovered on this side, and the size and sha256 of the input it copied. It also
says the capture is printed, copied to the clipboard and saved as one file, so the
result is one paste away. It does not claim to have run the file, and it does not
promise source.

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
