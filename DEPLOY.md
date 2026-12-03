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
