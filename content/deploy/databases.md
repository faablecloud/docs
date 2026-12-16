---
schema: faq
title: Managed databases
description: Managed PostgreSQL, MariaDB and Redis for your Faable Deploy apps, on Hobby and Pro — create one from the dashboard or the CLI, the variables your app gets, TLS, sharing a database between apps, backups, export and import, and connecting from your computer with psql, TablePlus or DBeaver through a secure tunnel.
rank: high
---

# Managed databases

On **Hobby and Pro**, Faable runs a database for your app on servers next to it in the EU: **PostgreSQL**, **MariaDB** or **Redis**. You don't create users or copy passwords — the app gets its connection as variables, TLS included — and you can still open the database from your own computer with the client you already use.

## Create a database

From the dashboard: **Deploy › Databases › Create database**, then pick:

- **the app that uses it** — it gets the connection on its next start;
- **the engine** — **PostgreSQL** (Django, Rails, Prisma and most new apps; `pgvector` included), **MariaDB** (MySQL-compatible: Laravel, WordPress and most PHP apps) or **Redis** (a queue for Celery, BullMQ or RQ workers);
- **the tier** (Postgres and MariaDB):

| Tier   | Price      | Connections | Backups kept |
| :----- | :--------- | :---------- | :----------- |
| `db-s` | 10 €/month | 15          | 7 days       |
| `db-m` | 20 €/month | 40          | 30 days      |

The price is the same for both SQL engines. Redis has no tier: it counts in the project's [compute hours](always-on-and-workers.md#compute-hours) by the memory it really uses. See [pricing](pricing.mdx#databases).

From the [CLI](../cli.md#databases):

```bash
faable deploy databases create -a my-api --engine postgres
faable deploy databases create -a my-api --engine redis
```

An app has at most one SQL database and one Redis: they are separate slots.

## What your app gets

The app restarts with its connection in its [environment](environment.mdx#managed-database-variables). Your own variables are not touched.

| Variable                                                                                                                   | What it is                                                                    |
| :------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------- |
| `FAABLE_DATABASE_URL`                                                                                                      | The whole connection, TLS included — most frameworks take it as it is         |
| `FAABLE_DATABASE_HOST`, `FAABLE_DATABASE_PORT`, `FAABLE_DATABASE_NAME`, `FAABLE_DATABASE_USER`, `FAABLE_DATABASE_PASSWORD` | The same, piece by piece                                                      |
| `FAABLE_DATABASE_CA_FILE`                                                                                                  | The server's CA certificate, to verify TLS                                    |
| `FAABLE_REDIS_URL`, `FAABLE_REDIS_HOST`, `FAABLE_REDIS_PORT`, `FAABLE_REDIS_PASSWORD`                                      | A Redis's connection (no TLS: it is only reachable from the apps that use it) |

TLS is required and verified: `FAABLE_DATABASE_URL` already points at the CA (`sslmode=verify-full` on Postgres).

```python
# Django (settings.py), with dj-database-url
DATABASES = {"default": dj_database_url.parse(os.environ["FAABLE_DATABASE_URL"])}
```

```prisma
// Prisma (schema.prisma)
datasource db {
  provider = "postgresql"
  url      = env("FAABLE_DATABASE_URL")
}
```

The database page in the dashboard has the snippet for Node.js, Python, PHP and Prisma; for Redis, for Celery, BullMQ and RQ. With Celery, also set the [reconnect settings](always-on-and-workers.md#a-web-app-and-a-worker-from-one-repository) so the web process recovers when the Redis restarts.

## One database, several apps

A worker, a cron app or a second API of the same project can use the same database or Redis: on its page, **Used by › Add app**, or from the CLI:

```bash
faable deploy databases link -a my-worker --from my-api
faable deploy databases link -a my-worker --from my-api --engine redis
```

Each app gets the same variables and restarts with them; the database is billed once. If you delete the app that created it, the database passes to another app that uses it.

## Connect from your computer

The database has no public address: only the apps that use it reach it. To query it from your laptop — with `psql`, `mysql`, `redis-cli`, TablePlus, DBeaver or any other client — the Faable CLI opens a **tunnel** to it on a local port.

**1. Install the CLI and log in** (once):

```bash
npm install -g @faable/faable@latest
faable login
```

**2. Open the tunnel** and leave it running:

```bash
faable deploy databases connect -a my-api                 # the app's SQL database
faable deploy databases connect -a my-api --engine redis  # its Redis
```

The database page in the dashboard has the same command with the database id in it (**Connect › From your computer**). The CLI prints the URL to paste, the command for the engine's own client, and the fields one by one:

```text
🔌 PostgreSQL database_6b22… on 127.0.0.1:15432 — Ctrl-C to close.

  postgresql://a_shop:…@127.0.0.1:15432/a_shop?sslmode=verify-ca&sslrootcert=…

  psql "postgresql://a_shop@127.0.0.1:15432/a_shop?sslmode=verify-ca&sslrootcert=…"

  Host      127.0.0.1
  Port      15432
  Database  a_shop
  User      a_shop
  Password  …
  SSL       verify CA, CA file ~/.faable/db-ca/database_6b22….pem
```

**3. Connect your client** to `127.0.0.1` on that port:

| Client                                  | How                                                                                      |
| :-------------------------------------- | :--------------------------------------------------------------------------------------- |
| `psql`, `mysql`, `mariadb`, `redis-cli` | Run the command the CLI prints; it asks for the password.                                |
| TablePlus                               | **Create connection › Import from URL** and paste the URL.                               |
| DBeaver, pgAdmin, Sequel Ace, HeidiSQL  | A new connection with the fields the CLI prints; in SSL, verify the CA with the CA file. |
| Redis Insight                           | Add a database and paste the `redis://` URL.                                             |

The local ports are next to each engine's own, so they don't clash with a server on your machine: **15432** for Postgres, **13306** for MariaDB, **16379** for Redis. When one is taken the CLI uses the next free one; `--port` picks it.

### How it works and what it allows

- **Nothing is exposed.** Each connection your client opens asks Faable for a single-use ticket, valid for 60 seconds and only for this database, and the CLI carries the connection to it over an encrypted websocket.
- **The database's own TLS goes end to end**, inside the tunnel: your client verifies the server against its CA, which the CLI saves in `~/.faable/db-ca/`. It is `verify-ca`, not `verify-full`: the certificate names the database's internal host, not `127.0.0.1`, so a hostname check would always fail.
- **Who can:** the members of the project (the same who see its variables), on Hobby and Pro. You connect as the app's database user, with the same rights the app has.
- **Connections count against the app's.** A `db-s` allows 15 at once, shared by the app and your client; a desktop client often opens several.
- **Limits:** a connection closes after **30 minutes without traffic** and after **8 hours** in any case; up to 20 open at once per person. Run the command again to reconnect.

### Troubleshooting

- **`Port 15432 is in use`** — you passed `--port` and something else listens there; pick another.
- **`the relay refused the ticket (expired or already used)`** — the CLI was suspended (a laptop that slept) between asking for a ticket and using it. Connect again: each connection gets a new ticket.
- **`A connection closed: closed after 30 minutes without traffic`** — the idle limit; your client reconnects on the next query.
- **`too many connections open through the tunnel at once`** — close some of your client's tabs or connections.
- **`remaining connection slots are reserved` / `Too many connections`** — the database's limit, shared with the app. Close idle connections in your client, or move to `db-m`.
- **`plan_required`** — the project is on Free: connecting from your computer needs Hobby or Pro.

## Backups, export and import

Postgres and MariaDB databases are backed up every day, and kept 7 days (`db-s`) or 30 days (`db-m`). From the database page you can back up now, restore a backup, **export** the database as a `.sql.gz` file and **import** a SQL dump (for Postgres, `pg_dump`'s plain SQL or custom format; up to 2 GB). Owners, grants and extensions in a dump are skipped.

A Redis has no backups: it is a queue and a cache, not a store. It survives restarts (written to disk every second), and when full it refuses new jobs instead of dropping queued ones.

## Limits

- A Postgres query is cancelled after **30 seconds**: raise it for one session with `SET statement_timeout`.
- The database page shows its size, measured daily. An empty database already takes a few MB — the server's own catalogs, before any table of yours (about 8 MB for Postgres).
- A project can have **2 Redis on Hobby and 10 on Pro**; one more answers [`redis_limit_reached`](errors.md#redis_limit_reached).
- When you delete the app, its database is kept for **30 days** before it goes.

## FAQ

### Can I connect to my Faable database from my laptop?

Yes, on Hobby and Pro. Run `faable deploy databases connect -a <app>` with the [Faable CLI](../cli.md#connect): it opens the database on `127.0.0.1` (port 15432 for Postgres, 13306 for MariaDB, 16379 for Redis) through an encrypted tunnel, and prints the URL and fields for `psql`, TablePlus, DBeaver or any client. The database itself never gets a public address.

### Why can't I connect to FAABLE_DATABASE_HOST directly?

It is a host on Faable's private network: only the apps that use the database reach it. From your computer, [connect through the tunnel](#connect-from-your-computer).

### Which engine should I pick?

PostgreSQL for most new apps (Django, Rails, Prisma, `pgvector`); MariaDB for PHP apps written for MySQL, such as Laravel or WordPress; Redis for the job queue of Celery, BullMQ or RQ workers — next to a SQL database, not instead of it.

### Is my data in the EU?

Yes. The databases run on Faable's servers in the EU, next to your apps.

### Can I use an external database instead?

Yes — any database reachable over the network works, through a [secret](runtime.md) such as `DATABASE_URL`. On Free, where managed databases are not available, the [Databases & SQLite guide](guides/databases.md) shows EU-hosted options with free tiers.

## Related

- [Databases & SQLite](guides/databases.md) — why the filesystem is ephemeral, and external databases
- [Environment & Releases](environment.mdx#managed-database-variables) — the variables an app gets
- [CLI: databases](../cli.md#databases)
- [Pricing](pricing.mdx#databases)
