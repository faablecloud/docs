---
schema: faq
title: Deploy a Django App
description: Deploy a Django application to Faable Deploy from GitHub. Zero-config gunicorn start command, static files with WhiteNoise, a managed Postgres database, migrations as one-off tasks, cron schedules and Celery workers, and European hosting with a built-in WAF.
rank: high
---

# Deploy a Django App 🐍

**Push your Django project to GitHub or GitLab and Faable builds and runs it — no Dockerfile, no YAML, no `gunicorn` command to write.** The builder detects Django from your repo, installs your dependencies, and starts your app behind automatic SSL at `https://<app>.faable.link`, hosted in Europe.

## What Faable detects

Detection is file-based ([full rules](../build-requirements.mdx)). For a Django project the builder needs two things:

| It looks for                                        | Which gives it                                  |
| :-------------------------------------------------- | :---------------------------------------------- |
| `requirements.txt`, `pyproject.toml` or `Pipfile`   | Your dependencies — installed into a virtualenv |
| `manage.py` **plus** a package containing `wsgi.py` | Django itself → the start command below         |

When both are present the builder runs, with no configuration from you:

```bash
gunicorn <your_project>.wsgi:application --bind 0.0.0.0:$PORT
```

`gunicorn` is installed automatically if it isn't in your dependencies — though pinning it in `requirements.txt` is good practice.

## The one thing to get right: `$PORT`

Faable assigns your app a port at runtime and passes it as the `PORT` environment variable. The auto-detected start command already binds `0.0.0.0:$PORT`, so **a standard Django project needs no change at all**. You only have to think about it if you override the start command — in which case bind `0.0.0.0` and `$PORT`, never a hardcoded port.

## Prepare your project

### 1. Dependencies

```txt
# requirements.txt
Django>=5.0
gunicorn
whitenoise
psycopg[binary]   # if you use PostgreSQL
dj-database-url   # reads the database URL from the environment
```

### 2. Allowed hosts and CSRF

Django refuses requests whose `Host` header isn't in `ALLOWED_HOSTS`. Read it from the environment so the same code works locally and on Faable:

```python
# settings.py
import os

ALLOWED_HOSTS = os.environ.get("ALLOWED_HOSTS", "").split(",") or []

# Django 4+ also checks the origin on unsafe requests
CSRF_TRUSTED_ORIGINS = [
    o for o in os.environ.get("CSRF_TRUSTED_ORIGINS", "").split(",") if o
]
```

Then set them as [environment variables](../environment.mdx) on the app:

```bash
faable deploy secrets set \
  ALLOWED_HOSTS=myapp.faable.link \
  CSRF_TRUSTED_ORIGINS=https://myapp.faable.link
```

Add your [custom domain](../domains/custom-domain.md) to both values when you attach one.

### 3. Static files

`gunicorn` serves your application, not your static assets. The standard solution is [WhiteNoise](https://whitenoise.readthedocs.io/), which serves them from the app process itself:

```python
# settings.py
import os

STATIC_URL = "static/"
STATIC_ROOT = os.path.join(BASE_DIR, "staticfiles")

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",  # right after SecurityMiddleware
    # … the rest of your middleware
]

STORAGES = {
    "staticfiles": {
        "BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage",
    },
}
```

Faable runs `python manage.py collectstatic --noinput` for you at build time, after installing your dependencies. You don't need to configure anything else.

If `collectstatic` fails, **the build fails**, with Django's error in the build log: a deploy that served your site without its CSS would look green and be broken. The usual causes are `STATIC_ROOT` missing from settings, or settings that read a variable which is only set at runtime (give it a default with `os.environ.get("NAME", default)`). Platform variables such as `FAABLE_DATABASE_URL` are not available during the build.

If `django.contrib.staticfiles` is not in `INSTALLED_APPS` (an API-only project, or a Celery worker from the same repo), there is nothing to collect and the step is skipped. To skip it in any other case, set `DISABLE_COLLECTSTATIC=1`.

### 4. Secrets and debug

Never ship `DEBUG = True` or a hardcoded `SECRET_KEY`:

```python
SECRET_KEY = os.environ["SECRET_KEY"]
DEBUG = os.environ.get("DEBUG", "0") == "1"
```

```bash
faable deploy secrets set SECRET_KEY=$(python -c "import secrets;print(secrets.token_urlsafe(50))")
```

### 5. Database

Django's default `DATABASES` setting points at `db.sqlite3`, a file next to your code. On Faable the app's disk is ephemeral: **that file is lost on every redeploy, restart, or when the app wakes from sleep** ([why](databases.md#why-files-dont-survive)). Use a database that lives outside the app:

- **On Hobby and Pro**, create a [Faable managed database](databases.md#option-1-a-faable-managed-database--postgres-or-mariadb) — PostgreSQL — in **Deploy › Databases**, pick this app, and redeploy. The app receives `FAABLE_DATABASE_URL`, with TLS already configured:

  ```python
  # settings.py
  import dj_database_url

  DATABASES = {"default": dj_database_url.parse(os.environ["FAABLE_DATABASE_URL"])}
  ```

- **On Free**, point `DATABASE_URL` at an external PostgreSQL (for example [Neon](databases.md#option-2-neon--serverless-postgres-with-a-free-tier), with a free tier and EU regions) and set it as a secret:

  ```python
  DATABASES = {"default": dj_database_url.config(default=os.environ["DATABASE_URL"])}
  ```

## Deploy

From the dashboard — the normal path:

1. Create a **Project** and an **App** in the [Faable Dashboard](https://dashboard.faable.com).
2. Click **Link repository** and pick your Django repo.
3. Push to your release branch. Faable builds and takes it live.

Or from your laptop, for an ad-hoc deploy:

```bash
npm i -g @faable/faable
faable login
faable deploy
```

Your app is live at `https://<app>.faable.link` with automatic SSL and the [WAF](../security-waf.md) already inspecting traffic.

## Database migrations

Migrations are **not** run automatically — an automatic migration on every deploy is a good way to lose data. Run them explicitly when a release needs them, as a one-off [task](../scheduled-tasks.md#from-the-cli) from your project directory:

```bash
faable deploy run -- python manage.py migrate
```

The task runs with the code and variables of your live deployment — the same database the app uses — waits for the command and prints its output. Tasks are available on **Hobby and Pro**; on Free, run `migrate` from your machine with `DATABASE_URL` pointing at your production database.

## Background jobs and cron

- **Periodic management commands** — a nightly report, a cleanup, a digest email: add a [schedule](../scheduled-tasks.md) that runs one, for example `faable deploy schedule add --cron "0 7 * * *" -- python manage.py send_digest`. Schedules fire even while the app sleeps, at most every 5 minutes.
- **Celery or another queue consumer**: run it as a [worker](../always-on-and-workers.md#workers) — a second app from the same repository, switched to **Worker** in the **Runs as** row. Both apps deploy the same code, so a variable set only on the worker picks which process starts:

  ```sh
  #!/bin/sh
  # start.sh — at the repository root
  if [ "$APP_PROCESS" = "worker" ]; then
    exec celery -A <your_project> worker --loglevel=info --concurrency=2
  fi
  exec gunicorn <your_project>.wsgi:application --bind 0.0.0.0:$PORT
  ```

  Declare it with `{ "startCommand": "sh start.sh" }` in `faable.json`, pin `gunicorn` and `celery[redis]` in `requirements.txt` (with a custom start command `gunicorn` isn't added for you), and set `APP_PROCESS=worker` on the worker app. For the broker, give the web app a [managed Redis](databases.md#redis-a-broker-for-background-jobs) (**Deploy › Databases**, engine **Redis**) and share it with the worker (**Used by › Add app**): both get `FAABLE_REDIS_URL`; set `CELERY_BROKER_URL` to it together with the reconnect settings shown in [the worker steps](../always-on-and-workers.md#a-web-app-and-a-worker-from-one-repository). The [managed Postgres](#5-database) is shared the same way: the worker gets the same `FAABLE_DATABASE_URL`. The steps are in [A web app and a worker from one repository](../always-on-and-workers.md#a-web-app-and-a-worker-from-one-repository).

Both are available on **Hobby and Pro**.

## Workers and memory

The generated start command runs a single gunicorn worker, which is the right default: each worker loads your whole app. On the Free plan (512 MB) an app runs **at most one worker** — a start command with `--workers 2 --threads 4` is run as `--workers 1 --threads 8`. See [Workers and memory](../runtime.md#workers-and-memory).

With threads, watch the database connections. Django opens one per thread, and with a persistent `CONN_MAX_AGE` each idle thread keeps its own: 8 threads can hold 8 connections per instance. During a deploy the new instance starts before the old one stops, so for a few seconds that number doubles, which is enough to exhaust a small database's connection limit. Keep `CONN_MAX_AGE = 0` (the default) unless a connection pooler sits in front of the database. If you put PgBouncer in transaction mode there, also set `DISABLE_SERVER_SIDE_CURSORS = True` in the database settings, because named server-side cursors break across pooled transactions.

## Choosing the Python version

A new app gets the newest supported minor — Python 3.14 today — and keeps the minor of its first successful deploy from then on. Supported minors are **3.10, 3.11, 3.12, 3.13 and 3.14** — pin one with a `runtime.txt`:

```txt
python-3.12
```

Or with `.python-version`, or `requires-python` in `pyproject.toml`. First match wins, in that order.

## Troubleshooting

- **Build fails resolving Django with a `Requires-Python` error** — Django 6.x requires Python ≥3.12. A new app's default already satisfies it, so the app is on an older minor: either pinned in the repo (check `runtime.txt`, `.python-version` and `requires-python`) or kept from its first deploy. Pin a newer one in the file that decided it — `python-3.13` in `runtime.txt` if you have one (it outranks `.python-version`), otherwise a `.python-version` file containing `3.13` — and push again; the build error names the version it used and where to pin.
- **`DisallowedHost` in the logs** — `ALLOWED_HOSTS` doesn't include the domain you're visiting. Add `<app>.faable.link` and your custom domain.
- **CSS and images 404** — static files weren't collected or WhiteNoise isn't in the middleware. Check both steps above.
- **Build fails with "no start command"** — the builder found your dependencies but not `manage.py` + a `wsgi.py` package. Either fix the layout or declare `startCommand` in `faable.json`.
- **`CSRF verification failed` on forms** — add your full origin (with `https://`) to `CSRF_TRUSTED_ORIGINS`.
- **The app boots then exits** — you overrode the start command with a hardcoded port. Bind `0.0.0.0:$PORT`.

## FAQ

### Do I need a Dockerfile to deploy Django on Faable?

No. Faable detects Django from `manage.py` plus a `wsgi.py` package and generates the `gunicorn` start command for you. A `Dockerfile` is only the escape hatch for stacks the buildpacks don't recognise — and note that if your repo has a `package.json`, that wins over the Dockerfile.

### How do I run `collectstatic` on Faable?

You don't have to: Faable runs it at build time, after installing your dependencies. Set `STATIC_ROOT` and serve the result with WhiteNoise. If it fails, the build fails; set `DISABLE_COLLECTSTATIC=1` to skip it.

### Which Python versions does Faable support for Django?

3.10, 3.11, 3.12, 3.13 and 3.14. A new app gets the newest (3.14 today), which covers Django 6.x (it requires Python ≥3.12); an existing app keeps the minor of its first deploy until you pin another with `runtime.txt` (`python-3.13`), `.python-version`, or `requires-python` in `pyproject.toml`.

### Does Faable run my Django migrations automatically?

No, by design — automatic migrations on every deploy risk irreversible schema changes. Run them explicitly when a release needs them, as a one-off task: `faable deploy run -- python manage.py migrate` (Hobby and Pro).

### Can I use Celery or background workers?

Yes, on Hobby and Pro. Run the Celery worker as a second app from the same repository switched to **Worker**: it has no URL and never sleeps. A start script that runs `celery -A <your_project> worker` when a variable such as `APP_PROCESS=worker` is set — and gunicorn otherwise — lets both apps share one repository and one `faable.json`. Faable gives the project a managed Redis for the broker (`FAABLE_REDIS_URL`, billed in compute hours), and both the Redis and the managed Postgres are shared with the worker from their pages (**Used by › Add app**), so both processes use the same broker and database. For periodic jobs you don't need Celery beat — a scheduled task can run `python manage.py <command>` on a cron expression, even while the web app sleeps.

### Does Faable provide a database for Django?

Yes, on Hobby and Pro: a managed PostgreSQL in the EU, whose connection reaches the app as `FAABLE_DATABASE_URL`. On Free, use an external PostgreSQL such as Neon. Don't rely on the default `db.sqlite3` — the app's disk is ephemeral and the file is lost on every redeploy or wake-up.

## Related

- [What the Builder Expects](../build-requirements.mdx) — full detection and start-command rules
- [Deploy a WhatsApp Bot](guide-whatsapp-bot.md) · [Deploy a Telegram Bot](guide-telegram-bot.md) — webhook bots on this stack
- [Deploy Next.js](guide-next.md) · [Deploy FastAPI](guide-fastapi.md) · [Deploy Flask](guide-flask.md) · [Deploy Node.js Express](guide-express.md)
- [Databases & SQLite](databases.md) · [Scheduled tasks](../scheduled-tasks.md) · [Always on and background workers](../always-on-and-workers.md)
- [Environment & Releases](../environment.mdx) · [Custom domains](../domains/custom-domain.md) · [WAF](../security-waf.md)
- [Add authentication to your app](../../auth/get-started.md) — Faable Auth is included in the same subscription
