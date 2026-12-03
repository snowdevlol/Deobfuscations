# Getting the two files a run needs

A gate that has not moved is not a bug in the lift: the program it protects is not
in the file. The wrapper asks the service for it and stops when the answer is
empty. So the pass needs two things from outside itself:

| what | what it is | what it is not |
|---|---|---|
| **the payload** | the `.flc` file itself: the text your client runs | not a report, not a listing this tool wrote |
| **the answers** | the response body a **real** client received, per request | not a guess, not a stub, not "something that looks like Lua" |

Nothing in this tool fabricates either one. A run without an answer stops at the
gate and says so; that is the same thing a stock client sees.

---

## 1. The payload

It is a Lua file, usually **one or two very long lines**, and it starts with the
vendor banner:

```lua
-- This file was obfuscated by Fulcrum [ https://polsec.net ]
```

Where it comes from is your side of the fence: the file you feed to the client, or
the copy your bot already stores. What matters here:

* save it as **UTF-8 text** with a `.lua` extension — not a `.rbxlx`, not a zip,
  not a screenshot of a script editor;
* keep it **under 4 MB** (the input limit);
* do not paste it into chat — pass a path.

`polsec-intake` refuses the two files that look like a payload but are not:

```
no   payload  Polsec/samples/…flc.all.fixed.lua
     ! this is a report this tool wrote (`-- Polsec / Fulcrum executed path`), not the payload it ran
     ! this is a lifted listing (`-- site …` / `-- [s=…]`), not the payload
```

---

## 2. The answers

Every request the wrapper makes is written into the report, with the exact key it
will be matched by:

```
-- http: https://service.example/…/body
-- host answers: 0 answered from a recording, 1 unanswered
```

The key is `kind key` — the kind, one space, then the request as the wrapper made
it. For an HTTP request that is `http <url>`; the URL has to match **character for
character**, including the query string.

Recording it, from a session you control:

1. Run the payload where you can see what comes back — a client with a request log,
   or an HTTP debug proxy on your own machine pointed at the endpoint the report
   names.
2. Copy the **response body** exactly as it arrived. If it is binary, decode it to
   text first: a body is replayed as a string, and an object in the file is skipped
   with a message rather than guessed at.
3. Save it as one JSON object:

```json
{
  "http https://service.example/…/body": "<the response body, verbatim>"
}
```

Limits: **256 KB per answer**, **2 MB for the whole file**, at most 256 keys.

A key with `null` is allowed and means "not recorded yet" — the run reports that
request unanswered. It is not an empty answer, and it never becomes one.

---

## 3. The loop

```bash
# 1. what is wrong with the two files, and which requests have no answer
node DiscordBot/scripts/polsec-intake.js payload.lua --answers host.json --coverage

# 2. fill the nulls the skeleton lists, then run 1 again until it says "ready"

# 3. one run, everything: path, states, register image, compiler, sandbox
node DiscordBot/scripts/polsec-full.js payload.lua --answers host.json --out out
```

Step 1 prints a skeleton for whatever is missing, and writes it with `--out`:

```json
{
  "http https://example.test/body": null
}
```

`--coverage` costs one run with a short wall clock: it is how the tool knows which
requests this payload actually makes, instead of guessing at them.

---

## 4. From a bot

The same checks are a library, so a bot can answer "what is missing?" without
shelling out:

```js
const { checkPayload, checkAnswers } = require('./src/polsec-intake');

const payload = checkPayload(attachmentPath);
if (!payload.ok) return reply(payload.problems.join('\n'));

const answers = checkAnswers(hostJsonPath);
if (!answers.ok) return reply(answers.problems.join('\n'));
// answers.answers is exactly the object `runPolsec` takes as `hostAnswers`.
```

Keep attachments on disk under a size cap and pass paths; both checks read files,
never a string in a message. `runPolsec(payloadPath, outPath, { hostAnswers })`
then runs with what was supplied, and the report says how many requests were
answered and which ones were not.

---

## 5. What this is not

* Not a way to make a gate pass: an empty or made-up answer is exactly what stops
  the run, and the report says so in its own words.
* Not a step that can be skipped: until a body arrives, the listing is the gate's
  own code and nothing else, and the report's `status` line says
  `body decoded: no`.
* Not a claim about the author's names: a compiled chunk carries none. What the
  pass restores is what the code still shows — operations, registers, constants,
  library calls, and now the gate's own decoders as runnable source.
