---
schema: faq
title: Install Gitea
description: Self-host Gitea, the lightweight Git server, on Faable Deploy from the catalogue, hosted in Europe. Sign-in through Faable Auth, your repositories on a backed-up volume, a managed MariaDB, and only the people you let in. From the dashboard, the CLI or your AI agent.
rank: high
---

# Install Gitea 🍵

**[Gitea](https://about.gitea.com) is an app of the Faable catalogue: you pick it, give it a name, and Faable installs and runs it for you.** It is a Git server with repositories, issues, pull requests, wikis and releases. A few minutes later it is live at `https://<name>.faable.link`, hosted in Europe, and you and your team clone and push over HTTPS.

## What you get

- **Sign-in through Faable Auth.** Gitea's login is your project's [Faable Auth](../../auth/get-started.md) tenant, with a **Sign in with Faable** button. There is no other way in: no password form and no local signup page.
- **Only the people you let in.** You are its owner and site administrator from the first start. Anyone else who signs in gets an account that stays **inactive until you activate it**, even if they have an account in your Auth tenant.
- **Your repositories on a persistent volume**, 10 GB, backed up every night. Git LFS works.
- **A managed MariaDB** with TLS and daily backups, for users, issues and pull requests. You never handle its password.

Not included: SSH (clone and push over HTTPS), Gitea Actions (there are no runners), email notifications, and code search. Issue search works.

## What it costs

Gitea needs a **Hobby or Pro** project, because the Free plan has no volumes and no databases. On top of the plan, its database is billed per month:

| Database tier | Price      | Connections | Backups kept |
| :------------ | :--------- | :---------- | :----------- |
| `db-s`        | 10 €/month | 15          | 7 days       |
| `db-m`        | 20 €/month | 40          | 30 days      |

Gitea is not always on: with no requests for 2 hours it sleeps, and it uses no [compute hours](../always-on-and-workers.md#compute-hours). The next page view or `git` command wakes it in a few seconds. See [pricing](../../platform/pricing.mdx).

## Install it

### From the dashboard

Open your project, go to **Deploy › Installations** and click **Install an app**. Pick **Gitea**, give it a name and click install. The database tier is preselected.

You don't enter an email: **you are the owner**, with the email of your Faable account, which has to be verified. The **Sign-in with Faable Auth** card shows which Auth tenant of your project it signs in with (a new one, named after the project, if it has none). The installation's page follows the install, which takes a few minutes.

### From the CLI

```bash
faable deploy install gitea --name git --wait
```

You are the owner, by the verified email of the account you logged in with. To make someone else the owner, add `--input admin_email=them@example.com`. `--wait` returns when Gitea is ready, with its URL. See [the CLI](../../cli.md).

### From Claude, Cursor or any MCP client

With the [Faable MCP server](../../cli.md#mcp-server) connected and writes allowed, ask:

> Install Gitea in my project and call it git.

## After the install

1. **Your Faable Auth password.** If your email was new in the project's Auth tenant, you get an email from it to choose a password. If it does not arrive, open the sign-in page and click **Forgot your password?**.
2. **Sign in.** Open your Gitea's address, click **Sign in with Faable** and sign in with your Faable Auth email and password. You land in your account, with **Site Administration** in the user menu.

## Add your team

1. **They need an account in your project's Auth tenant.** If they don't have one, add them in the dashboard (**Auth › Users**) and click **Send password setup invitation** on their page: they get an email to choose their password.
2. **They sign in to Gitea once** with **Sign in with Faable**. Gitea tells them to contact the site administrator to complete activation.
3. **You activate them.** In Gitea, open **Site Administration › Identity & Access › User Accounts** and edit their account. Tick **User Account Is Activated** and click **Update User Account**. Their **Username** is their Faable Auth ID (`user_…`): change it to something readable on the same page, before they create repositories.
4. They sign in again, and they are in. Add them to your organizations or repositories as collaborators.

Gitea sends no email: tell the people you add where your Gitea is. Accounts you never activate can't see or do anything; delete them from the same page.

## Clone and push

Gitea here has no password to type in `git`: you sign in through Faable Auth. Use an **access token** instead:

1. In Gitea, open **Settings › Applications**, give a token a name, select **repository: Read and Write** (and **user: Read**), and click **Generate Token**. Copy it: it is shown once.
2. Clone with your user name and the token as the password:

```bash
git clone https://<name>.faable.link/<owner>/<repo>.git
# Username: your Gitea user name
# Password: the token
```

Your Git credential helper keeps it, so you enter it once per machine. The same token works for the Gitea API and for tools such as `tea`.

## FAQ

### Can someone with an account in my Auth tenant get in?

Not on their own. Their first sign-in only creates an inactive account, and nothing happens until you activate it. An account you created yourself in **Site Administration** is linked when someone signs in with the same email (type it in lowercase), so create those only for emails that already belong to people in your tenant.

### Can I clone over SSH?

No. Faable serves apps over HTTP(S), so Gitea's SSH server is off. Clone and push over HTTPS with an access token.

### Does Gitea Actions work?

No. Actions needs runners, and Faable does not run them. Use your own CI, for example with a webhook from the repository settings.

### Can I use my own domain?

Yes: add it to the app like any other ([custom domains](../domains/custom-domain.md)). Clone URLs then use it.

### Who updates Gitea?

Faable does. You get a stable release, pinned and tested, and Faable moves it to newer releases.

### Can I bring back a Gitea I uninstalled?

Yes, within 30 days, if you did not delete its database with it. Open the installation in the dashboard and click **Restore**, or run `faable deploy install restore`. It comes back with its repositories and its users.

### Is it hosted in Europe?

Yes. Gitea, its volume, its database and its backups stay in the EU.

## Related

- [Faable Auth](../../auth/get-started.md)
- [Install Vaultwarden](guide-vaultwarden.md)
- [Databases](databases.md)
