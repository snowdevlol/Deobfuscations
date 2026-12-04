# Protection without friction

The question behind this file: how does a large server keep a deobfuscation bot safe
to share, when the thing that makes it useful — running a stranger's file — is exactly
the thing that gets a token stolen?

The short answer is that **reading a file is not the risk; executing it is**. Every
protection below follows from that sentence, and every one of them is automatic: the
member types the same command as before and never has to know a guard exists.

---

## 1. The boundary that matters

```
Discord gateway ──► bot process ──► engines (execute the file) ──► output
      │                  │                    │
      │                  │                    └── the only part that must not
      │                  │                        hold a secret
      │                  └── holds DISCORD_TOKEN, PASTEFY_TOKEN, the volume
      └── identity, limits, audit
```

A stolen token is not stolen from Discord. It is read from the machine the bot runs
on: `$DISCORD_TOKEN`, `/proc/1/environ`, `.env`, a config file, a log. So the goal is
never "make the engine safe" — it is **"make sure the engine never shares a
filesystem, a process table or an environment with the token"**.

Two structural facts of this repository already point that way:

* an engine is spawned with a **whitelisted** environment
  (`childEnvironment()` in `src/tools.js`: `PATH`, `HOME`, `TMPDIR`, `LANG`, one
  `NODE_PATH`), so a child cannot read a token from its own environment;
* the dump sandbox has no host filesystem: `readfile`/`writefile`/`readDir` answer
  from an in-memory table, `os.execute`/`io`/`require` are absent. The trace pasted
  during the incident shows exactly that — every file read came back as `-- decompiled`
  and the environment was `PWD=/`, `HOME=/home/web_user`, `USER=web_user`, `PATH=/`.

What is *not* solved by those two is a genuine escape: a child that escapes its
sandbox runs as the same user and can read `/proc/1/environ` — the **parent's**
environment, which is where the token actually lives. That is the gap to close, and it
is a deployment change, not a regex.

## 2. The layers, in the order they pay off

### Layer 0 — already in the repository (no setup)

| What | Where |
|---|---|
| Hostile files are screened **before any engine runs**, quarantined, and the submitter is told | `src/hostile-source.js`, `src/hostile-screen.js` |
| Detection covers deletion, enumeration, shell escape, `/proc`, `.env`, container paths, `process.spawn`, `@lune/fs` | same |
| Every command, hostile verdict and deleted message is written to an append-only log with the account, the file hash and the alert outcome | `src/audit-log.js` |
| Message edits, deletions and **deleted files** (name, size, type, URL) are logged | `src/event-log.js` |
| Alerts go to the admin channel or the owner's DMs — never to the channel the file arrived in | `src/hostile-screen.js` |
| A hostile upload blocks that account **permanently** from this bot (never a Discord ban, liftable with `.guard reset`) | `src/index.js`, `HOSTILE_BLOCK` |
| Engine output that contains the bot's own configured secret is withheld, and never published to Pastefy | `src/sensitive-output.js`, `src/pastefy.js` |
| Engines can read nothing they were not given: result files are written to the job's temp dir | `src/tools.js` |

These cost the member nothing. They are on by default.

### Layer 1 — one variable: safe mode

```sh
SAFE_MODE=1
```

Commands that **execute** the submission (`.dump`, `.snv`, `.psu`, `.flc`, `.exfenv`,
`.luraph`, `.mnv`) answer "safe mode is on" and never read the file. Commands that
only read it (`.detect`, `.deobf`, `.hook`, `.format`, `.rename`, `.clean`) keep
working. It is the single most effective switch for a public server, and it is
reversible in one redeploy. `src/safe-mode.js` holds the list, and a test fails if an
executing engine is missing from it.

### Layer 2 — the sandbox the engines run in (implemented)

`src/sandbox.js`, one choke point in `src/process-runner.js` (every engine in this
repository is spawned there):

* the engine runs under **bubblewrap**: `--unshare-all` (own PID, mount, IPC, UTS, cgroup
  namespaces), so `/proc/1` is the child itself and the bot's environment is not in its
  process table;
* `/usr`, `/bin`, `/lib*` and the **engine's own directory** are mounted read-only, so a
  run can use the tool but cannot edit it, and cannot see `DiscordBot/`, `data/`, the
  secrets or any other path in the image;
* the job's directory is the **only** writable location, `/tmp` is a fresh tmpfs, the
  network is off unless `SANDBOX_NET=on`, and the directory is deleted when the run
  ends (`createSandboxDir` / `destroySandbox`);
* after the run, the engine's console **and** its output are scanned before anything is
  returned. A configured secret, a `passwd` line, a `/proc/*/environ` reference or a
  repository path means the run is **refused** (`SANDBOX_REFUSED`) — not scrubbed,
  because a scrub would still ship a file the boundary failed to contain;
* if the kernel refuses the boundary (some containers disable unprivileged user
  namespaces), the job is retried once outside it and the result is marked
  `sandbox: 'unavailable'`; the startup line says `Sandbox: none`. It never pretends.

The image already ships `bubblewrap` in its runtime package list, so a normal deploy has
`Sandbox: bwrap (own /proc, /tmp and the job dir only, engine and /usr read-only,
network off)` in the `Config:` lines. `SANDBOX=none` turns it off explicitly.

This is the answer to "the Environment logger may be stolen, but the Deobfuscations
files must not be": an engine that escapes reaches only its own read-only mounts and its
throwaway directory. The repository is not in its namespace at all.

### What is refused, and what is only reported

The scanner protects the host, not a rule book. Blocking a file that fetches its body
from a URL was refusing exactly the files this bot is asked to read, so the policy is
now split:

| Finding | Effect |
|---|---|
| deletes a host path through the file API (`delfile`, `delfolder`, `fs.rm`), reads `/proc`, `.env`, `configs.json`, carries a token, harvests tokens, hands a command line to a shell in code (`os.execute("…")`, `pcall(os.execute, "…")`, `process.spawn("cat", {…})`) | **refused**: quarantined, the owner is alerted, the account is blocked |
| writes a file, lists files, loads `fs`/`@lune/fs`, reads environment variables, calls a URL, names a capability inside `type()`/`isC()`/`getnameof()`, carries a command line **inside a string**, deletes a file it created itself, or any of the above inside a recognised executor conformance suite | **reported** in the audit log with its line, job continues |
| `HOSTILE_SCREEN=report` | everything above still runs — scan, stored copy, owner alert, audit entry — and nothing is refused |
| `HOSTILE_SCREEN=off` | the pre-filter is skipped entirely; the sandbox is still the boundary |

The refusal is decided by where the text is, not by whether a word appears: a name inside a
string or a `type()` check is a capability the file carries, and a command line inside a
string literal is a snippet, not a call. If a flagged file is one you meant to analyse,
`HOSTILE_SCREEN=report` gives you the alert and the stored copy without losing the job.

Nothing in this repository ever fetches a URL a submitted file names: the sandbox has no
network (`SANDBOX_NET=off` default), so a loader that wants a remote body simply fails to
get it inside the run, and the file is decrypted and read with what it carries.

### Layer 3 — a volume, so an incident is answerable

Mount a volume at `/app/data` (or set `AUDIT_LOG_PATH`). Without it the trail dies with
the container, and "who did it" is unanswerable again. `.audit 100` reads it from
Discord, owner only.

### Layer 4 — least privilege on Discord

* `ALLOWED_USER_IDS` — without it, every member of the guild can run commands.
* Invite the bot with only the permissions it needs: Send Messages, Attach Files, Read
  Message History. No Administrator, no Manage Roles, no Manage Server.
* Keep the analysis bot in one guild (`config.guildId` is fixed; DMs are already
  refused).
* `ANTI_RAID_JOIN_MONITOR=1` and `ANTI_RAID_AUTO_TIMEOUT=1` for the join side.

### Layer 5 — split the token from the engines (the real fix)

Two Railway services, one repository:

```
┌────────────────────────────┐        ┌──────────────────────────────┐
│ service "bot"              │  jobs  │ service "worker"             │
│ DISCORD_TOKEN              │───────►│ no Discord token             │
│ PASTEFY_TOKEN              │ queue  │ runs the engines             │
│ audit volume               │◄───────│ tmpfs work dir, no volume    │
│ network: internet          │results │ private network only        │
└────────────────────────────┘        └──────────────────────────────┘
```

The worker holds nothing worth stealing: no token, no volume, no Discord connection.
An escape there costs the attacker a container that is rebuilt on the next job. Until
that split exists, `SAFE_MODE=1` is the honest stand-in, because it removes the
execution surface from the process that holds the secret.

A cheaper intermediate, if the platform allows it: run each job in
`bwrap --unshare-all --die-with-parent --ro-bind / / --tmpfs /tmp --chdir $TMPDIR`
(or the equivalent in your orchestrator), so the child gets its own PID namespace and
`/proc/1` is the child itself, not the bot.

### Layer 6 — assume one leak will happen, and make it cheap

* Rotate `DISCORD_TOKEN` in the Developer Portal — a Railway variable change alone does
  **not** invalidate the old token.
* Rotate `PASTEFY_TOKEN` and anything else in the service. A token pasted into a chat
  is compromised whether or not it was used.
* Never put a secret in `.env` that ships in the image, in a commit, or in an error
  message. `Config:` lines at startup report presence only.
* After rotating, read `.audit 100` and the platform's own logs for the window before
  the rotation; that is the only evidence of what was touched.

## 3. Ease of use is a requirement, not a trade-off

Rules this codebase follows, and should keep following:

1. **Guards are automatic.** A hostile file is refused with a clear message; a normal
   file is analysed without a prompt, a captcha or an approval queue.
2. **Refusals explain the alternative.** Safe mode says which static command to use
   instead. A refusal that leaves the member with nothing is a support ticket.
3. **New protection never needs new syntax.** No `--safe` flag on every command: the
   operator flips one variable, the member sees the same UI.
4. **Nothing secret is required from the member.** The owner configures once; the
   member pastes a file.
5. **A protection that breaks the bot is not a protection.** Every guard fails open for
   delivery (the attachment is still sent), closed for execution (the file is not run),
   and records what it did.

## 4. The incident in one paragraph

A member uploaded a script that enumerated `/`, `/proc/1/cwd`, `/etc/passwd`, `.env`
and `configs.json`, spawned `cat` on them, and printed what it found. The simulator
gave it nothing real — every read returned a stub, the environment was sanitised — but
the attempt itself was the attack, and the alert about it was delivered to the channel
the file was posted in, visible to the submitter, instead of to the owner. That is
fixed, the file is now quarantined before any engine runs, the account is blocked
permanently, and the event is on disk with its SHA-256. What remains is the structural
gap above: the process that holds the token still spawns the engines until the worker
is split out or `SAFE_MODE=1` is set.
