---
title: WordPress sign-in with Faable Auth
description: Replace the WordPress login with Faable Auth (OpenID Connect with PKCE). Roles synced from your Auth tenant on every login, account linking by verified email, federated logout, machine-to-machine tokens for the REST API, and emergency access. Comes connected on Faable Deploy; one click on any other host.
rank: high
---

# WordPress sign-in with Faable Auth

The Faable Auth plugin makes a WordPress site an OpenID Connect client of your Faable Auth tenant. `wp-login.php` shows a **Log in with Faable** button instead of the username and password form, and who can get in, and as what, is decided by the roles your users have in Faable Auth.

Your editors and administrators sign in with the same account they use in the rest of your product, with the sign-in methods your tenant already offers (social logins, and on paid plans two-step verification and passkeys), and every login is recorded in your tenant's [logs](../logs.md).

## What the plugin does

- **Sign in with Faable only.** Authorization code flow with PKCE (S256). Once the site is connected, password logins, password resets, registration, XML-RPC authentication and Application Passwords are turned off (except for the [local service users](#local-service-users-application-passwords) you list).
- **Accounts without local passwords.** A user is created on their first login, with no usable local password.
- **Roles from Faable Auth, re-synced on every login and during the session.** The user gets the WordPress role their Faable Auth role maps to. A user whose roles map to nothing gets no account, and an existing user who loses their role loses their WordPress role and is signed out within minutes (plugin 1.5.0 or later).
- **Linking by verified email.** A WordPress user that existed before the plugin is linked to the Faable Auth account with the same email, but only if Faable Auth reports that email as verified.
- **Federated logout (optional).** Logging out of WordPress also ends the Faable Auth session.
- **Headless front-ends.** The REST API accepts Faable Auth machine-to-machine (`client_credentials`) tokens instead of Basic Auth with an Application Password.
- **Emergency access** from day one, in case Faable Auth cannot be reached.

WordPress 6.4 or later and PHP 8.1 or later. Multisite is not supported in this version.

**Plans.** The plugin works on every Faable Auth plan, including Free. What your users can sign in with depends on your tenant's plan ([Pricing](../pricing.mdx)):

- **Free:** password and social logins, roles, up to 15,000 monthly active users, and 100 machine-to-machine tokens a month per project, as a hard cap. The role sync uses about one token a day per site, so one site fits comfortably; more sites and [headless front-ends](#headless-front-ends-rest-api) share the same 100.
- **Hobby:** adds two-step verification, passwordless login by code or magic link, and unlimited users. Machine-to-machine tokens above 100 a month are billed instead of refused.
- **Pro:** adds passkeys as the sign-in method, audit logs and a custom domain for your login.

The plugin is free, GPL-licensed and listed in the WordPress.org plugin directory: [wordpress.org/plugins/faable-auth](https://wordpress.org/plugins/faable-auth/).

## Two ways it runs

|                                | On Faable Deploy                                          | Self-hosted WordPress                                                     |
| ------------------------------ | --------------------------------------------------------- | ------------------------------------------------------------------------- |
| Install                        | Comes in the image of WordPress from the Faable catalogue | From the WordPress.org plugin directory                                   |
| Connect                        | Already connected when the site is installed              | Settings → Faable Auth → **Connect with Faable**, or manual configuration |
| Client in your tenant          | Created by the platform                                   | Created by the dashboard (Connect) or by you (manual)                     |
| Disconnect or deactivate       | Not possible while the site is hosted on Faable           | Yes; the native login comes back                                          |
| Role map, REST, logout options | Editable                                                  | Editable                                                                  |

### On Faable Deploy

When you install WordPress from the Faable catalogue, sign-in is set up for you as part of the install:

1. The platform creates the site's OIDC client in your project's Faable Auth tenant and gives the site its credentials as environment variables.
2. It creates the tenant roles `administrator`, `editor`, `author`, `contributor` and `subscriber`, if they do not exist yet.
3. It gives `administrator` to the email of the person who installed the site. If that email is not a user of the tenant yet, it is invited.

The plugin is loaded as a must-use plugin from the image, so it cannot be deactivated, and its connection cannot be changed or disconnected while the site is hosted on Faable. Settings → Faable Auth says **Managed by Faable** and shows the tenant domain, client ID and redirect URI read-only, with a **Manage users and roles in Faable** button that takes you to the tenant in the [Faable dashboard](https://dashboard.faable.com).

Who can get in, and with which role, is managed there: invite a user to the tenant and give them one of the five roles. Being a member of the Faable project gives no role on the site.

### Self-hosted WordPress

You start in your WordPress admin, not in the Faable dashboard. **Do not create a client in the dashboard yourself**: the plugin's **Connect with Faable** button creates it for you, with the right redirect URI and permissions, and sets up the roles.

What you need in Faable first: a project with an Auth tenant, and at least one [connection](../connections.md) in that tenant (how your users sign in: email and password, Google…). A tenant created since December 14, 2026 already has two (a code by email, and email with a password); an older one may have none, and without one nobody can log in.

1. **Install the plugin.** In wp-admin, go to **Plugins → Add New**, search for **Faable Auth**, then install and activate it. You can also download it from [its page in the directory](https://wordpress.org/plugins/faable-auth/) and upload the zip, or use WP-CLI:

   ```bash
   wp plugin install faable-auth --activate
   ```

   Until the site is connected, the normal WordPress login stays on, so you can still log in to finish the setup.

2. **Connect.** Go to **Settings → Faable Auth** and press **Connect with Faable**. You log in to Faable, pick the project and the Auth tenant, and the dashboard:

   - creates the site's client (redirect URI, logout URLs and the `read:rolemembers` scope the role sync needs);
   - creates the roles `administrator`, `editor`, `author`, `contributor` and `subscriber` in the tenant, if they do not exist;
   - gives `administrator` to the tenant user with your email, inviting it if it does not exist yet.

   It then sends you back to WordPress connected. From then on, the site signs in with Faable only.

3. **Check you can log in** in a private window before you close your current session. To let other people in, invite them to the tenant and give them one of the roles (see [Roles](#roles)). If you get locked out, use [emergency access](#emergency-access).

Updates arrive through the normal WordPress plugin updates.

#### Manual configuration (without Connect)

Use this only if you cannot use Connect, or if you manage the configuration as code. You do by hand what Connect does for you:

1. Make sure the tenant has at least one [connection](../connections.md).
2. Create a regular web [client](../clients.md) and register this redirect URI on it (the settings page shows the exact value for your site):

   ```text
   https://<your-site>/wp-login.php?faable-auth=callback
   ```

3. Give the client the Management API scope `read:rolemembers`, so the plugin can read your users' roles (see [where the roles are read from](#roles)).
4. Create the [roles](#roles) your users need, at least `administrator`, and give it to yourself.
5. Fill the **Manual configuration** section of the settings page:

| Field         | Value                                                                                                                |
| ------------- | -------------------------------------------------------------------------------------------------------------------- |
| Tenant domain | Your tenant URL, e.g. `https://acme.auth.faable.link`, or its [custom domain](../custom-domain.md). Must be `https`. |
| Client ID     | The client's ID.                                                                                                     |
| Client secret | The client's secret. It is stored encrypted with the site's salts.                                                   |

**Environment variables or `wp-config.php`.** Every setting can also come from an environment variable or a PHP constant of the same name. A value set this way wins over the settings page and shows there read-only.

```php
// wp-config.php
define( 'FAABLE_AUTH_DOMAIN', 'https://acme.auth.faable.link' );
define( 'FAABLE_AUTH_CLIENT_ID', '...' );
define( 'FAABLE_AUTH_CLIENT_SECRET', '...' );
```

| Name                                                                                                       | Purpose                                                                                                            |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `FAABLE_AUTH_DOMAIN`                                                                                       | Tenant URL (the token issuer), no trailing slash.                                                                  |
| `FAABLE_AUTH_CLIENT_ID`, `FAABLE_AUTH_CLIENT_SECRET`                                                       | The site's client in that tenant.                                                                                  |
| `FAABLE_AUTH_AUDIENCE`                                                                                     | Optional. An [API](../apis.md) of the tenant with "include roles in ID token" on; roles then come in the ID token. |
| `FAABLE_AUTH_ROLE_MAP`                                                                                     | Optional. The role map, as JSON (`{"staff":"editor"}`) or `faable_role = wp_role` lines.                           |
| `FAABLE_AUTH_REST_AUDIENCE`, `FAABLE_AUTH_REST_USER`, `FAABLE_AUTH_REST_CLIENTS`, `FAABLE_AUTH_REST_SCOPE` | Optional. [REST API with machine-to-machine tokens](#headless-front-ends-rest-api).                                |
| `FAABLE_AUTH_APP_PASSWORD_USERS`                                                                           | Optional. [Local service users](#local-service-users-application-passwords) that keep Application Passwords.       |
| `FAABLE_AUTH_FEDERATED_LOGOUT`                                                                             | Optional. `true` to end the Faable Auth session on logout.                                                         |
| `FAABLE_AUTH_BREAK_GLASS`                                                                                  | Emergency access, see below.                                                                                       |

Removing the plugin brings back the normal WordPress login. Users created by the plugin have no local password; each of them sets one with "Lost your password?".

## Roles

Roles come only from your Faable Auth tenant ([Roles and Permissions](../roles-and-permissions.md)). The settings page holds a role map, one `Faable Auth role = WordPress role` per line. The default is:

```text
administrator = administrator
admin = administrator
editor = editor
author = author
contributor = contributor
subscriber = subscriber
```

Role names are case-insensitive. You can map your own tenant roles, e.g. `staff = editor`, and map to custom WordPress roles too.

- On every login, the user's Faable Auth roles are read and the user gets the mapped WordPress role. If several roles map, the most privileged one wins.
- A user with **no mapped role** is refused with a message asking them to get a role from a site administrator. If they already had a WordPress account, its role is removed and its sessions are ended.
- If the roles cannot be read, the login is refused rather than guessed.

**During the session.** The roles are read again every 15 minutes, on the next page the signed-in user opens (plugin 1.5.0 or later). A role changed in Faable Auth applies within that time without logging in again, and a user left without a mapped role loses their WordPress role and is signed out of every session. If Faable Auth cannot be reached, nobody is signed out: the check is tried again a minute later.

| Setting                            | Default            | What it does                                                                                                           |
| ---------------------------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `FAABLE_AUTH_ROLE_RECHECK_MINUTES` | `15`               | How often the roles of a signed-in user are read again. `0` turns the re-check off: roles are then read only at login. |
| `FAABLE_AUTH_SESSION_HOURS`        | WordPress's (48 h) | How long a sign-in with Faable lasts.                                                                                  |

Set them as environment variables (on Faable Deploy, in the app's variables) or as constants in `wp-config.php`.

**Where the roles are read from.** If you set an API audience whose API includes roles in ID tokens, they come in the ID token's `roles` claim. Otherwise the plugin reads them from your tenant's Management API (`GET /user/:id/roles`) with a `client_credentials` token of the site's own client, limited to `read:rolemembers` and cached for its lifetime (about one token a day). For that, the site's client needs the Management API scope `read:rolemembers` (see [Client Credentials](../oauth-flows/client-credentials.mdx)).

## Existing WordPress users

A Faable Auth user is matched to a WordPress user in this order:

1. The WordPress user already linked to that Faable Auth account.
2. A WordPress user with the same email that is not linked to any Faable Auth account yet, **only if the email is verified** in Faable Auth.
3. Otherwise a new WordPress user is created, with the name from Faable Auth and no local password.

If the email belongs to an existing WordPress user but Faable Auth has not verified it, the login is refused and the user is asked to verify their email first. A user without an email in Faable Auth cannot get an account.

Each user's profile in wp-admin says how they sign in. A linked user shows **Managed by Faable Auth**, with an **Open in the Faable dashboard** button that opens that user in your tenant. The **Sign-in** column of the users list shows the same thing for every user.

## Federated logout

By default, logging out of WordPress ends only the WordPress session. Tick **Also end the Faable session on logout** (or set `FAABLE_AUTH_FEDERATED_LOGOUT`) to send the browser to the tenant's logout endpoint as well ([RP-Initiated Logout](../oidc/logout.md)).

Add this URL to the client's **Logout URLs** first, or Faable Auth refuses the logout:

```text
https://<your-site>/wp-login.php?loggedout=true
```

## Headless front-ends (REST API)

Application Passwords are off once the site is connected. A headless front-end (Next.js, a mobile app, a build job) calls the REST API with a Faable Auth [machine-to-machine token](../oauth-flows/client-credentials.mdx) instead:

```bash
curl https://<your-site>/wp-json/wp/v2/posts \
  -H "Authorization: Bearer <access_token>"
```

Configure it in the **Headless** section of the settings page:

| Setting                   | Meaning                                                                                                                               |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Token audience            | Identifier of the [API](../apis.md) of your tenant the tokens are issued for. Empty: Bearer tokens are not accepted.                  |
| Acts as user (login)      | The WordPress user the requests act as; they get that user's capabilities. Create a dedicated user with the smallest role that works. |
| Allowed client IDs        | Comma separated. Empty: any client of the tenant.                                                                                     |
| Required scope (optional) | A scope or permission every token must carry.                                                                                         |

A request is accepted when the token is signed by your tenant, issued for that audience, is a `client_credentials` token (tokens issued to a user are refused), comes from an allowed client and carries the required scope if one is set. Otherwise the API answers `401` or `403`.

Move each front-end from Basic Auth to a `client_credentials` token **before** connecting the site, since Application Passwords stop working at that moment, or keep its user as a local service user while you move it.

### Local service users (Application Passwords)

A front-end that already calls the REST API with an Application Password can keep it. List its WordPress user in **Local users with Application Passwords** on the settings page (or `FAABLE_AUTH_APP_PASSWORD_USERS`, comma-separated logins). For those users only:

- Their Application Passwords keep working on the REST API, with the user's own role and capabilities.
- They still cannot log in to wp-admin. Neither a password nor an Application Password opens a session.
- The listing applies only while the user is **not** linked to a Faable Auth account. Once someone signs in with Faable as that user, Faable is its only way in and its Application Passwords stop working.

Use it for a user that only a front-end uses, and keep that user's role as small as the front-end allows. Machine-to-machine tokens are still the better long-term choice: they expire, they are issued per client, and you can revoke them from the dashboard.

## Emergency access

If Faable Auth cannot be reached, nobody can log in. There are two ways in, and you should know them before you need them.

**Break glass.** Add this line to `wp-config.php` (or set the environment variable `FAABLE_AUTH_BREAK_GLASS=1`):

```php
define( 'FAABLE_AUTH_BREAK_GLASS', true );
```

The username and password form, "Lost your password?" and password resets come back, next to the Faable button, and the admin shows a warning while it is on. Users created by the plugin have no local password: they use "Lost your password?", or an administrator sets one with `wp user update <user> --user_pass=<password>`. Remove the line once Faable Auth is back.

**One-time login link.** With WP-CLI:

```bash
wp faable-auth login-link <user>
```

prints a URL that logs in as that user (ID, login or email) once, within 10 minutes. It works whether or not break glass is on. Opening it shows a confirmation button, so link previews in chat apps do not use it up. On Faable Deploy, run it as a Task.

`wp faable-auth status` shows the login mode, whether the site is managed by Faable, whether break glass is on, and where each setting comes from. It never prints the secret.

## Troubleshooting

| Symptom                                              | Cause and fix                                                                                                                                     |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Your Faable account has no access to this site"     | The user has no tenant role that the role map maps. Give them one in Faable Auth, or add their role to the map.                                   |
| "Your roles could not be read from Faable Auth"      | The site's client cannot read roles from the Management API. Give it `read:rolemembers`, or set an API audience that includes roles in ID tokens. |
| "A user with your email already exists on this site" | The email is taken by a WordPress user and is not verified in Faable Auth. Verify it and log in again.                                            |
| Logout shows an error from Faable Auth               | Federated logout is on, but `https://<your-site>/wp-login.php?loggedout=true` is not in the client's Logout URLs.                                 |
| The native login came back after changing salts      | The stored secret can no longer be decrypted. Reconnect in Settings → Faable Auth.                                                                |
| A headless front-end gets `401`                      | Application Passwords are off. Send a `client_credentials` token for the configured audience, or list its user as a local service user.           |

## Developers

Filters: `faable_auth_wp_role`, `faable_auth_authorize_params`, `faable_auth_rest_user_id`. Actions: `faable_auth_user_created`, `faable_auth_user_synced`, `faable_auth_role_changed`, `faable_auth_role_revoked`, `faable_auth_login_failed`, `faable_auth_login_link_used`, `faable_auth_backchannel_logout`.

Further reading: [Authorization Code Flow](../oauth-flows/authorization-code.md) · [Client Credentials](../oauth-flows/client-credentials.mdx) · [Roles and Permissions](../roles-and-permissions.md) · [Clients](../clients.md) · [Logs](../logs.md).
