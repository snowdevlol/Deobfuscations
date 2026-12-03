# Deploying to Railway

The bot is built from `DiscordBot/Dockerfile` (see `railway.json` at the repo root)
and health-checked at `/healthz`. Merging to `main` is not the same as deploying;
this page is how to tell which of the two happened.

## Is the running build the one on `main`?

Two places answer it, and they come from the same value — Railway's
`RAILWAY_GIT_COMMIT_SHA`:

| where | what it looks like |
|---|---|
| startup log | `Deployment commit: <40 hex>; ExFuscator lifter revision: <n>` |
| `GET /healthz` | `ok d68157c` — the first seven characters of the commit the service was built from |

So: open `https://<service-domain>/healthz`.

- `ok d68157c` — the deploy is current (or newer than the change you are looking
  for, if further merges happened since).
- `ok 1152f61` or any other SHA — the service is running an older build: Railway
  has not redeployed from `main`.
- `ok` with nothing after it — the platform did not expose a commit to this
  container. Check the deploy log instead of the endpoint.

`main` at the time of writing is `d68157c` (PR #536). If `/healthz` does not say
`d68157c` and `main` has not moved since, the deploy is behind.

## Why a merge can leave the service on an old build

In the order they actually happen:

1. **The service watches a different branch.** Railway → service → *Settings* →
   *Source* → the connected branch must be `main`. Work merged from a feature
   branch does not reach a service that watches that feature branch alone.
2. **Auto-deploy is off**, or the GitHub app lost access to the repository (a
   rename, a transfer, or an organisation permission change is enough). Railway
   then keeps the last successful build. Fix in *Settings* → *Source*, then
   *Deploy* → *Redeploy*.
3. **The build failed.** A Docker build that fails leaves the previous deployment
   serving traffic — the bot keeps answering, so it looks like nothing happened.
   The build log is the only place this shows; the deploy list will have a red
   entry for the commit.
4. **The deployment succeeded but is not the active one**, which happens after a
   manual redeploy of an older commit: *Deployments* → pick the newest →
   *Redeploy*.

## Forcing a redeploy without a new commit

Railway → service → *Deployments* → the newest entry → *Redeploy*. Any commit on
`main` can be deployed this way; nothing in this repository needs to change for it.

## What this repository does and does not do

- `railway.json` sets the builder to `DiscordBot/Dockerfile`, one replica,
  restart `ALWAYS`, health check `/healthz`, and no sleep.
- The image runs `node src/index.js` (`DiscordBot/package.json`).
- There is no deploy step in this repository that could push to Railway: the
  platform watches the branch. A merge that is not followed by a deploy is a
  platform setting, not a missing file.

## Pastefy links (optional)

Set `PASTEFY_TOKEN` in Railway's service variables to have each finished job publish
its primary output as one unlisted paste and put the link in the card. It is read from
the environment at request time, so a redeploy is only needed because Railway restarts
the service — not because anything is baked into the image. Optional companions:
`PASTEFY_URL` (self-hosted instance), `PASTEFY_VISIBILITY`, `PASTEFY_EXPIRE_HOURS`,
`PASTEFY_MAX_BYTES`, `PASTEFY_TIMEOUT_MS`; see `DiscordBot/README.md` for the defaults.

To check a token or a self-hosted instance before the bot uses it:

```sh
PASTEFY_TOKEN=… node DiscordBot/scripts/pastefy-smoke.js out.lua
```

It prints the paste URL or a failure code, never the token.

The variable must be a Railway secret, never a committed `.env`: this repository holds
no token, and the code sends it only as an `Authorization` header. If a token has ever
been pasted into a chat, a ticket or a commit, rotate it in Pastefy and update the
variable — the old one is compromised regardless of where it ended up.

When the variable is unset, publishing is off and nothing else changes. When it is set
and Pastefy refuses or times out, the job still delivers its attachment and the card
still renders; the failure is recorded as `result.pasteFailed` for the logs, not shown
to the user as an error.

## Audit trail and message logs (do this after an incident)

The bot writes one JSON line per event to `${AUDIT_LOG_PATH:-/app/data/audit.jsonl}`:
each submitted command with the account that sent it, each hostile upload with the
file's SHA-256, and each deleted or edited message with its attachments. `/app/data`
is created in the image and owned by `node`; **mount a Railway volume at `/app/data`**
(or set `AUDIT_LOG_PATH`) or the trail is lost on every redeploy.

| Variable | Default | Meaning |
|---|---|---|
| `AUDIT_LOG_PATH` | `/app/data/audit.jsonl` | where the trail is written (`0600`, rotates to `.1` at 8 MiB) |
| `AUDIT_LOG_MAX_BYTES` | `8388608` | rotation size |
| `LOG_CHANNEL_ID` | — | also post each message/file event to this channel |
| `LOG_MESSAGES` | off | log `messageCreate` too, not only edits and deletions |
| `LOG_MESSAGE_CONTENT` | on | `0` keeps metadata (author, attachments) without message text |
| `ADMIN_ALERT_CHANNEL_ID` | — | where hostile-upload alerts go; without it they go to the owner's DMs, never to the submitter |

`.audit [n]` (owner only) prints the last `n` events. The first thing to run after an
incident: `.audit 100`, then check `/app/data/audit.jsonl` itself if the volume is new.

If a token was exposed: rotate it in the Discord developer portal, update the Railway
variable, and remember that the bot's token is only one of the secrets — rotate
`PASTEFY_TOKEN` and any other value in the service too. Rotating does not undo what an
attacker already read; the audit log and the host's own logs are what tell you when.

### Checking that a variable took effect

At startup the bot prints one `Config:` line per setting — presence and shape only,
never a value:

```
Config: Discord token: set
Config: Pastefy: on (pastefy.app, UNLISTED)
Config: Audit log: /app/data/audit.jsonl (cap 8 MiB)
Config: Message log channel: set
Config: Hostile alerts: go to ADMIN_ALERT_CHANNEL_ID
```

If a line still says `off`, `not set` or `MISSING` after a redeploy, the variable is on
a different service, a different environment, or it was not saved — the line is the
answer, and no secret has to be pasted anywhere to get it.

## Safe mode and hostile blocking

| Variable | Default | Meaning |
|---|---|---|
| `SAFE_MODE` | off | `1` refuses every engine that executes the submitted file, before reading it; static commands keep working |
| `HOSTILE_BLOCK` | `permanent` | a hostile upload blocks that account from this bot permanently (`strikes` restores the 5m/30m/permanent ladder) |
| `HOSTILE_SCREEN` | on | `off` skips the pre-filter completely; the sandbox still contains the run |

For a public server the honest recommendation is `SAFE_MODE=1` until the engines run in
a service that does not hold the Discord token — see [SECURITY.md](SECURITY.md).

## The engine sandbox

Every engine is spawned under `bubblewrap` (`src/sandbox.js`): own namespaces, `/proc` of
the child, `/usr` and the engine's directory read-only, one writable job directory, a
fresh `/tmp`, and no network. The runtime image already installs `bubblewrap`.

| Variable | Default | Meaning |
|---|---|---|
| `SANDBOX` | `auto` | `auto` uses bwrap when it is present; `none` disables it; `bwrap` requires it |
| `SANDBOX_BWRAP` | — | explicit path to the binary |
| `SANDBOX_NET` | off | `on` keeps the network inside the sandbox, for engines that need it |

The startup `Config:` line reports the truth: `Sandbox: bwrap (…)` or
`Sandbox: none (…) — engines share the bot's filesystem`. If a job falls back because
the kernel refused user namespaces, its result is marked `sandbox: 'unavailable'` and the
console logs it; that container needs `--security-opt seccomp=unconfined` (or a runtime
that permits unprivileged user namespaces) before the boundary is real.
