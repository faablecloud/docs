---
schema: faq
title: Install Vaultwarden
description: Self-host Vaultwarden, the Bitwarden-compatible password manager, on Faable Deploy from the catalogue, hosted in Europe. Sign-in through Faable Auth, the vaults in a managed MariaDB with daily backups, and only the people you invite. From the dashboard, the CLI or your AI agent.
rank: high
---

# Install Vaultwarden 🔐

**[Vaultwarden](https://github.com/dani-garcia/vaultwarden) is an app of the Faable catalogue: you pick it, give it a name, and Faable installs and runs it for you.** It is a password manager compatible with Bitwarden. A few minutes later it is live at `https://<name>.faable.link`, hosted in Europe, and you and your team use it from its web vault or from the Bitwarden apps and browser extensions.

## What you get

- **Sign-in through Faable Auth.** Vaultwarden's login is your project's [Faable Auth](../../auth/get-started.md) tenant, through single sign-on. There is no other way in: no local signup page, and its admin panel is off.
- **Only the people you invite.** You are its owner from the first start. Anyone else gets in only when you invite them to an organization, even if they have an account in your Auth tenant.
- **Your master password stays yours.** Each person sets a master password on their first login. It encrypts their vault in their browser or app, and neither Faable nor Faable Auth ever sees it.
- **A managed MariaDB** with TLS and daily backups, where Vaultwarden keeps the encrypted vaults. You never handle its password.
- **A persistent volume** for the server's signing key, attachments and Sends, 5 GB, backed up every night.

## What it costs

Vaultwarden needs a **Hobby or Pro** project, because the Free plan has no volumes and no databases. On top of the plan, its database is billed per month:

| Database tier | Price      | Connections | Backups kept |
| :------------ | :--------- | :---------- | :----------- |
| `db-s`        | 10 €/month | 15          | 7 days       |
| `db-m`        | 20 €/month | 40          | 30 days      |

Vaultwarden is not always on: with no requests for 2 hours it sleeps, and it uses no [compute hours](../always-on-and-workers.md#compute-hours). See [pricing](../../platform/pricing.mdx).

## Install it

### From the dashboard

Open your project, go to **Deploy › Installations** and click **Install an app**. Pick **Vaultwarden**, give it a name and click install. The database tier is preselected.

You don't enter an email: **you are the owner**, with the email of your Faable account, which has to be verified. The **Sign-in with Faable Auth** card shows which Auth tenant of your project it signs in with (a new one, named after the project, if it has none). The installation's page follows the install, which takes a few minutes.

### From the CLI

```bash
faable deploy install vaultwarden --name vault --wait
```

You are the owner, by the verified email of the account you logged in with. To make someone else the owner, add `--input admin_email=them@example.com`. `--wait` returns when Vaultwarden is ready, with its URL. See [the CLI](../../cli.md).

### From Claude, Cursor or any MCP client

With the [Faable MCP server](../../cli.md#mcp-server) connected and writes allowed, ask:

> Install Vaultwarden in my project and call it vault.

## After the install

1. **Your Faable Auth password.** If your email was new in the project's Auth tenant, you get an email from it to choose a password. If it does not arrive, open the sign-in page and click **Forgot your password?**.
2. **Sign in.** Open your Vaultwarden's address, enter your email and click **Use single sign-on**. Sign in with your Faable Auth email and password.
3. **Set your master password.** Back in Vaultwarden, choose your master password. It cannot be recovered if you forget it.

From then on, signing in is the same single sign-on followed by your master password, which unlocks the vault.

## Add your team

People join through an **organization**, which is also how you share passwords with them:

1. In Vaultwarden, create an organization (**New organization**), then open **Members › Invite member** and enter their email.
2. They need an account with that email in your project's Auth tenant. If they don't have one, add them in the dashboard (**Auth › Users**) and click **Send password setup invitation** on their page: they get an email to choose their password.
3. They open your Vaultwarden's address, sign in with **Use single sign-on** and set their own master password.
4. Back in **Members**, open their row and click **Confirm**. Until you confirm them, they cannot see what the organization shares.

No email is sent by Vaultwarden itself: tell the people you invite where your Vaultwarden is.

## Bitwarden apps and extensions

In the Bitwarden app or browser extension, choose a **self-hosted** server and enter your Vaultwarden's address (`https://<name>.faable.link` or your own domain). Then sign in with your email and **Use single sign-on**, and unlock with your master password.

The apps keep a copy of your vault, so they unlock and fill passwords even while Vaultwarden sleeps; the first sync after a quiet period takes a few seconds while it wakes. There are no push notifications: the apps sync when they open and every so often.

## FAQ

### Can Faable read my passwords?

No. Vaults are encrypted in your browser or app with a key derived from your master password, which never leaves your device. The database and its backups hold only encrypted data.

### Can someone with an account in my Auth tenant get in?

Not on their own. Signups are closed: only the owner and the people invited to an organization have an account, and Faable Auth also requires a verified email.

### Can I use my own domain?

Yes: add it to the app like any other ([custom domains](../domains/custom-domain.md)), then point the Bitwarden apps at it.

### Who updates Vaultwarden?

Faable does. You get a stable release, pinned and tested, and Faable moves it to newer releases.

### Can I bring back a Vaultwarden I uninstalled?

Yes, within 30 days, if you did not delete its database with it. Open the installation in the dashboard and click **Restore**, or run `faable deploy install restore`. It comes back with its vaults and its users: sign in as before and unlock with your master password.

### Is it hosted in Europe?

Yes. Vaultwarden, its volume, its database and its backups stay in the EU.

## Related

- [Faable Auth](../../auth/get-started.md)
- [Install WordPress](guide-wordpress.md)
- [Databases](databases.md)
