# Capturing the body: the runtime boundary, not a URL

`CAPTURE.md` describes the two files a run needs and how to record the answers a
client received. This page is for the loader builds where that recording cannot
exist — and says what to record instead.

## Why there is no request to record

The build `1877729079e77f27:2110b36bd2979af9` was run in the simulated state with
a 200,000 step budget. The measured result:

| reading | value |
|---|---|
| `polsec-intake --coverage` | `coverage 0 request(s) asked` |
| executed path | 34 dispatch steps, 79 statements, 137 states |
| host calls | `game:GetService("Players")` only |
| environment reads | `getfenv`, `print` |
| decoded literals | 14, none of them a URL |
| stop | loop budget, no new state after step 32 |

Step 32 of the path sets `X[14]`, `X[159]` and `X[146]` to `nil` — `getfenv`,
`string` and `string.char` — and after that the wrapper takes no branch it had not
already taken. There is no `HttpService`, no `request`, no `HttpGet`, no
`loadstring` of a fetched body anywhere in the executed path: this build does not
talk to the network at all.

The fourteen strings it does decode name the boundary it uses instead:

```
PolSec, Loaded, IsLoaded, Wait, format, getgenv, _G, getmetatable,
game, print, getfenv, format, <licence build>, <sha256 digest>
```

That is a runtime that is already inside the process: the loader asks *it* for the
protected body. Which is also why the gate can refuse without asking anything —
a state with no `PolSec` answers `nil`, and a refusal costs nothing to give.

One experiment was run against that reading and is worth recording: the runtime
mock was changed from "any name is another table" to "any name is a function that
answers `true`", because `type(PolSec.Loaded)` is the question a gate like this
usually asks. The lift came back identical — 34 steps, 79 statements, 137 states,
the same stop — so this build's denial does not come from the *shape* of a runtime
it was handed. It stops before it asks.

## What to capture instead

`samples/polsec-runtime-capture.luau` runs inside the executor, before the loader,
and watches the place the body must cross:

| watched | why |
|---|---|
| `getgenv().PolSec` and its `POLSEC`/`polsec` spellings | the runtime the loader names; every function on the table is wrapped, and string arguments of 32 bytes or more are kept |
| `loadstring`, `load`, `require` | a body that is handed to the engine passes through one of them |
| `HttpGet`, `HttpGetAsync`, `request`, `http_request` | if an executor's own HTTP surface is used, the URL and the answer are both kept |

Anything of 32 bytes or more that crosses one of those is written next to the
script as `polsec-capture-N.lua` with a one-line header saying which call produced
it, and `polsec-capture-log.txt` lists every file written and every call seen.

The runtime table is looked for at start and then once a second for a minute, so
it does not matter whether the executor installs `PolSec` before or during the
run.

Use, when the loader already runs on the machine:

1. copy `samples/polsec-runtime-capture.luau` into the executor and execute it
   first — it prints `[polsec capture] ready` and starts watching;
2. run the loader exactly as the protected script normally runs it;
3. open the executor's workspace folder and send back `polsec-capture-log.txt`
   and every `polsec-capture-N.lua` that appeared.

If the executor has no `writefile`, the same script prints each capture's size and
origin to the console instead; that console text plus the loader's own output is
then the thing to send.

The script collects no names, no accounts and no identifiers, and it says so in
its own header: the only things written are script text and answers, plus a log of
which call produced each one.

## What happens to what comes back

```bash
# the log first: it says whether a body ever crossed the boundary
cat polsec-capture-log.txt

# then the lift on whatever script text came back
node DiscordBot/scripts/polsec-full.js polsec-capture-1.lua --out out/
```

A captured chunk is a normal input: it is analysed, run under the same bounded
budget, and lifted the same way. If what comes back is the protected program
itself, the run reports `body decoded: yes` and the path it writes is that
program; if what comes back is another gate, the report says which literal it
stopped on, as this one does.

## What this cannot do

It cannot produce a body from a machine that never receives one. If the service
delivers a different build to a licensed client — the digest below is embedded in
this file, and it is not the digest of this file — then the build that carries the
body is the one a licensed run receives, and only a capture from such a run can
contain it.

- this file: 448,065 bytes, sha256 `82f4aa2148285b0c5d256a707b4fd660434674914cf1f90a8db4045b9d56d1fb`
- the digest the file carries for something else:
  `9c92e1fa3a0953b7662105606420732547aa7aa020f4d54c72d3c66ed56b4171`
