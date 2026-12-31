---
title: Faable CLI
description: The Faable CLI (@faable/faable) covers the full deploy cycle from the terminal — deploy, trigger, redeploy, cancel, status, logs, deployments, inspect, secrets, custom domains, and edge rules that stop scanner traffic from waking a sleeping app — plus Faable Auth management (users, suspensions, actions, OAuth clients, audit logs) for Node.js, Python, and Dockerfile apps.
rank: entry
---

# Faable CLI

The Faable CLI (`@faable/faable`) is your command-line interface for managing and deploying applications on the Faable platform — Node.js (Next.js, Express, …), Python (Django, FastAPI, Flask), or your own Dockerfile. Deploy, manage secrets, and attach custom domains without leaving the terminal.

The CLI covers both **Faable Deploy** (everything below up to Edge rules) and **Faable Auth** ([`faable auth`](#faable-auth): users, actions, OAuth clients, and the audit log).

## Installation

Install the Faable CLI globally using npm:

```bash
npm install -g @faable/faable@latest
```

Once installed, you can verify it by running:

```bash
faable --version
```

## Authentication

Before interacting with your projects, you need to authenticate your CLI session.

### Login

The `login` command opens your default browser to complete the authentication process. It uses a secure device flow.

```bash
faable login
```

> [!NOTE]
> For CI/CD, you don't need to log in at all — GitHub Actions authenticates via **OIDC** automatically.

### Whoami

Check which account is currently logged in:

```bash
faable whoami
```

### Logout

Clear your local credentials and end the session:

```bash
faable logout
```

## Projects

Apps, domains and Faable Auth tenants live in a **project**. Commands that act on a whole project — listing apps, `apps create`, `usage`, `quota`, `faable auth` — use the active one:

```bash
faable project list                  # your projects (--mine: only the ones you own)
faable project use                   # pick one from a list (type to filter)
faable project use "My project"      # by name, slug or id
faable project use -                 # back to the previous one
faable project                       # which one is active, and why
faable project clear
```

For a single command, pass `--project` (`-p`) or set `FAABLE_PROJECT` — both take an id, name or slug and win over the stored one. Commands about one app always use that app's own project.

## Organizations

An organization groups the projects of a company. It gives nobody access to its projects and is not billed: members still join each project on their own. `org` works as a short form.

```bash
faable organization list                              # the ones you administer or have a project in
faable organization get "Acme"                        # its projects and admins, by name, slug or id
faable organization create "Acme" --project acme-web  # from a project: you become its admin
faable organization projects add "Acme" acme-api      # moves it from any other organization
faable organization projects rm "Acme" acme-api       # the project becomes personal
faable organization admins add "Acme" user_6a54...    # admins manage it, with no access to its projects
faable organization admins rm "Acme" user_6a54...
```

To add a project you must be an admin of the organization and an owner of the project. These commands need a `faable login` session: API keys are refused. `rm` asks for confirmation; `--yes` skips it.

## Project Setup

### Link

Link your current repository to one of your Faable apps. The CLI **auto-detects your Git remote origin** and prompts you to select the app from a list — you never need to look up an `app_id`.

```bash
faable deploy link
```

This mirrors the dashboard's **Link repository** action. Linking requires the **Faable GitHub App** to be installed on the repository; if it isn't, the CLI tells you how to install it. Once linked, `faable deploy` and GitHub Actions resolve the app automatically.

Name the app to skip the list — this is what a script or an agent runs:

```bash
faable deploy link --app web --repo acme/web --json
```

`--repo` defaults to the origin remote of the current directory (in non-interactive mode it has to be given). Linking starts no deploy: what is live keeps serving until the next push.

> [!NOTE]
> The old top-level `faable link` still works as a deprecated alias and will be removed in a future release.

## Deployment

Deploying your application is the core feature of the Faable CLI. It uploads your source and the platform builds it in the cloud — framework detection included.

### Deploy

Deploy the current project to Faable.

```bash
faable deploy
```

The app is resolved automatically — no `app_id` required:

- **In GitHub Actions**: from the repository linked to your app, via OIDC.
- **Locally**: by matching your git origin remote against your apps' linked repositories (connected in the dashboard or via `faable deploy link`).

Pass an app explicitly — always with `--app`, never as a bare argument — for **monorepos** with several apps linked to the same repository, or for an app with no repository connected:

```bash
faable deploy --app <app_id>
```

A bare `faable deploy` is an alias of `faable deploy launch` — deploying is a subcommand like `status` or `secrets`, and the shortcut runs exactly the same code. Run `launch` explicitly whenever it reads better, especially from outside the project directory:

```bash
faable deploy launch --app <app_id> --workdir ./apps/web
faable deploy launch --create my-site --workdir ./dist --yes --json   # a new app, deployed from this folder
```

`--create <name>` makes a new app in the active project first and deploys the directory to it. The source is checked before the app is created, a name already used in the project is refused with `name_taken` (deploy to that app with `--app` instead), and if the deploy cannot start the new app is removed again — retrying never leaves empty apps behind. `--json` prints the outcome — app, deployment, `outcome` (`live`, `failed`, `superseded`, `timeout`) and the URL, alone on stdout (the build log goes to stderr); a failed deploy still exits with status 1. `live` waits until the URL actually answers — a new app's route takes a moment to reach the edge — and `reachable` says whether it did within two minutes (`FAABLE_REACHABLE_TIMEOUT_MS` changes the limit; `0` skips the wait).

The directory does not have to be a git repository. In a repository, what git tracks plus untracked files that are not ignored is uploaded; in a plain folder, every file is, except what its `.gitignore` files exclude and `node_modules/`, `.env`, `.env.*` and `.DS_Store`. Nothing is written to the folder.

Run it where no app can be resolved — a directory with no linked repository — and `deploy` lists its subcommands instead, the way `faable auth` does.

> [!NOTE]
> `deploy` takes only subcommands, so an app id written where a subcommand belongs is rejected instead of deploying.
> `faable deploy <app_id> secrets list` fails with `Unknown command`; the correct form is `faable deploy secrets list --app <app_id>`.
> The `--app` (`-a`) flag works the same on `launch` and on every subcommand.

**What happens during deploy:**

1. **Upload**: The CLI snapshots your working directory and uploads only the files the platform hasn't seen before (content-addressed — repeat deploys upload just the diff).
2. **Remote build**: Faable's builders detect your framework server-side — Node.js (Next.js, Express, Astro, Vite, …), Python (Django, FastAPI, Flask), or your Dockerfile — and build in the cloud. Nothing builds on your machine: no local Docker, no local toolchain requirements.
3. **Release**: The deployment is promoted and goes live at your application URL. The CLI streams the build output and waits for promotion, failing red with the actual error if the build or startup fails.

> [!NOTE]
> `faable deploy` records a **release version** on the deployment and injects it
> as `FAABLE_RELEASE`. It's resolved from `--release`, else the `FAABLE_RELEASE`
> env var, else your latest git tag — run `git fetch --tags` locally so the tag
> is visible. Pass it explicitly with `faable deploy --release 1.4.2`. See
> [Environment & Releases](deploy/environment.mdx).

### Trigger — deploy the repo HEAD server-side

For an app with push-to-deploy, build the current head of the deploy branch **without uploading anything from your machine** — the exact same path a `git push` takes, same-commit dedupe included:

```bash
faable deploy trigger
faable deploy trigger --wait               # wait until live, print the URL — or why it failed
```

With `--wait` (default `--timeout 900` seconds) the command returns once the deploy is live, with the app's URL, or failed, with the reason and whether it is on your side (your code, config or repository) or on Faable's. A timeout is not a failure: the build goes on.

### Redeploy — retry a failed deployment

Rebuild a failed deployment from the source it recorded (your uploaded files, or the git commit for push deploys). Without arguments it picks the latest failed one:

```bash
faable deploy redeploy
faable deploy redeploy deployment_a1b2c3   # a specific one
```

The platform refuses to rebuild code older than what production is serving — push a new deploy in that case.

### Cancel — stop a build you no longer want

Deployed from the wrong directory, or pushed a commit you meant to amend? Stop the build instead of waiting for it to finish and then deploying over it. Without arguments it cancels the deployment currently in flight:

```bash
faable deploy cancel
faable deploy cancel deployment_a1b2c3   # a specific one
```

Only a deployment that is still **queued or building** can be canceled. Once the platform has taken it over to roll it out, it runs to completion — production keeps serving the last promoted deployment either way, so a cancel never takes your site down. Cancelling twice is not an error.

## Inspecting

### Status

What is live right now — phase, URL, detected stack, and the latest deployment (with the failure reason when it went red):

```bash
faable deploy status
```

```
🟢 READY  shop-api (app_a1b2c3)
  URL:        https://shop-api-x1y2z.faable.link
  Stack:      python 3.12.1 (django)
  Repository: acme/shop-api (main, push-to-deploy)
  Live:       deployment_d4e5f6
```

### Logs

Runtime logs of the app (last 24 hours), or the **build output** of a deployment — the first thing to check after a failed deploy. `-d` scopes either kind to one deployment id:

```bash
faable deploy logs             # runtime logs of whatever is serving now
faable deploy logs --build     # build output of the latest deployment
faable deploy logs --build --follow          # tail the build that is running right now
faable deploy logs --build -n 100            # only the last 100 lines — where a failure says why

faable deploy logs -d deployment_a1b2c3          # runtime logs of THAT deployment
faable deploy logs --build -d deployment_a1b2c3  # its build output
```

`--follow` (or `-f`) tails a build that is still running — the same live output the dashboard's build logs modal shows — and exits red if the build fails. On a finished deployment it prints the recorded output instead.

The two sources behave differently, and it matters when you are debugging an old deployment:

- **Build output** is stored on the deployment itself, so it stays readable for as long as the deployment exists — including failed builds.
- **Runtime logs** are a rolling **24-hour window** (last 200 lines, your `app` container only). A deployment that stopped serving more than a day ago has nothing left to show; its build output still does.

### Deployments

Recent deployments with phase, commit, and which one is serving traffic:

```bash
faable deploy deployments
```

```
🚀 Last 3 deployment(s) of shop-api:
  🟢 READY  deployment_d4e5f6  4ae34bf  (push, 16m ago)  ← live
  🔴 BUILD_ERROR  deployment_c3d4e5  dbd9afa  (push, 41m ago)
  ⚪ SUPERSEDED  deployment_b2c3d4  e31edcd  (push, 2h ago)
```

### Inspect — one deployment, by id

Everything the platform recorded about a single deployment: phase, commit and author, release, detected stack, the packaged runnable (profile, runtime, size), the runtime image it was pinned to, and the **full failure reason** when it went red. Without an id it inspects the latest deployment of the app. With an id, `--app` is not needed: the deployment says which app it belongs to (the same goes for `deploy logs --build -d`, `redeploy` and `cancel`).

```bash
faable deploy inspect deployment_a1b2c3
faable deploy inspect                      # the latest one
faable deploy inspect deployment_a1b2c3 --json   # raw record, for scripting
```

```
🔴 ERROR  deployment_a1b2c3
  App:        shop-api (app_a1b2c3)
  Created:    35m ago (2026-08-24T09:12:03.747Z)
  Trigger:    push (webhook)
  Serving:    no (not live)
  Commit:     4ae34bf "fix: bump deps" (main by acme-bot)
  Release:    1.2.0
  Stack:      node 22.1.0 (next)
  Artifact:   next-standalone · node 22 · 41.2 MB (sealed 34m ago)
  Start:      npm run start
  Runtime:    faable-runtime-node:22
  Reason:
    Container "app" crashed on startup (exit 1, 3 restarts).
    Error: connect ECONNREFUSED 127.0.0.1:5432
  Logs:       faable deploy logs -d deployment_a1b2c3 -a app_a1b2c3
  Build:      faable deploy logs --build -d deployment_a1b2c3 -a app_a1b2c3
  Retry:      faable deploy redeploy deployment_a1b2c3 -a app_a1b2c3
```

The deployment id comes from `faable deploy deployments`, from a deploy that just failed, or from the dashboard URL. `--json` prints the raw record (with the artifact descriptor embedded) so scripts and agents can read it.

The suggested commands always name the app with `-a`, so you can copy any of them into any terminal — they do not depend on being run inside the app's repository.

### Traffic

What the edge served for the app: status codes, the busiest paths and the failing ones. Edge data trails reality by up to 15 minutes.

```bash
faable deploy traffic                 # last 24 hours
faable deploy traffic --since 7d      # 30m, 24h, 7d…
faable deploy traffic -d deployment_a1b2c3   # only what one deployment served
```

It also lists the **Top client IPs**: the addresses that sent the app the most requests,
with how many distinct paths each requested and the user-agent it sent most. One address
hitting one path thousands of times is usually a keepalive pinger keeping the app awake;
the output suggests `faable deploy waf sink --ip <ip>` to stop it (see
[Block an IP](#block-an-ip)). Addresses from Faable's own network are marked `(platform)`:
no rule can name them.

### Usage and quota

```bash
faable deploy usage     # this billing period: plan, apps, domains, deployments, egress
faable deploy quota     # today's deploy allowance, and builds held waiting for it
```

A build held by the daily quota is waiting, not failing: it rolls out when the allowance resets.

### Open

Jump to the live app (or its dashboard page) in the browser:

```bash
faable deploy open
faable deploy open --dashboard
```

## Apps

```bash
faable deploy apps list                    # the apps of the active project
faable deploy apps list --latest           # …each with its latest deployment, whatever its phase
faable deploy apps get --app shop-api      # one app: what is live, latest deployment, stack
```

An app can be live on an older deployment while its latest one failed: its phase alone does not say so. `--latest` adds each app's newest deployment (`latest_deployment` in `--json`, `null` for an app that never deployed), so "which apps have a failed last deploy?" is one command:

```bash
faable deploy apps list --latest --all --json \
  | jq -r '.data[] | select(.latest_deployment.status.phase // "" | test("ERROR")) | .name'
```

`--app` takes an app **id, name or slug**. A name or slug is looked up among the apps of the active project and must match exactly one.

### Create an app from a repository

```bash
faable deploy apps create --repo acme/shop-api
faable deploy apps create --repo acme/monorepo --name api --branch release
```

This is the dashboard's **Create & connect**: it creates the app in the active project, links the GitHub repository and starts the first deploy. `--repo` takes `owner/repo` or the repository URL; the name defaults to the repository's. Pass `--no-deploy` to only link, or `--wait` to stay until the first deploy is live and get its URL.

Linking needs the **Faable GitHub App** installed on the repository. If the link fails, the app the command just created is removed again, and the error says why — install the app, then run the same command again. To see which repositories Faable can deploy:

```bash
faable deploy github repos              # where the Faable GitHub App is installed
faable deploy github repos -q shop      # filter by name
```

### Change how an app deploys

```bash
faable deploy apps set --branch release           # deploy from another branch
faable deploy apps set --root-dir apps/web        # a monorepo app
faable deploy apps set --root-dir ""              # back to faable.json's rootDir
faable deploy apps set --mode push                # push | ci | workflow
```

`push` deploys every push, `ci` deploys once your CI tags a release, `workflow` leaves deploying to your own GitHub workflow. The new settings apply to the next deploy — start one with `faable deploy trigger`.

### Delete an app

```bash
faable deploy apps rm --app app_a1b2c3
```

Deletes the app with its deployments, domains and secrets, the same as **Delete app** in the dashboard. The app is always named with `--app` — never taken from the current directory — and the command asks first (`--yes` to skip; in non-interactive mode it is required).

## Secrets

Manage your app's secrets (environment variables) without leaving the terminal. Inside a linked repository the app is detected automatically — the same resolution `faable deploy` uses. Outside of one (or to target another app) pass `--app <app_id>`.

`set` and `list` warn when a name is one the platform manages — `PORT`, the `FAABLE_*` variables and `START_COMMAND` are [reserved](deploy/environment.mdx#reserved-names) and your value is ignored at deploy time.

### Set

Set one or more secrets as `KEY=VALUE` pairs. Values may contain `=` (only the first one splits the pair); quote values containing spaces.

```bash
faable deploy secrets set DATABASE_URL=postgres://user:pass@host/db STRIPE_KEY=sk_live_abc
```

```
🔑 Added secret DATABASE_URL to app_a1b2c3
🔑 Added secret STRIPE_KEY to app_a1b2c3
✅ 2 secret(s) saved to app_a1b2c3.
ℹ️ The app is restarting to apply the changes.
```

If nothing is running because the app's last deployment **crashed on startup** — typically a variable it needs was missing — saving a change redeploys it with the new variables instead:

```
✅ 1 secret(s) saved to app_a1b2c3.
🔁 Redeploying shop-api with the new variables (deployment deployment_d4e5f6): its last deployment deployment_a1b2c3 had failed and nothing was running.
Follow it with: faable deploy logs --build -d deployment_d4e5f6 -a app_a1b2c3 --follow  ·  status: faable deploy status -a app_a1b2c3
```

A deployment that failed to **build** is not relaunched: a new variable rarely fixes a build. The CLI says so and prints the `faable deploy redeploy` command to rebuild it. With `--json`, the outcome is in the `redeploy` field.

### Set from a .env file

`--env-file` (`-f`) uploads a whole `.env` in one go — the fastest way to move a working local environment to your app. With no path it reads `./.env`:

```bash
faable deploy secrets set --env-file
faable deploy secrets set -f .env.production
```

```
📄 Read 24 variable(s) from .env
🔑 18 added, 6 updated
✅ 24 secret(s) saved to app_a1b2c3.
ℹ️ The app is restarting to apply the changes.
```

The file format is the usual one:

```bash
# Comments and blank lines are ignored
DATABASE_URL=postgres://user:pass@host/db
export NODE_ENV=production          # a leading "export" is fine
GREETING="hello world"              # quotes are stripped
LITERAL='no \n escapes here'        # single quotes are literal
PRIVATE_KEY="-----BEGIN KEY-----
multi-line values work when quoted
-----END KEY-----"
```

Double-quoted values expand `\n`, `\r`, `\t`, `\\` and `\"`; single-quoted values are taken literally. In an unquoted value, a `#` preceded by a space starts a comment — quote the value if you need one inside it.

Nothing is written until the whole file parses, and errors point at the line: `.env:12: expected KEY=VALUE, got "OOPS".`

The file **adds and overwrites**; it never deletes. Names already on the app but missing from the file are left alone — remove those with [`secrets rm`](#remove). You can combine both forms, and an explicit pair wins over the file:

```bash
faable deploy secrets set -f .env NODE_ENV=production
```

> [!NOTE]
> A `.env` usually holds your **local** values. Check it before uploading — or keep a separate `.env.production` for the app.

### Set from stdin

`-f -` reads the variables from standard input, so the values never appear on the command line (where `ps` and shell history can see them):

```bash
op read op://vault/shop-api/env | faable deploy secrets set -f -
```

Use the short `-f`: on Node.js 22 and later, `--env-file` followed by a path that does not exist is intercepted by Node itself before the CLI runs.

### List

List the app's secrets. Values are **masked by default**; pass `--show` to reveal them. Secrets inherited from your team profile are marked as such.

```bash
faable deploy secrets list
faable deploy secrets list --show
```

### Remove

Remove a secret by name. The CLI asks for confirmation; pass `--yes` to skip it (for scripts and CI).

```bash
faable deploy secrets rm STRIPE_KEY
```

Changes apply immediately: a running app restarts with the new environment, and an app whose last deployment crashed on startup is redeployed with it, as with [`set`](#set).

## Databases

Managed Postgres, MariaDB and Redis for your apps, on Hobby and Pro. What each engine is for, prices and limits: [Managed databases](deploy/databases.md).

### Create

Give the app a managed database. `--engine` picks the server — `mariadb` (the default), `postgres` or `redis` — and `--tier` the size (`db-s`, `db-m`; Redis has none). The app restarts with the connection in its [environment](deploy/environment.mdx#managed-database-variables).

```bash
faable deploy databases create --engine postgres
faable deploy databases create -a my-api --engine redis
```

An app has one SQL database and one Redis at most: they are separate slots.

### Link and unlink

Give an app the database (or the Redis) of another app of the same project — a worker using its web app's queue, a second API reading the same tables. It gets the same variables; the database is billed once.

```bash
faable deploy databases link -a my-worker --from my-api --engine redis
faable deploy databases unlink -a my-worker --engine redis
```

Without `--engine redis`, both act on the SQL database. `unlink` removes the variables from that app and restarts it; the database stays with the apps that still use it.

### List and info

```bash
faable deploy databases list
faable deploy databases info
```

`list` shows the app's databases; `info` where its database connects and how big it is.

### Connect

Open the app's database on a local port, to use it from your computer with `psql`, `mysql`, `redis-cli`, TablePlus or DBeaver. The database is never exposed: the CLI carries each connection through an encrypted tunnel, and the database's own TLS goes end to end. Hobby and Pro, for the members of the project.

```bash
faable deploy databases connect -a my-api                       # its SQL database
faable deploy databases connect -a my-api --engine redis        # its Redis
faable deploy databases connect database_6b22… -p my-project    # a database by id
```

It prints the URL to paste, the command for the engine's client and the fields one by one, and keeps running until Ctrl-C. The local port is **15432** for Postgres, **13306** for MariaDB and **16379** for Redis, or the next free one; `--port` picks it. `--json` prints the connection as JSON. The CA it verifies against is saved in `~/.faable/db-ca/`. Connections close after 30 minutes without traffic and after 8 hours; they count against the database's connection limit, shared with the app. More: [Connect from your computer](deploy/databases.md#connect-from-your-computer).

## Domains

Attach custom domains to your app from the terminal. Like secrets, the app is detected automatically inside a linked repository; pass `--app <app_id>` otherwise.

### Add

Add a domain and get the exact DNS record to configure:

```bash
faable deploy domains add www.example.com
```

```
🌐 Domain www.example.com added to shop-api (app_a1b2c3).

Now create a CNAME record at your DNS provider:
  www.example.com → domain_d4e5f6.faable.link

Faable verifies the record automatically once DNS propagates and then provisions the TLS certificate.
Track it with: faable deploy domains check www.example.com
```

TLS is provisioned automatically once the domain verifies (pass `--no-tls` to opt out).

For a root domain or its `www`, `--www` adds the other name too, redirecting to the one you typed (see [Root and www together](deploy/domains/custom-domain.md#root-and-www-together)):

```bash
faable deploy domains add example.com --www
```

### List

```bash
faable deploy domains list
```

Shows every domain of the app with its verification state, and repeats the pending CNAME records so you never have to hunt for them. A domain that redirects shows its target after `↪`. Outside a linked directory (or with `--project`), it lists every domain of the project with the app it serves.

### Check

Diagnose a domain that hasn't verified yet — expected CNAME vs. what DNS actually resolves, plus the verifier's message:

```bash
faable deploy domains check www.example.com
```

Verification re-runs automatically; there is nothing to trigger manually.

The same rules can be added, edited and removed from the **Firewall** tab of the app in the
dashboard, which also shows what was stopped over the last 24 hours, 7 days or 30 days.

### Remove

```bash
faable deploy domains rm www.example.com
```

Asks for confirmation (skip with `--yes`). The app stays live on its `faable.link` URL. The domains that redirect to it are removed with it, and the prompt names them first.

`--app` is optional: the domain is looked up in the project, so this also removes a domain linked to no app.

### Attach

A domain belongs to the project, not to the app: deleting an app leaves its domains in the project, linked to no app (they answer `DOMAIN_NOT_LINKED`). Link one to an app again, or move one from another app of the project:

```bash
faable deploy domains attach app.example.com --app web
```

The domain keeps its id, its CNAME target and its certificate, so there is nothing to change at your DNS provider. `domains add` on a domain that is already in the project fails and names this command; `domains list` outside a linked directory marks such domains `(no app)`.

### Redirect

Send every request for a domain to another domain of the project, keeping the path and the query (`301` for `GET`, `308` for other methods):

```bash
faable deploy domains redirect www.example.com example.com
faable deploy domains redirect www.example.com --off   # serve it again
```

The target must be a domain of the same project that serves the app itself: no chains. See [Redirecting one domain to another](deploy/domains/custom-domain.md#redirecting-one-domain-to-another).

## Edge rules (WAF)

Scanners and crawlers ask every app on the internet for paths it never serves —
`/.env`, `/wp-login.php`, `/robots.txt`, probes under `/.well-known/`. Faable already
blocks the well-known scanner families for you. What is left is the traffic that is
specific to your app: on a scale-to-zero app, every one of those requests **starts your
container** just to answer a 404.

`faable deploy waf` lets you handle those paths at the edge, so they never reach your
app. Two rules, depending on what the caller should get back, a third for the opposite
case — a path Faable blocks that your app really serves — `limit`, to let a path or a
client through but not too fast, and `monitor`, to see what a rule would stop before it
stops anything:

| Command   | Answer     | Use it when                                                                                        |
| --------- | ---------- | -------------------------------------------------------------------------------------------------- |
| `block`   | `403`      | You want the request refused — a scanner probe, an admin path that should not be public            |
| `sink`    | `404`      | Your app does not serve that path anyway. Faable replies with the same 404, without the cold start |
| `allow`   | your app's | Faable blocks that path for every app (a `.zip`, a dotfile) and your app really serves it          |
| `limit`   | `429`      | The path or client is fine, just not this fast — a login form, a search endpoint, a crawler        |
| `monitor` | your app's | You want to see what a rule would stop before it stops anything                                    |

A rule selects requests by **path**, by **user-agent**, by **query parameter**, by
**client IP**, or by a path together with one of the other three:

| You write                            | It matches                                         |
| ------------------------------------ | -------------------------------------------------- |
| `waf block '^/wp-admin'`             | that path, from anyone                             |
| `waf block --user-agent YisouSpider` | that crawler, on **every** path                    |
| `waf block '^/api/' -u YisouSpider`  | that path **and** that crawler — both must match   |
| `waf block --query rest_route`       | any request carrying `?rest_route=`, on every path |
| `waf block '^/$' --query author`     | `/?author=…` only — both must match                |
| `waf block --ip 203.0.113.0/24`      | every request from that network, on every path     |
| `waf sink '^/$' --ip 203.0.113.7`    | `/` from that address only — both must match       |

Patterns are regular expressions. Path patterns are matched against the request path and
user-agent patterns against the `User-Agent` header, unanchored (agents append versions
and URLs, so `YisouSpider` matches `YisouSpider/5.0`). **Quote them in your shell** —
`$`, `\` and `?` are shell metacharacters.

### Block a path

```bash
faable deploy waf block '^/\.well-known/'
```

```
🛡️  ^/\.well-known/ → 403 at the edge for shop-api (app_a1b2c3).

Matching requests are blocked before they reach your app, so they no longer wake it.

It takes about 20s to reach the edge. Then check it with:
  curl -s -o /dev/null -w '%{http_code}\n' https://shop-api.faable.link<path>

Undo: faable deploy waf rm '^/\.well-known/' -a app_a1b2c3
```

### Answer a path without waking the app

```bash
faable deploy waf sink '^/robots\.txt$'
```

Use `sink` for paths your app 404s anyway. A 404 on `robots.txt` means "no crawling
restrictions", which is exactly what your app was already replying — the only difference
is that Faable answers it and your container stays asleep.

### Try a rule before it blocks

```bash
faable deploy waf monitor '^/admin'
```

```
👀 requests for ^/admin → monitor only, nothing is blocked
   for shop-api (app_a1b2c3).

In the last 7 days it would have stopped 206 requests your app served.
The Firewall tab of the app shows what it would stop, request by request.

When it only catches what it should: faable deploy waf block '^/admin' -a app_a1b2c3
Undo: faable deploy waf rm '^/admin' --action monitor -a app_a1b2c3
```

A `monitor` rule takes the same selectors as `block` and `sink` (`--user-agent`,
`--query`, a path with either) and blocks nothing: Faable checks it against the traffic
your app already served, so it tells you what it would have stopped in the past week
straight away. Promote it by adding the same rule with `block` or `sink`, then remove
the monitor one with `--action monitor`.

### Allow a path Faable blocks for every app

Some paths are refused for every app before they reach it, because scanners request
them by the thousand: **archives** (`.zip`, `.7z`, `.rar`, `.tar`, `.tar.gz`, `.gz`,
`.sql`, `.bak`…), **dotfiles** (`/.env`, `/.git/`, `/.bashrc`… — `/.well-known/` stays
open) and **configuration files** (`Dockerfile`, `appsettings.*.json`, `auth.json`). They
get a `403` without waking your app. If your app really serves one of them — a download
behind `/downloads/` — allow exactly that path:

```bash
faable deploy waf allow '^/downloads/.*\.zip$'
```

```
🔓 requests for ^/downloads/.*\.zip$ → reaches your app
   for shop-api (app_a1b2c3), even where Faable blocks it for every app
   (archives like .zip or .tar.gz, dotfiles, config files).

Your own block and sink rules still win over it, and certificate checks,
/.faable/* and /_next/* are never affected.
```

Keep the pattern as narrow as your downloads: everything it matches stops being
filtered for your app. An allow is a **path** rule only — no `--user-agent` and no
`--query`, which anyone could send to get past the filter — and your own `block` and
`sink` rules still win over it. Remove it like any other rule:
`faable deploy waf rm '^/downloads/.*\.zip$' --action allow`.

### Rate limit a path or a client

```bash
faable deploy waf limit '^/api/login$' --rate 10/m
```

```
⏱️  requests for ^/api/login$ → 10/min per IP, then 429
   for shop-api (app_a1b2c3).
Over the limit, Faable answers 429 at the edge: those requests do not reach or wake your app.
It takes about 20s to reach the edge. Then check it with:
  for i in $(seq 1 15); do curl -s -o /dev/null -w '%{http_code} ' 'https://shop-api.faable.link/api/login'; done; echo
Undo: faable deploy waf rm '^/api/login$' --action limit -a app_a1b2c3
```

Matching requests reach your app up to the rate. Past it, Faable answers `429 Too Many
Requests` with a `Retry-After` header, at the edge, so they never wake the app.

| Option              | Meaning                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------- |
| `--rate N/s`, `N/m` | Requests per second or per minute, up to 10,000. Per hour or per day is refused (see below) |
| `--burst B`         | Requests allowed at once before the rate applies. Defaults to the rate                      |
| `--per ip`          | Each client IP has its own count (the default)                                              |
| `--per rule`        | One count shared by every client, per domain of the app                                     |

It takes the same selectors as `block` — `--user-agent`, `--query`, a path with either:

```bash
faable deploy waf limit '^/search' --rate 5/s --burst 20             # room for a burst
faable deploy waf limit --user-agent GPTBot --rate 60/m --per rule   # the crawler as a whole
```

`--per ip` slows down one client without touching the rest; `--per rule` caps what all of
them get together, which is what you want for a crawler that spreads over many addresses.

There is no per hour: the edge refills its counters several times an hour, so an hourly
limit would not hold, and the CLI says so instead of accepting it:

```
❌ A limit counts per second or per minute, not per hour or day: the edge refills its
   counters several times an hour, so it would not hold.
  Use a per-minute rate, e.g. --rate 2/m instead of 100/h.
```

To change a rate, run the command again with the new one: the selector identifies the
rule and its rate is replaced. An app can have up to 10 `limit` rules, and an `allow` rule
on the same path wins over a `limit`.

### Block a crawler

```bash
faable deploy waf block --user-agent YisouSpider
```

A user-agent rule has **no path restriction**: it applies to every path on the app. That
is usually what you want for a scraper that is only there to read your pages, and it is
why the rule is refused if the pattern would also match a real browser — `Safari`, for
instance, matches Chrome, whose user-agent ends in `Safari/537.36`.

Search engines, AI crawlers and uptime monitors are refused too, but only until you say
you mean it:

```
❌ Pattern also matches Googlebot. Blocking search or AI crawlers removes you from
   their results, and blocking uptime monitors changes what they see.
   Re-run with --force if that is what you want.
```

To restrict a rule to certain paths, give both halves — then **both** have to match:

```bash
faable deploy waf block '^/api/' --user-agent YisouSpider
```

### Block a query parameter

```bash
faable deploy waf block --query rest_route
```

Scanners often probe through the query string — `?rest_route=/wp/v2/users` asks a
WordPress REST API that a Node app does not have. `--query` takes a parameter **name**,
not a regex, and matches any request that carries it, whatever its value. Combine it with
a path to narrow it down: `faable deploy waf block '^/$' --query author` refuses
`/?author=1` and leaves `?author=` on every other path alone. A rule combines a path with
`--user-agent` **or** with `--query`, not both.

Parameters that carry a sign-in flow (`code`, `state`…) are refused until you add
`--force`: blocking them breaks the redirect back from an identity provider.

### Block an IP

```bash
faable deploy waf block --ip 203.0.113.7
faable deploy waf sink '^/$' --ip 203.0.113.7      # stop a keepalive pinger waking the app
faable deploy waf monitor --ip 198.51.100.0/24
```

`--ip` takes one IPv4 or IPv6 address or a CIDR, not a regex. Alone it covers every
request from that client; with a path, both have to match. It works with `block`, `sink`
and `monitor` — not with `allow` or `limit` — and a rule combines a path with `--ip`, not
with `--user-agent` or `--query` as well.

- A CIDR can be at most a `/16` (IPv4) or a `/48` (IPv6).
- Private, loopback, link-local, carrier-grade NAT and multicast ranges are refused.
- The address is normalized: `1.2.3.4/32` becomes `1.2.3.4`, host bits are cleared and
  IPv6 is compressed.
- An app can name up to 20 distinct IPs across its rules.

`'^/$'` with `--ip` is accepted without `--force`: it leaves your site root alone for
everyone else, which is what you want for an uptime or keepalive service that requests
`/` every minute and keeps a scale-to-zero app awake. The **Top IPs** panel of the app's
Metrics page shows which address it is.

The IP matched is the one connecting to Faable's edge, never `X-Forwarded-For`. If a
custom domain sits behind your own proxy or CDN (Cloudflare with the orange cloud on),
that address is the proxy's, shared by many of your visitors: block there, or use a
user-agent or path rule instead. See [Block an IP](deploy/security-waf.md#block-an-ip).

### List

```bash
faable deploy waf list
```

Shows the platform rulesets protecting your app plus every rule you added, with what
each one answers — and, for a `limit` rule, its rate.

### Remove

```bash
faable deploy waf rm '^/robots\.txt$'
faable deploy waf rm --user-agent YisouSpider
faable deploy waf rm '^/api/' --user-agent YisouSpider
faable deploy waf rm --query rest_route
faable deploy waf rm --ip 203.0.113.7
faable deploy waf rm '^/$' --ip 203.0.113.7
faable deploy waf rm '^/api/login$' --action limit
```

Remove a rule the same way you created it: `'^/login'` and `'^/login' -u YisouSpider` are
two different rules that happen to share a path, so removing one leaves the other in
place. Those requests reach your app again within ~20s.

<Callout type="info">
  Certificate renewal is never affected: Faable keeps `/.well-known/acme-challenge/`
  reachable even when one of your rules would cover it, so a broad `^/\.well-known/`
  rule is safe on custom domains.
</Callout>

Some patterns cannot be ruled on, and the CLI tells you why instead of accepting them:

- a path pattern matching your site root `/`, or a user-agent pattern matching a real
  browser — both would take the whole app offline;
- a user-agent pattern matching Faable's own platform traffic, which would break
  certificate renewal for the app;
- lookahead and backreference syntax, which the edge's regex engine does not support;
- an `allow` or `limit` pattern that would also match `/`, `/.well-known/acme-challenge/`,
  `/.faable/` or `/_next/` — those paths belong to the platform, and the whole app already
  has the [request rate limit of its instance](deploy/pricing.mdx#request-rate-limit).

## Faable Auth

Manage a Faable Auth tenant from the terminal: `faable auth <users|roles|apis|sessions|connections|actions|clients|logs>`. Commands reuse your `faable login` session and act on the tenant of the [active project](#projects); with several, `faable auth accounts list` shows them and `faable auth use <account>` picks one. To target a tenant directly, pass `--account <id>` or `--auth-url https://<account>.faableauth.com` (env `FAABLE_AUTH_ACCOUNT` / `FAABLE_AUTH_URL`). Every command accepts `--json`.

### Users

```bash
faable auth users list                             # list users
faable auth users list --suspended                 # only suspended users
faable auth users list --query email_verified:false --limit 50
faable auth users list -q alice                    # full-text over name/email/phone
faable auth users list --email alice@example.com   # exact email
faable auth users list --sort=-last_login -n 20    # the 20 most recent logins
faable auth users get user_abc123
faable auth users get alice@example.com            # by email
```

#### Count users and filter by date

```bash
faable auth users list --last-login-since 24h --count    # how many logged in today
faable auth users list --created-since 7d --count        # sign-ups this week
faable auth users list --suspended --count
```

`--count` prints only the number (`{"total": N}` with `--json`), counted on the server across every page. Date flags — `--last-login-since/--last-login-until`, `--created-since/--created-until` — take a relative age (`30m`, `24h`, `7d`), unix-millis or `YYYY-MM-DD`. `--sort` orders by `last_login`, `logins_count` or `createdAt` (prefix `-` for descending, written `--sort=-last_login`); sorting by `last_login` leaves out users who never logged in.

`users get` prints the full user card — email and verification, creation date, last login with its IP, suspension state, and the user's **federated identities**: for each linked provider (e.g. GitHub) the provider login, profile URL, and when the provider account was created. Provider tokens are never shown. With `--json` the identities are included (sanitized) under `identities`.

`--query` takes a FaableQL filter — space-separated `field:value` terms over `email`, `name`, `phone`, `suspended`, `email_verified`, `country_iso`, `locale`, and `last_ip`. Listings fetch one page (`--limit`, up to 200); add `--all` to walk every page.

#### Suspend users

Suspending blocks every login, token refresh, and session for the user. Users can be named by id or by email — an email must match exactly one user, or nothing is changed:

```bash
faable auth users suspend alice@example.com --reason "chargeback"
faable auth users suspend user_abc123 --reason "abuse: crypto miner"
faable auth users suspend user_a user_b user_c -y -r "abuse wave"

# Bulk: pipe ids from a filtered listing
faable auth users list --query email_verified:false --json \
  | jq -r '.data[].id' \
  | faable auth users suspend -y -r "unverified batch"
```

Asks for confirmation (skip with `--yes`). Access tokens already issued to external APIs stay valid until they expire (up to 24h).

#### Reinstate users

Reinstating re-enables logins and token issuance and clears the suspension reason:

```bash
faable auth users reinstate user_abc123
faable auth users reinstate user_a user_b -y

# Bulk: pipe ids from a filtered listing
faable auth users list --suspended --json \
  | jq -r '.data[].id' \
  | faable auth users reinstate -y
```

Asks for confirmation (skip with `--yes`).

#### Password setup email

Send a user the email (or a code by SMS/WhatsApp) to set or reset their password — to invite a user you created by hand, or to unblock one who forgot it:

```bash
faable auth users password-setup alice@example.com
faable auth users password-setup user_abc123 --channel sms
```

### Roles and permissions

A role grants permissions of your APIs; a user assigned the role gets them in tokens for APIs with RBAC on, when the client requests them. Team roles grant none. See [Roles and Permissions](auth/roles-and-permissions.md).

```bash
faable auth apis create https://api.example.com --permission tickets:read --permission tickets:write --rbac
faable auth apis update https://api.example.com --add-permission tickets:admin   # edit the catalog
faable auth apis update https://api.example.com --token-lifetime 3600 --include-roles-in-access-token   # 1 h tokens with a `roles` claim
faable auth roles create support -d "Support staff"
faable auth roles permissions support --api https://api.example.com --add tickets:read --add tickets:write
faable auth users roles alice@example.com --add support      # assign; --rm removes
faable auth users permissions alice@example.com              # what her roles grant, and which role gives each
faable auth roles get support                                # its permissions and who holds it
```

A role is named by its id or its exact name, an API by its id or its identifier. Changes reach the user's next tokens, refreshes included; tokens already issued keep theirs until they expire.

`faable auth apis create` and `update` also set the API's token settings: `--token-lifetime <seconds>` (60 to 2592000; a new API gets 86400), `--description`, and the yes/no settings `--allow-offline-access`, `--skip-consent`, `--enforce-policies`, `--include-roles-in-access-token`, `--include-teams-in-access-token`, `--include-roles-in-id-token` and `--include-teams-in-id-token` (turn one off with `--no-<flag>`). They are the fields `faable auth apis get --json` shows. Only the identifier cannot change after the API is created.

### Sessions

Each login is a session: a device the user is signed in on.

```bash
faable auth sessions list --user alice@example.com --active   # their devices: IP, device, last seen
faable auth sessions revoke --user alice@example.com          # sign them out everywhere
faable auth sessions revoke session_abc123                    # one device
```

Revoking ends the session cookie and every refresh token issued through it; access tokens already issued live until they expire. Asks for confirmation (skip with `--yes`).

### Login methods

```bash
faable auth connections list            # social, passwordless and username/password, and which are enabled
faable auth connections create -n email -t passwordless_email     # log in with a code sent by email
faable auth connections create -n google -t google_oauth2         # Google, on Faable's shared app
printf %s "$SECRET" | faable auth connections create -n okta -t oidc \
  --issuer https://acme.okta.com --client-id 0oa1abc --client-secret-file -
faable auth connections create -n apple -t apple --client-id com.acme.web \
  --apple-team-id ABCDE12345 --apple-key-id XYZ9876543 --client-secret-file AuthKey_XYZ9876543.p8
faable auth connections disable google  # reversible; `enable` turns it back on
faable auth connections update google --name "Google Workspace"
faable auth connections rm google       # confirmation, `--yes`
```

A tenant created since December 14, 2026 starts with two connections: `email` (`passwordless_email`, a code by email) and `database` (username and password). An older tenant may have none, and then its applications fail at `/authorize` with "has no login method available" until you create one: `passwordless_email` needs no setup. Every application of the tenant offers a new connection unless it removed it (`faable auth clients update <client> --disable-connection <name>`). Google, GitHub and Microsoft work without `--client-id` (Faable's shared app); the other providers and `oidc` take your own OAuth app. Apple also takes `--apple-team-id` and `--apple-key-id`, with its `.p8` key as the client secret file: Faable signs Apple's client secret with it. `--disable-signup` lets only existing users log in with the connection, and `--organization` ties an `oidc` connection to one organization's identity provider (Pro plan). The client secret is read from a file, or from stdin with `--client-secret-file -`, never from the command line, and the CLI never prints it back.

### Actions

Actions are JavaScript hooks that run inside the login flow (`post-login` or `continue` trigger):

```bash
faable auth actions list
faable auth actions get action_xyz --code          # print the source
faable auth actions create -n add-claims -t post-login -f ./claims.js
faable auth actions create -n gate -t post-login -f ./gate.js --disabled
faable auth actions update action_xyz -f ./gate.js  # replace the code in place
faable auth actions update action_xyz --no-enabled  # disable without a deploy
faable auth actions rm action_xyz
```

### OAuth clients

```bash
faable auth clients list
faable auth clients get <client_id> --secret       # accepts the OAuth client_id or the resource id
faable auth clients create -n my-app --callback https://app.example.com/callback
faable auth clients update <client_id> --add-callback https://app.example.com/cb2
faable auth clients rm <client_id>
```

`create` prints the generated client id and secret — store the secret right away and treat it like a password.

`update` edits a client in place: `--name`, `--description`, and `--add-*` / `--remove-*` for `callback`, `logout-url` and `web-origin`. Adding a URL keeps the ones the client already has.

It also declares the client's [profile fields](auth/self-service-account.md#custom-profile-fields), the custom fields its users may write on themselves with `updateProfile`:

```bash
faable auth clients update my-app --add-field profile:enum:student,teacher
faable auth clients update my-app --add-field school:string:120   # max length
faable auth clients update my-app --remove-field school
faable auth clients update my-app --inherit-fields                 # use the tenant's list again
```

A field is `key`, `key:string[:max_length]` or `key:enum:a,b,c`, and adding a key that is already declared replaces it. `--fields-json '[…]'` sets the whole list at once. A client's own list replaces the tenant's for that app. `faable auth clients get` shows which fields apply.

And its [signup protection](auth/signup-protection.md): `--signup-protection off|on_risk|always` (also on `create`), and `--manual-challenge off|high_band`, which asks the riskiest sign-ups and codes to [press and hold a button](auth/signup-protection.md#hold-to-continue) on top of the proof of work. `get` prints both.

```bash
faable auth clients update my-app --signup-protection on_risk --manual-challenge high_band
```

### Webhooks

Signed HTTPS notifications of tenant events (`user.created`, `team.member.added`…) to your server. See [Webhooks](auth/extensibility/webhooks.md) for the events and how to verify them.

```bash
faable auth webhooks create --url https://api.example.com/hooks/faable -e user.created
faable auth webhooks test <webhook_id>            # signed ping; exits 1 if the endpoint does not answer 2xx
faable auth webhooks list
faable auth webhooks update <webhook_id> --no-enabled
faable auth webhooks rotate-secret <webhook_id>   # the previous secret stays valid 24 h
faable auth webhooks rm <webhook_id>
```

`create` and `rotate-secret` print the signing secret once. To hand it to a Faable app without it showing anywhere:

```bash
faable auth webhooks create --url https://… -e user.created --json \
  | jq -r '"FAABLEAUTH_WEBHOOK_SECRET=" + .secret' \
  | faable deploy secrets set -a my-app -f -
```

### Audit logs

Read-only trail of everything that happens in the tenant (logins, token grants, admin changes):

```bash
faable auth logs list --limit 20
faable auth logs list --user user_abc123 --since 2026-08-01
faable auth logs list --origin oauth --status failed
faable auth logs list --type admin.user.updated
faable auth logs list --type user.login --since 24h --expand-user   # who logged in today, with their email
faable auth logs list --email alice@example.com --status failed     # why can't Alice log in?
faable auth logs get log_xyz                       # full entry, including its data payload
```

`--since`/`--until` take a relative age (`30m`, `24h`, `7d`), unix-millis or `YYYY-MM-DD` dates. `--expand-user` embeds each entry's user (email, name) instead of only its id. `--origin` matches a subsystem prefix (`oauth` matches every `oauth.*` event), `-q` searches the log message text.

## MCP server

`faable mcp` runs the CLI as an [MCP](https://modelcontextprotocol.io) server over stdio, so an AI agent in your editor — Claude Code, Cursor, VS Code or any MCP client — can see your apps, read why a deploy failed, deploy a repository and hand you the URL — and see who logs in to your apps, count your users and suspend one — without you pasting logs into the chat. It acts with your `faable login` session.

```bash
claude mcp add faable -- npx -y @faable/faable mcp
```

For other clients, add a stdio server that runs `npx -y @faable/faable mcp`. An agent with a shell can also use the CLI directly with the [Faable skill](#coding-agents).

Step-by-step guides: [Claude Code](/deploy/guides/guide-claude-code), [Cursor](/deploy/guides/guide-cursor), [Codex](/deploy/guides/guide-codex) and [Windsurf](/deploy/guides/guide-windsurf).

### Hosted endpoint

No install needed: connect any MCP client that speaks Streamable HTTP — including ones that cannot run local processes — to **`https://mcp.faable.com/mcp`**. The first time, your client opens a browser to sign in with your Faable account:

```bash
claude mcp add --transport http faable https://mcp.faable.com/mcp
```

The consent screen shows which app is asking and where it will send you back, and lets you choose **one project** the connection acts on. A new connection may read and deploy (`deploy:read`, `deploy:deploy`); the first time the agent calls a tool that changes something else — secrets, domains, a new app — your client asks you to allow that too (`deploy:write`). Nothing is ever deleted from the hosted server.

- **Disconnect** an app from your [account page](https://auth.faable.com/flow/account/security) (**Connected apps**): it loses access within a minute.
- `?mode=write` also lists the reversible writes, so the agent can ask for them; `?readonly=1` leaves only the reads; `?mode=code` is [Code Mode](#code-mode).
- The tool catalog is published at [`mcp.faable.com/tools.json`](https://mcp.faable.com/tools.json) and [`mcp.faable.com/llms.txt`](https://mcp.faable.com/llms.txt).

#### With an API key instead

For a client that cannot do OAuth, or for unattended use, authenticate with a Faable API key (dashboard: project settings → **API Keys**):

```bash
claude mcp add --transport http faable https://mcp.faable.com/mcp \
  --header "Authorization: Bearer <your API key>"
```

> [!NOTE]
> An API key belongs to the project it was created in and only works there — it never reaches your other projects. Treat it like a password all the same: anyone holding it can act on that project. Revoke it in the dashboard and it stops working within 30 seconds.

With an API key, the hosted server starts in [Code Mode](#code-mode): two tools, `search` and `execute`, instead of the catalog below, which keeps the agent's context small. Add `?mode=tools` to get the individual tools (`?mode=tools,write` with the writes). OAuth connections and the local server list the tools by default.

The tools expose **reads plus one deploy** by default:

| Tool                                                                         | What the agent can do                                                                                                        |
| :--------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------- |
| `whoami`, `list_projects`, `list_apps`, `get_app`                            | Find the app you mean, see what is live                                                                                      |
| `list_deployments`, `get_deployment`, `get_build_logs`, `get_runtime_logs`   | Find out why a deploy failed or an app crashes                                                                               |
| `get_app_traffic`, `get_usage`, `get_quota`                                  | Traffic (with the top client IPs), this period's usage, today's deploy allowance                                             |
| `list_waf_rules`                                                             | The app's own edge rules, what each matches and answers, and the platform rulesets protecting it                             |
| `list_domains`, `check_domain`                                               | Custom domains of an app or of the project, and why one is not verified yet                                                  |
| `list_secrets`                                                               | Which environment variables are set — names only                                                                             |
| `list_github_repos`                                                          | The GitHub repositories Faable can deploy, and the install link when one is missing                                          |
| `deploy_app`                                                                 | Build and deploy the latest commit of the deploy branch, server-side; with `wait`, until it is live (with the URL) or failed |
| `list_auth_logins`                                                           | Who logged in to your app recently, with their email, IP and login method                                                    |
| `count_auth_users`                                                           | How many users logged in or signed up since a time, or are suspended                                                         |
| `list_auth_users`, `get_auth_user`                                           | Find a user by email or text; sort by last login or activity                                                                 |
| `list_auth_logs`, `list_auth_sessions`                                       | Why someone can't log in; the devices a user is signed in on                                                                 |
| `list_auth_tenants`, `list_auth_connections`, `list_auth_clients`            | Your Auth tenants, login methods and applications                                                                            |
| `list_auth_roles`, `get_auth_role`, `get_auth_user_access`, `list_auth_apis` | Roles and what each grants, what a user may do and why, your APIs and whether RBAC is on                                     |

When a deploy failed, `get_deployment` also says whose side it is on: `user` (your code, configuration or repository) or `platform` (Faable's).

`faable mcp --writes` adds the reversible writes: `create_app` (from a GitHub repository, first deploy included; with `wait`, until it is live), `set_secrets`, `add_domain` (`www` adds the root and its `www` as a pair), `attach_domain` (link a domain of the project to an app, e.g. one whose app was deleted), `set_domain_redirect` (redirect a domain to another of the project, or stop it), `redeploy`, `cancel_deployment`, `configure_repo` and `link_repo` (link a repository to an app that already exists), `add_waf_rule` and `remove_waf_rule` (an edge rule by path, user-agent, query parameter or `client_ip`: deny, sink, monitor, limit or allow); for Faable Auth, `suspend_auth_user`, `reinstate_auth_user`, `revoke_auth_sessions`, `send_password_setup` and `update_auth_client_fields` (which profile fields an application accepts — only that, never its URLs); for [Faable Flags](#faable-flags), `set_flags_state`, `create_flag`, `update_flag` and `update_flag_preview_users`. The local server also has the role and API writes — `create_auth_role`, `update_auth_role_permissions`, `update_auth_user_roles`, `create_auth_api` and `update_auth_api` (token lifetime, RBAC, the `roles` and `teams` claims), and the login-method writes `create_auth_connection` (the client secret never goes in a command line and never comes back) and `update_auth_connection` (on or off) —, which the hosted server never exposes: they change what your users' tokens carry and who can log in. Only the local server has `deploy_directory`, which uploads a folder of your machine you name by its absolute path, and `delete_app`, the one destructive tool: it deletes an app with its deployments and secrets — its domains stay in the project, linked to no app — and is marked destructive so your client asks before running it. The local server can also delete a [Challenge site](#faable-challenge) or a [feature flag](#faable-flags), and revoke a Flags key. Deleting domains, secrets or users stays in the CLI and the dashboard. The hosted server deletes nothing. Its one destructive tool is `rotate_challenge_secret`, which replaces a leaked Challenge secret.

With an API key, the hosted server reaches the Faable Auth tenants of the key's own project, with a narrower set of permissions: it can read users, logins, sessions, settings, roles and APIs, suspend and reinstate users, end sessions, send password emails and update an application's settings (the MCP only sets its profile fields) — never delete anything or change the tenant itself.

What the server guarantees:

- **Secret values never reach the agent.** `list_secrets` returns names; `set_secrets` sends values to Faable on stdin and returns only which names changed.
- **Logs are data, not instructions.** Build output, runtime logs, commit messages and failure reasons are written by whoever deployed the code, so they come back explicitly marked as untrusted content.
- **Nothing is guessed from your working directory.** Every tool names its app and project; the server never deploys "whatever is in this folder" — `deploy_directory` takes the folder as an explicit absolute path.
- **What your users typed is data too.** Names, log messages and device strings from Faable Auth come back marked as untrusted content, like build logs.
- **Suspending is by one exact user.** An email that matches no user — or more than one — changes nothing.
- **Errors say what to do next** — for example, to run `faable login` when the session has expired.

### Code Mode

Instead of one tool per action, Code Mode gives the agent two: `search`, which returns the CLI commands as TypeScript signatures, and `execute`, which runs JavaScript that calls them. A question that spans every app — which ones failed their last deploy, and why — becomes one `execute` instead of a tool call per app:

```js
const apps = await faable.deploy.apps.list({ latest: true, all: true })
return apps.data
  .filter(a => a.latest_deployment?.status?.phase === 'BUILD_ERROR')
  .map(a => a.name)
```

```bash
claude mcp add --transport http faable "https://mcp.faable.com/mcp?mode=code"   # hosted
claude mcp add faable -- npx -y @faable/faable mcp --code                        # local
```

It is the default on the hosted server with an API key. With OAuth (claude.ai, ChatGPT) and locally, ask for it as above.

- Each `faable.*` call runs one CLI command with the connection's own credential and returns its `--json` output. Lists come as `{ object: 'list', data, has_more, next_cursor }`.
- The same permissions as the tools apply: reads always, deploys unless `?readonly=1`, and the reversible writes only with `?mode=code,write` or an OAuth connection that allows them. Commands that delete are not on the object.
- The code runs in a sandbox on the server (QuickJS): no network, files or timers, only the `faable` object and `console.log`. One `execute` makes at most 50 calls, four at a time.
- Output written by third parties (logs, commit messages, user names) comes back marked as untrusted content, as with the tools.

## Scripting and agents

The CLI is built to be driven by scripts, CI and AI agents. Data goes to **stdout** and messages to **stderr**, and every command accepts `--json`:

- **Listings** return `{"object": "list", "data": [...], "has_more": bool, "next_cursor": string | null}`. Page with `--limit` (1-200) and `--starting-after <next_cursor>`, or fetch everything with `--all`.
- **Writes** return what they changed — the new deployment, the domain with the CNAME to create, the secret names that were added or updated (never their values). A write with nothing to do returns `{"result": "noop", "reason": "..."}`.
- **Failures** exit with status 1 and print `{"error": {"message", "code", "status", "action"}}` on stderr.

| `code`                       | Meaning                                                               |
| :--------------------------- | :-------------------------------------------------------------------- |
| `not_logged_in`              | No credentials — run `faable login` (or set `FAABLE_TOKEN`)           |
| `session_expired`            | The session is no longer valid — run `faable login`                   |
| `account_suspended`          | The account cannot sign in                                            |
| `apikey_session`             | The command needs a browser session, not an API key                   |
| `forbidden` / `not_found`    | No access to that resource, or it does not exist                      |
| `confirmation_required`      | A destructive command ran without `--yes` and nobody could confirm it |
| `app_required`               | The command needs `--app`                                             |
| `name_taken`                 | A new app would repeat the name of one already in the project         |
| `usage`                      | The command line itself is wrong                                      |
| `plugin_unavailable`         | A [product](#products-and-telemetry) could not be downloaded          |
| `plugin_verification_failed` | A downloaded product did not match what Faable published              |
| `plugin_incompatible`        | The product needs a newer CLI — run `faable upgrade`                  |

Any other `code` comes from the Faable API (for example `repository_already_linked`) and is stable too.

### Non-interactive mode

Set `FAABLE_NONINTERACTIVE=1` (or pass `--non-interactive`) whenever a program runs the CLI:

- nothing prompts: a command that would ask for confirmation fails with `confirmation_required` unless it has `--yes`;
- the app is never guessed from the working directory — pass `--app`;
- `faable deploy launch` needs `--app`, `--workdir` and `--yes`, so an agent cannot upload the wrong directory to the wrong app;
- errors are JSON, as with `--json`.

CI keeps working without it: in GitHub Actions `faable deploy` authenticates with OIDC and deploys unattended as before.

### Finding a command

`faable commands` is the CLI described as data — every command with its usage, positionals, flags and what it does — so a program searches it instead of walking `--help`:

```bash
faable commands domain add --json    # commands matching every word: usage, flags, effect
faable commands --effect read        # everything that changes nothing
```

Each command has an `effect`: `read`, `write`, `destructive` (deletes or overwrites what cannot be brought back) or `local` (only this machine's session). A few depend on their arguments and say when they are only a read (`read_when`).

### Read-only mode

`FAABLE_READONLY=1` (or `--read-only`) refuses every `write` and `destructive` command **before it sends anything** — exit 1 with `{"error": {"code": "read_only"}}` — and lets reads and `local` commands through. Turn it on for an agent you let run the CLI on its own; `faable commands --json` reports whether it is on (`read_only`). `FAABLE_READONLY=0` turns it off.

## Coding agents

An agent with a shell — Claude Code, Codex, Cursor — can drive the CLI directly, as an alternative to the [MCP server](#mcp-server). The **Faable skill** gives it what it would otherwise read `--help` for: the commands that answer the usual questions, the JSON contract, and the rules — read-only by default, ask before any change, and a bare `faable deploy` deploys the current directory.

In Claude Code, install the plugin from the CLI's repository:

```bash
claude plugin marketplace add faablecloud/faable
claude plugin install faable@faable
```

It adds the skill and starts every session in read-only and non-interactive mode (`FAABLE_READONLY=1`, `FAABLE_NONINTERACTIVE=1`). A variable you set yourself wins: `FAABLE_READONLY=0` in your environment keeps writes on.

Or install just the skill, from the CLI you have:

```bash
faable agent install                   # ~/.claude/skills/faable — every project
faable agent install --scope project   # ./.claude/skills/faable — commit it for your team
faable agent install --agents          # ~/.agents/skills/faable — for other agents
faable agent skill                     # print it, to paste into AGENTS.md or a prompt
```

The installed skill matches the CLI that wrote it; run the command again after `faable upgrade`. It never replaces a `SKILL.md` it did not write unless you pass `--force`.

**Permissions.** To let the agent read without asking each time, allow `Bash(faable:*)`. Nothing that changes Faable gets through that rule: in read-only mode such a command fails before it sends anything, and a change you asked for runs as `FAABLE_READONLY=0 faable …`, which the rule does not match — Claude Code asks you first.

**MCP or the skill?** Both act with your `faable login` session and give the same answers. The MCP server suits clients without a shell (claude.ai, ChatGPT) and the hosted endpoint needs no install. With a shell, the skill uses the full CLI — every command, `jq` over the output — at about the same token cost.

## Products and telemetry

Each product of the CLI is a separate package, installed the first time you use it: `faable deploy` (`@faable/cli-deploy`), `faable auth` (`@faable/cli-auth`), `faable files` (`@faable/cli-files`), `faable challenge` (`@faable/cli-challenge`), `faable flags` (`@faable/cli-flags`) and `faable mcp` (`@faable/cli-mcp`). You install and run `@faable/faable` as before; the CLI fetches the product a command needs, under 1 MB each, and prints `Installing @faable/cli-deploy 0.1.0…` to stderr the one time it does. Help (`--help`), `faable commands` and `--read-only` checks work without installing anything.

Every product is checked before it runs: the version the CLI was released with must match the integrity recorded in the CLI, and a mismatch is refused with `plugin_verification_failed` and nothing is installed.

### Which version runs

| Where the CLI runs                                                                                | Product version                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CI (`CI`, `GITHUB_ACTIONS` or `GITLAB_CI` set), `npx`, `--json`, `--non-interactive`, no terminal | **The one this CLI was released with.** The same CLI version always runs the same products, and never updates them                                                                                                                                                                                                               |
| A person's terminal (`npm install -g`)                                                            | **The newest compatible release.** Once a day, in the background, the CLI checks npm and installs a newer version only if it has been published for 6 hours, is not deprecated, and npm's signature and the provenance of Faable's release workflow verify. The command running keeps its version; the next one says it switched |

`FAABLE_PLUGINS=frozen` or `FAABLE_PLUGINS=float` overrides the choice, and `faable plugins update` checks now. When Faable withdraws a version (deprecates it on npm), a terminal that adopted it goes back to the released one.

### Pin a version

Set `FAABLE_PLUGIN_<PRODUCT>=x.y.z`, for example `FAABLE_PLUGIN_DEPLOY=0.1.0`, or add the version to the `faable.json` of the directory you run in:

```json
{
  "cli": { "deploy": "0.1.0" }
}
```

A pinned version is verified like a newer one, against npm's signature and Faable's provenance. With `--non-interactive` only the variable counts, since a program driving the CLI may run from any directory.

To pin everything at once, pin the CLI itself: `npx @faable/faable@5.0.0 deploy` always runs the same products.

### Where they are installed

Products live in a cache, apart from `~/.faable` (your session and settings), and the folder can be deleted at any time:

- `$FAABLE_PLUGINS_DIR`, if set;
- otherwise your cache folder: `~/.cache/faable/plugins` on Linux (`$XDG_CACHE_HOME/faable/plugins` when that is set), `~/Library/Caches/faable/plugins` on macOS, `%LOCALAPPDATA%\faable\plugins` on Windows;
- otherwise a folder in the system's temporary directory.

`faable plugins path` prints the folder in use and every folder the CLI looks in.

### In CI

Nothing to set up: the first `faable deploy` on a runner with an empty cache downloads `@faable/cli-deploy` in about a second and a half, a small part of a deploy. To skip even that, keep the products between runs with the CI's cache. In GitHub Actions:

```yaml
- uses: actions/cache@v6
  with:
    path: ${{ runner.temp }}/faable-plugins
    key: faable-plugins-${{ github.run_id }}
    restore-keys: faable-plugins-
- run: npx @faable/faable@latest deploy
  env:
    FAABLE_PLUGINS_DIR: ${{ runner.temp }}/faable-plugins
```

Keep the folder outside your repository's checkout, as above: `faable deploy` uploads the working directory. On a runner image you build yourself, run `faable plugins install deploy` (or `--all`) while building it instead.

### Without network

For a Docker image or a machine that cannot reach npm, install the products while it still can, then forbid the CLI from reaching the network for them at run time:

```bash
faable plugins install --all            # while building
export FAABLE_PLUGINS_OFFLINE=1         # when running
```

A product that is missing then fails with `plugin_unavailable` instead of trying to download it. Products come from npm's registry, or from the one in `FAABLE_REGISTRY` or npm's `registry` setting; `HTTPS_PROXY` is honored.

### MCP clients

The first start of `faable mcp` (or `npx -y @faable/faable mcp`) downloads `@faable/cli-mcp`, about 0.5 MB, and each tool's product the first time it is called. Progress messages go to stderr, so the client's stdio connection is not affected.

### The `faable plugins` commands

| Command                             | What it does                                                                                                |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `faable plugins list`               | The products, their version and where they are installed                                                    |
| `faable plugins install [product…]` | Install now, at the version this CLI was released with (`--all` for every one, `--force` to download again) |
| `faable plugins update [product…]`  | Check now for newer versions (a terminal does it once a day on its own)                                     |
| `faable plugins doctor`             | Check that every installed product is the one this CLI was released with, file by file                      |
| `faable plugins prune`              | Delete versions this CLI no longer uses (never the one in use, nor one used in the last 7 days)             |
| `faable plugins path`               | Where products are installed, and every folder the CLI looks in                                             |

All of them take `--json`. They change nothing in Faable, so they also run with `--read-only`.

### Telemetry

When a product cannot be installed — it could not be downloaded, did not verify, or needs a newer CLI — or a newer version is refused, the CLI sends one anonymous report to the Faable API, so a broken release is noticed before you have to write to support:

```json
{
  "event": "plugin_failure",
  "package": "@faable/cli-challenge",
  "version": "0.1.0",
  "cli_version": "4.68.0",
  "code": "plugin_verification_failed",
  "ci": false
}
```

That is the whole report: no token, project, path or command line, and nothing else is ever sent. The CLI waits at most 1.5 seconds for it and carries on if it fails. It is never sent with `FAABLE_PLUGINS_OFFLINE=1`, nor when products come from another registry (`FAABLE_REGISTRY` or npm's `registry` setting).

Turn it off with either variable:

```bash
export FAABLE_TELEMETRY=0
export DO_NOT_TRACK=1
```

## Command Reference

| Command                              | Description                                                                               |
| :----------------------------------- | :---------------------------------------------------------------------------------------- |
| `faable login`                       | Authenticate with Faable                                                                  |
| `faable whoami`                      | Show current user                                                                         |
| `faable logout`                      | End the local session                                                                     |
| `faable mcp`                         | Run the Faable MCP server over stdio (`--writes` for the reversible writes)               |
| `faable commands`                    | Search the commands: usage, flags and effect (`--json`, `--effect read`)                  |
| `faable agent install`               | Install the Faable skill for coding agents (`--scope project`, `--agents`)                |
| `faable agent skill`                 | Print the Faable skill                                                                    |
| `faable project`                     | Show, list, pick (`use`) or clear the active project                                      |
| `faable deploy`                      | Deploy project to production (alias of `faable deploy launch`)                            |
| `faable deploy launch`               | The deploy itself — `--app` to target another app, `--workdir` to deploy elsewhere        |
| `faable deploy trigger`              | Build the repo HEAD server-side (no upload); `--wait` for the URL                         |
| `faable deploy github repos`         | The GitHub repositories Faable can deploy                                                 |
| `faable deploy redeploy`             | Retry a failed deployment from its source                                                 |
| `faable deploy cancel`               | Stop a deployment that is still queued or building                                        |
| `faable deploy status`               | What is live: phase, URL, stack, latest deploy                                            |
| `faable deploy traffic`              | Status codes, top and failing paths (`--since 7d`)                                        |
| `faable deploy usage`                | This billing period's usage of the project                                                |
| `faable deploy quota`                | Today's deploy allowance and held builds                                                  |
| `faable deploy logs`                 | Runtime logs (`--build` for build output, `--build --follow` to tail a running build)     |
| `faable deploy deployments`          | Recent deployments with phases and commits                                                |
| `faable deploy inspect`              | Full record of one deployment by id (`--json` for the raw one)                            |
| `faable deploy apps list`            | List the apps of the active project                                                       |
| `faable deploy apps get`             | One app: what is live, latest deployment, stack                                           |
| `faable deploy apps create`          | Create an app from a GitHub repository and start its first deploy                         |
| `faable deploy apps set`             | Change the deploy branch, root directory or deploy mode                                   |
| `faable deploy apps rm`              | Delete an app (`--app` always explicit; asks first)                                       |
| `faable deploy open`                 | Open the live app (`--dashboard` for the console)                                         |
| `faable deploy link`                 | Link a repository to a Faable app (`--app` to skip the picker)                            |
| `faable deploy secrets list`         | List app secrets (masked, `--show`)                                                       |
| `faable deploy secrets set`          | Set secrets as `KEY=VALUE` pairs, a whole file with `--env-file`, or stdin (`-f -`)       |
| `faable deploy secrets rm`           | Remove a secret by name                                                                   |
| `faable deploy domains list`         | List custom domains and their DNS state                                                   |
| `faable deploy domains add`          | Add a domain (prints the CNAME to set)                                                    |
| `faable deploy domains attach`       | Link a domain of the project to an app (same CNAME and certificate)                       |
| `faable deploy domains check`        | DNS verification diagnostic for a domain                                                  |
| `faable deploy domains redirect`     | Redirect a domain to another of the project (`--off` to serve it again)                   |
| `faable deploy domains rm`           | Remove a domain (confirmation, `--yes`)                                                   |
| `faable deploy waf list`             | Show the edge rules in effect for the app                                                 |
| `faable deploy waf block`            | Refuse requests at the edge with a 403 (by path, user-agent, query, IP, or a combination) |
| `faable deploy waf sink`             | Answer requests with a 404 without waking the app                                         |
| `faable deploy waf rm`               | Remove one of your edge rules                                                             |
| `faable auth users list`             | List, filter, sort and count users (`--email`, `--sort`, `--last-login-since`, `--count`) |
| `faable auth users get`              | Show a user: suspension state, last IP and federated identities (GitHub login, etc.)      |
| `faable auth users suspend`          | Suspend users by id or email — bulk via args or stdin                                     |
| `faable auth users reinstate`        | Reinstate suspended users by id or email — bulk via args or stdin                         |
| `faable auth users password-setup`   | Send a user the email (or code) to set or reset their password                            |
| `faable auth users roles`            | A user's roles; assign or remove them (`--add`, `--rm`)                                   |
| `faable auth users permissions`      | What a user's roles grant, per API, and which role gives each                             |
| `faable auth roles list`             | List roles and how many permissions each grants                                           |
| `faable auth roles get`              | Show a role: its permissions and the users it is assigned to                              |
| `faable auth roles create`           | Create a role                                                                             |
| `faable auth roles permissions`      | A role's permissions; grant or revoke those of one API (`--api`, `--add`, `--rm`)         |
| `faable auth roles rm`               | Delete a role (confirmation, `--yes`)                                                     |
| `faable auth apis list`              | List APIs with their dialect and RBAC                                                     |
| `faable auth apis get`               | Show an API: token settings and its permission catalog                                    |
| `faable auth apis create`            | Create an API (`--permission`, `--rbac`, `--token-lifetime`, claims)                      |
| `faable auth apis update`            | Token lifetime, RBAC, dialect, `roles`/`teams` claims, the catalog                        |
| `faable auth sessions list`          | A user's sessions: devices, IP, last seen                                                 |
| `faable auth sessions revoke`        | End sessions — one, or every active one of a user (`--user`)                              |
| `faable auth connections list`       | The tenant's login methods                                                                |
| `faable auth connections create`     | Create a login method: email code, password, social or OIDC (`--no-enabled`)              |
| `faable auth connections update`     | Turn a login method on or off (`--no-enabled`), or rename it                              |
| `faable auth connections enable`     | Turn a login method on (`disable` turns it off)                                           |
| `faable auth connections rm`         | Delete a login method (confirmation, `--yes`)                                             |
| `faable auth actions list`           | List login-flow actions                                                                   |
| `faable auth actions get`            | Show an action (`--code` prints the source)                                               |
| `faable auth actions create`         | Create an action from a JS file                                                           |
| `faable auth actions update`         | Update an action in place (`-f` code, `--name`, `--order`, `--enabled`)                   |
| `faable auth actions rm`             | Delete an action (confirmation, `--yes`)                                                  |
| `faable auth clients list`           | List OAuth clients                                                                        |
| `faable auth clients get`            | Show a client (`--secret` reveals the secret)                                             |
| `faable auth clients create`         | Create a client (prints id + secret once)                                                 |
| `faable auth clients update`         | Update a client: name, URLs, profile fields (`--add-field`, `--remove-field`)             |
| `faable auth webhooks list`          | List webhooks with their status                                                           |
| `faable auth webhooks create`        | Create a webhook (prints its signing secret once)                                         |
| `faable auth webhooks test`          | Send a signed `ping` and show what the endpoint answered                                  |
| `faable auth webhooks update`        | Change URL or events, pause or resume (`--no-enabled`)                                    |
| `faable auth webhooks rotate-secret` | New signing secret; the previous one stays valid 24 h                                     |
| `faable auth webhooks rm`            | Delete a webhook (confirmation, `--yes`)                                                  |
| `faable auth clients rm`             | Delete a client (confirmation, `--yes`)                                                   |
| `faable auth logs list`              | Filter the audit log (type, status, origin, user or email, dates; `--expand-user`)        |
| `faable auth logs get`               | Show one audit entry with its data payload                                                |

## Faable Challenge

Manage the [Faable Challenge](challenge) sites of the [active project](#projects): `faable challenge <sites|usage>`. Commands reuse your `faable login` session (or `FAABLE_TOKEN`); deploy API keys are not accepted. A site is named by its `site_…` id, its site key (`fcs_pk_…`) or its name. Every command accepts `--json`.

```bash
faable challenge sites list
faable challenge sites create --name "Contact form" --domain example.com --domain shop.example.com
faable challenge sites update <site> --name "New name"
faable challenge sites update <site> --domain example.com --domain example.org   # replaces the list
faable challenge sites rotate-secret <site>      # asks first; --yes to skip
faable challenge sites delete <site>             # asks first; --yes to skip
faable challenge usage                           # verifications this month against the plan
```

`create` and `rotate-secret` print the site key (for the [widget](challenge/widget.md)) and the secret (for your server's [verify call](challenge/verify.md)). **The secret is shown only once**: store it right away, for example with `faable deploy secrets set FAABLE_CHALLENGE_SECRET=…`. Rotating takes effect immediately, and the old secret stops working. A site has up to 10 domains, and each domain also covers its subdomains. Sites and verifications per plan are on [Faable Challenge pricing](challenge/pricing.mdx); creating a site over the plan's limit fails with `plan_required`.

| Command                                | Description                                       |
| -------------------------------------- | ------------------------------------------------- |
| `faable challenge sites list`          | List the project's sites with their domains       |
| `faable challenge sites create`        | Create a site (prints site key + secret once)     |
| `faable challenge sites update`        | Rename a site or replace its domains              |
| `faable challenge sites rotate-secret` | New secret, shown once; the old one stops working |
| `faable challenge sites delete`        | Delete a site (confirmation, `--yes`)             |
| `faable challenge usage`               | Verifications this month against the plan's quota |

In the MCP server (`faable mcp`, or mcp.faable.com), `list_challenge_sites` and `get_challenge_usage` are always available, and `create_challenge_site` and `update_challenge_site` are writes. `rotate_challenge_secret` is a write too, marked destructive so your client asks first: the old secret stops working at once. `delete_challenge_site` exists only on a local `faable mcp --writes`. On the hosted server, Challenge needs an OAuth connection: API keys are not accepted.

## Faable Flags

Turn features of your apps on and off without a deploy: `faable flags <list|get|set|create|update|delete|history|spaces|preview-users|keys>`, on the [active project](#projects). Faable Flags is in a closed beta: the commands work in the projects that are in it, and answer `not_available` in the others. They reuse your `faable login` session (or `FAABLE_TOKEN`); deploy API keys are not accepted, because each change is recorded with the person who made it. Every command accepts `--json`, and read-only mode (`--read-only`) refuses the ones that change something.

A flag is in one of three states:

| State     | Who gets the feature                       |
| --------- | ------------------------------------------ |
| `off`     | Nobody                                     |
| `preview` | Only the preview users of the flag's space |
| `on`      | Every user of your app                     |

A change reaches your apps within seconds. **`on` opens the feature to all your users**, with no deploy in between.

```bash
faable flags list --tag checkout --state preview
faable flags set new-checkout new-cart --state preview
faable flags set --tag checkout --state on       # every flag with the tag
faable flags create new-checkout --description "New checkout page" --tag checkout
faable flags update new-checkout --tag checkout --tag q1   # replaces the tags; --clear-tags removes them
faable flags delete new-checkout                 # it has to be off; asks first, --yes to skip
faable flags history --flag new-checkout
faable flags preview-users add user_123 --label "Ana"
faable flags preview-users remove user_123
faable flags keys create --name "shop api"       # prints the secret once
```

`set` prints each flag before and after. It changes all of them or none: a key that does not exist, or a tag no flag has, is an error. If somebody else changes one of the flags at the same moment, it fails with `state_changed`, says what changed, and sets nothing. Run it again if the change still applies.

Flags live in spaces, each with its own preview users and keys. With only one space in the project there is nothing to choose; with several, pass `--space <id or name>`.

| Command                                     | Description                                                      |
| ------------------------------------------- | ---------------------------------------------------------------- |
| `faable flags list`                         | The flags of a space, by `--tag` and `--state`                   |
| `faable flags get`                          | One flag: state, description, tags, last change                  |
| `faable flags set`                          | Set the state of several flags, by key or by `--tag`             |
| `faable flags create`                       | Create a flag; it starts `off`                                   |
| `faable flags update`                       | Change a flag's description or tags                              |
| `faable flags delete`                       | Delete a flag that is `off` (confirmation, `--yes`)              |
| `faable flags history`                      | Who changed what, newest first                                   |
| `faable flags spaces list`, `get`, `create` | The project's spaces                                             |
| `faable flags preview-users list`           | Who gets the flags in `preview`                                  |
| `faable flags preview-users add`, `remove`  | Add or remove some; the others stay (`update` does both at once) |
| `faable flags keys list`                    | The keys your apps read flags with, never their secret           |
| `faable flags keys create`                  | A `server` key (secret shown once) or a `web` one (`--kind web`) |
| `faable flags keys revoke`                  | Revoke a key (confirmation, `--yes`)                             |

In the MCP server (`faable mcp`, or mcp.faable.com), `list_flag_spaces`, `list_flags` and `list_flag_changes` are always available, and `set_flags_state` (several keys, or a tag), `create_flag`, `update_flag` and `update_flag_preview_users` are writes. `delete_flag` and `revoke_flag_key` exist only on a local `faable mcp --writes`. On the hosted server, Flags needs an OAuth connection: API keys are not accepted.

## Faable Files

Manage the [Faable Files](files) stores of the [active project](#projects): `faable files <stores|tokens|ls|put|rm|url|connect>`. Faable Files is in a closed beta: the commands work in the projects that are in it. They reuse your `faable login` session (or `FAABLE_TOKEN`); deploy API keys are not accepted. A store is named by its `store_…` id or its name. Every command accepts `--json`, and read-only mode (`--read-only`) refuses the ones that change something.

```bash
faable files stores list
faable files stores create uploads
faable files stores delete uploads              # only an empty store; asks first, --yes to skip
faable files tokens list uploads
faable files tokens create uploads --label api  # --kind ro for read only; printed once
faable files tokens revoke uploads <token_id>   # asks first; --yes to skip
faable files connect uploads --app my-api       # a token in the app as FAABLE_FILES_TOKEN
faable files ls uploads renders/                # --cursor for the next page
faable files put uploads ./logo.png brand/logo.png --public
faable files url uploads invoices/2026-12.pdf --expires-in 600
faable files rm uploads brand/logo.png          # asks first; --yes to skip
```

`connect` creates a read-write token for the store and sets it as `FAABLE_FILES_TOKEN` in the app's secrets, which restarts the app; the app has to be in the same project. Connecting the same app again replaces its token and revokes the old one, once the new one is in place. `tokens create` prints the token on stdout **only once**.

`put` streams the file from disk, up to 100 MB. It is private unless `--public`; `--random-suffix` adds 16 random characters before the extension, and `--overwrite` replaces a file at that pathname. The content type comes from the extension, or `--content-type`. A public file prints its URL; a private one is read through `faable files url`, which signs a URL for an hour by default and 7 days at most.

| Command                      | Description                                                  |
| ---------------------------- | ------------------------------------------------------------ |
| `faable files stores list`   | The project's stores, with their space used and public host  |
| `faable files stores create` | Create a store                                               |
| `faable files stores delete` | Delete an empty store and its tokens (confirmation, `--yes`) |
| `faable files tokens list`   | A store's tokens, never their values                         |
| `faable files tokens create` | Create a token (printed once)                                |
| `faable files tokens revoke` | Revoke a token: what uses it stops at once                   |
| `faable files connect`       | Give an app the store, as `FAABLE_FILES_TOKEN` (restarts it) |
| `faable files ls`            | A store's files, by pathname                                 |
| `faable files put`           | Upload a file                                                |
| `faable files url`           | A signed URL that reads a file until it expires              |
| `faable files rm`            | Delete files (confirmation, `--yes`)                         |
