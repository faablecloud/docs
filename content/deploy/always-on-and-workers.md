---
title: Always on and background workers
description: Keep a Faable Deploy app from sleeping with Always on, or run a process with no web server — a queue consumer, a gateway bot, a poller — as a background worker that never sleeps. Set up from the dashboard, on Hobby and Pro.
---

# Always on and background workers

An app on Faable Deploy sleeps when no HTTP request has reached it for a while — **30 minutes on Free, 2 hours on Hobby and Pro** — and wakes on the next request. That is ideal for most web apps, and wrong for two kinds of work:

- an app that must answer **instantly, every time**, even the first request after a quiet night: use **[Always on](#always-on)**;
- a process that **receives no HTTP at all** — a queue consumer, a Discord or Telegram bot on a persistent connection, a poller, an in-process scheduler: run it as a **[worker](#workers)**.

Both are available on the **Hobby and Pro** plans: Always on from the app's **Options** tab, workers from the **Runs as** row of its **Details** tab.

## Always on

An always-on app keeps one instance running with or without traffic: it never sleeps, so no request ever waits for a cold start. It is still a web app, with its URL and domains.

To turn it on:

1. Open your app in the [dashboard](https://dashboard.faable.com) and go to the **Options** tab.
2. Switch on **Always on**.

On the **Details** tab, the line under the **Runs as** row changes from _"Sleeps after 2 hours without requests"_ to _"Always on: never sleeps"_. Switch it off to let the app sleep when idle again.

### Webhooks don't need it

A webhook — Stripe, GitHub, a mail provider forwarding replies — is an inbound HTTP request, so it **wakes a sleeping app by itself**. Turn on Always on only if the sender expects an answer faster than a cold start of a few seconds; otherwise acknowledge the request first and do the work after, as in the [Stripe webhooks guide](guides/guide-stripe-webhooks.md).

## Workers

A worker is an app that runs a process with **no web server**. It has no URL and never sleeps: Faable keeps **one instance** running at all times and restarts it if it crashes.

Use it for anything that works without being called: a consumer that reads a queue, a bot that holds a gateway connection (Discord, Slack Socket Mode, Telegram long polling), a scraper or a poller, `node-cron` or APScheduler inside the process.

### Run an app as a worker

1. Open your app in the [dashboard](https://dashboard.faable.com). On the **Details** tab, find the **Runs as** row.
2. Click **Worker**, and confirm.

The app keeps its code, variables, volumes and logs. What changes:

- **It stops serving HTTP**: its `*.faable.link` URL and its custom domains no longer answer. Click **Web app** in the same row to switch back at any time.
- **Its start command runs as is.** It does not have to listen on `$PORT`.
- **A new version replaces the old one by stopping it first**, so two copies never run at once — what a bot with one token needs. If your worker can safely run twice for a few seconds, switch on **Start the new version before stopping the old one** under the row, and a deploy will not stop it until the new version is up.
- A version is live once its process has been **running for 30 seconds without restarting**. A process that crashes in a loop is never promoted, and the previous version is started again.

If the build finds no web server — a `Procfile` with only a `worker:` line, or a chat bot — the app page says **This app looks like a worker** and offers **Run as a worker**.

### A web app and a worker from one repository

A worker is a whole app, with one start command. If your project has both — an API and the consumer of its queue — run them as **two apps** linked to the same repository: the web one as it is, and a second one switched to **Worker** whose start command runs the worker. Every push deploys both. Since [`faable.json`](build-requirements.mdx) lives at the repository root and applies to both apps, the worker needs another way to get its own start command.

#### When the worker shares the web app's code (Django + Celery, Rails-style jobs)

Let **a variable** decide which process starts. The start command runs in a shell, so a small script can read a variable you set only on the worker app. For a Django project with Celery:

```sh
#!/bin/sh
# start.sh — at the repository root
if [ "$APP_PROCESS" = "worker" ]; then
  exec celery -A mysite worker --loglevel=info --concurrency=2
fi
exec gunicorn mysite.wsgi:application --bind 0.0.0.0:$PORT
```

```json
{ "startCommand": "sh start.sh" }
```

1. Add `start.sh` and the `faable.json` above (replace `mysite` with the package that holds `settings.py`), and pin `gunicorn` and `celery[redis]` in `requirements.txt` — with a custom start command, `gunicorn` is not added for you.
2. Push. The existing app keeps serving the web process: it doesn't have `APP_PROCESS`.
3. Create a second app from the same repository, set `APP_PROCESS=worker` on it, and switch it to **Worker** in the **Runs as** row.
4. Give the web app a [Redis](guides/databases.md#redis-a-broker-for-background-jobs) for the broker — **Deploy › Databases**, engine **Redis** — and share it with the worker from its page: **Used by › Add app**. Both apps get `FAABLE_REDIS_URL`. Do the same with the web app's [managed database](guides/databases.md), if it has one: the worker gets the same `FAABLE_DATABASE_*` variables — one database, billed once.
5. Point Celery at the Redis in `settings.py`, with the settings that let it reconnect when the Redis restarts:

```python
# settings.py — the broker (and the results) on the project's Redis
import os

CELERY_BROKER_URL = os.environ["FAABLE_REDIS_URL"]
CELERY_RESULT_BACKEND = os.environ["FAABLE_REDIS_URL"]

# Reconnect when the Redis restarts — it comes back on a new address, and
# without these a web process can keep publishing into a dead connection.
CELERY_BROKER_TRANSPORT_OPTIONS = {
    "socket_timeout": 10,
    "socket_connect_timeout": 5,
    "socket_keepalive": True,
    "retry_on_timeout": True,
    "health_check_interval": 10,
}
CELERY_REDIS_SOCKET_TIMEOUT = 10
CELERY_REDIS_SOCKET_KEEPALIVE = True
CELERY_REDIS_RETRY_ON_TIMEOUT = True
CELERY_REDIS_BACKEND_HEALTH_CHECK_INTERVAL = 10
```

From the CLI, steps 4 and 5 are `faable deploy databases create -a <web> --engine redis` and `faable deploy databases link -a <worker> --from <web> --engine redis`. The Redis counts in the [compute hours](#compute-hours) by the memory it really uses — a 50 MB queue running all month is about 36 GiB-hours. A broker on another provider works too: set its URL on both apps instead.

The same script works for any language — `node worker.js` instead of `npm run start`, `python consumer.py` instead of `uvicorn` — and for more than two processes. Celery starts one child process per CPU by default; `--concurrency` keeps its memory, and the [compute hours](#compute-hours) it uses, predictable. You don't need `celery beat` for periodic jobs: a [scheduled task](scheduled-tasks.md) runs a management command on a cron expression, even while the web app sleeps.

#### When the worker is self-contained

If the worker doesn't import the web app's code, it can live on its own:

- a **separate repository**, or
- a **subdirectory** with its own manifest and start command — a `package.json` whose `start` script runs the worker, or a `requirements.txt` with a `Procfile` `worker:` line — set as the worker app's **Root Directory** from the repository menu of its app page (**Change root directory**, which overrides a `rootDir` in `faable.json` for that app only). Only that subdirectory is deployed, so it can't import code from outside it. Don't put a `startCommand` in a root `faable.json`: it would apply to both apps.

Set the variables each app needs on each of them.

## Compute hours

What never sleeps — always-on apps and workers — uses the project's **compute hours**, measured in **GiB-hours**: the memory the app uses × the hours it runs. Every hour counts the memory the app **actually used** that hour, added up across its instances, or the memory **reserved** for its instance size if that is more. The reservation is small (128 MB on `bi.small`, 256 MB on `bi.base`), so in practice you pay for what the app really uses, not for the size's limit: an app that sits at 300 MB all month uses about 214 GiB-hours, whether it runs on `bi.small` or on a larger size. A [managed Redis](guides/databases.md#redis-a-broker-for-background-jobs) counts too, by the memory it actually uses only — never more — and is billed to the project of the app that owns it. **Deploy › Usage** shows what each app used this month.

A project includes **365 GiB-hours a month on Hobby** (about 512 MB running all month) and **1,460 on Pro** (about 2 GB). Apps that sleep don't count. Above the included hours, each GiB-hour is billed at **€0.02** with the next invoice (512 MB running all month above the pool is about €7.30). The project's owners get an email at 80 % and at 100 % of the included hours.

At **3× the included hours** in a month, no more apps can be switched to always on or worker until the next month (or a larger plan); what is already running keeps running.

## On the Free plan

Always on (on the **Options** tab) and Worker (in the **Runs as** row) show switched off, with a link to the plan page. If a project goes back to Free, its always-on apps sleep again when idle and its workers are **paused** — nothing is deleted — and they run again by themselves when the project is on a paid plan.

## Related

- [Scheduled tasks and cron jobs](scheduled-tasks.md) — run a command on a schedule instead of keeping a process up
- [Runtime](runtime.md) — the start command and what the platform expects from your process
- [Deploy pricing](pricing.mdx) — what each plan includes
