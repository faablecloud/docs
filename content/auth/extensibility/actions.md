---
title: Actions
description: Run your own JavaScript inside Faable Auth at key moments of the authentication flow — enforce custom rules, enrich tokens, or redirect users through a custom step.
---

# Actions

**Actions** are small JavaScript functions that you write and Faable runs inside a sandbox at well-defined moments of the authentication pipeline. Use them to enforce business rules (e.g. block users without a verified email), require additional consent, or redirect users through your own UI before issuing tokens.

Actions are stored per-account, run in execution order, and have a focused API for the most common decisions: allow, deny, or pause-and-redirect.

## Triggers

An action runs on every trigger whose **hook it exports**. There is nothing to configure: export `onExecutePostLogin` and the action runs after login; export `onExecuteClientCredentials` too and the same action also runs on machine-to-machine token requests. The server derives the read-only `triggers` list from the code every time it is saved.

| Trigger              | Hook to export               | When it runs                                                                                                            | Typical use                                                                                 |
| -------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `post-login`         | `onExecutePostLogin`         | After the user is authenticated, **before** tokens are issued.                                                          | Enforce rules, redirect to custom UI (terms of service, MFA enrollment), enrich the tokens. |
| `continue`           | `onExecuteContinue`          | When the user returns from a `post-login` redirect via the `/continue` endpoint.                                        | Pick up state and decide what to do next.                                                   |
| `client-credentials` | `onExecuteClientCredentials` | On a `client_credentials` token request, **before** the machine-to-machine access token is issued. No user, no browser. | Add custom claims to M2M tokens, deny specific clients.                                     |

Several actions can export the same hook. They execute in ascending `order`; on the same `order`, the **newest** action runs first. The first one to call `api.access.deny()` short-circuits the chain; the first one to call `api.redirect.sendUserTo()` pauses the flow. Custom claims set with `setCustomClaim()` accumulate across the chain (the last action to set a name wins).

Code that exports no hook, or that fails to load (syntax error, crash at the top level), is rejected when you save it with a `400` and the reason — never at the first login it would have broken.

> [!IMPORTANT]
> **Plan limits**: Actions are available from the **Hobby** plan up, with no limit on how many. An Action created on Hobby keeps running after a downgrade; only creating new ones needs the plan. See [Auth pricing](../pricing.md).

## CRUD endpoints

| Method   | Path                  | Purpose                                    |
| -------- | --------------------- | ------------------------------------------ |
| `POST`   | `/actions`            | Create an action.                          |
| `GET`    | `/actions`            | List actions (filterable by trigger).      |
| `POST`   | `/actions/:action_id` | Update name, code, order, or enabled flag. |
| `DELETE` | `/actions/:action_id` | Delete.                                    |

### Fields

| Field      | Description                                                                                                |
| ---------- | ---------------------------------------------------------------------------------------------------------- |
| `name`     | Free-text label (max 200 chars).                                                                           |
| `triggers` | Read-only. Derived from the hooks the code exports: any of `post-login`, `continue`, `client-credentials`. |
| `code`     | The JavaScript source to execute.                                                                          |
| `enabled`  | When `false`, the action is skipped.                                                                       |
| `order`    | Integer; lower runs first.                                                                                 |

## Writing an Action

Your code exports one async function per hook it wants to handle. A minimal `post-login` action:

```js
exports.onExecutePostLogin = async (event, api) => {
  // event holds context about the current login.
  // api is how you affect the outcome.
}
```

One action may export several hooks — it then runs on each of those triggers:

```js
exports.onExecutePostLogin = async (event, api) => {
  /* users */
}
exports.onExecuteClientCredentials = async (event, api) => {
  /* services */
}
```

### The `event` object

```ts
event = {
  user: {
    user_id: string;
    email: string;
    email_verified: boolean;
    app_metadata: Record<string, unknown>;
    user_metadata: Record<string, unknown>;
    // …additional standard claims
  };
  client: { client_id: string; name: string };
  connection: { name: string; strategy: string };
  request: {
    ip: string;
    userAgent: string;
    // Raw Accept-Language header, e.g. "en-GB,en;q=0.9". Empty when absent.
    language: string;
    // Coarse device class parsed from the User-Agent.
    device: 'mobile' | 'desktop' | 'bot' | 'unknown';
    // true when `ip` belongs to a known datacenter / hosting / proxy range.
    ip_datacenter?: boolean;
    // How many of your currently-active blocks have seen this exact IP.
    ip_active_blocks?: number;
    // Same, widened to the IP's /24 (or /48 for IPv6). Only ever non-zero for
    // datacenter addresses, so it can never implicate a residential range.
    ip_network_active_blocks?: number;
    // How many OTHER users of your tenant logged in from this same browser in
    // the last 90 days. `null` when the browser sent no login cookie (blocked
    // cookies, a direct token grant), which means "unknown", not zero.
    browser_accounts?: number | null;
  };
  stats: {
    // true when this login is the user's SIGNUP — the identity was created
    // by the same flow that triggered the action. Always false on `continue`
    // resumes, even if the original paused flow was a signup.
    is_new_user: boolean;
    // Age of the account in milliseconds. Undefined when it cannot be dated.
    account_age_ms?: number;
    // true when this login's primary language tag differs from the one seen
    // at the user's first login. Only ever true on a returning login.
    language_changed?: boolean;
    // How many times THIS action has already denied THIS user.
    deny_count?: number;
  };
};
```

> [!NOTE]
> The three `ip_*` fields and `browser_accounts` are resolved **on demand**: Faable only computes them when your action's source mentions them by name, so an action that never reads them costs nothing. Treat `undefined` as "not evaluated" and compare explicitly (`=== true`, `> 0`).

> [!NOTE]
> `browser_accounts` comes from a random first-party cookie set on the login page, not from a device fingerprint. Clearing cookies or opening a private window starts from zero, so it catches repeat signups from the same browser, not someone deliberately evading. Use it as one signal among others rather than as a hard deny on its own.

> [!TIP]
> `event.stats.is_new_user` distinguishes a **signup** from a returning login, regardless of how the user registered (email/password form, Google, GitHub…). Every flow passes through `post-login`, which makes it the one reliable place to react to new accounts.

### The `api` object

```ts
api.access.deny(reason: string, opts?: {
  blockFor?: string | number   // '48h', '7d', or milliseconds
  code?: string                // short machine tag for your audit rows
  details?: Record<string, unknown>
})
  // Reject the login. Returns HTTP 401 to the client with the given reason.
  // No further actions in the chain run.
  //
  // With `blockFor`, the verdict is PERSISTED: further attempts by the same
  // user are denied for that long without re-running your code, and
  // `event.stats.deny_count` counts how often it has fired, so you can back
  // off progressively. `code` and `details` are audit-only — they land in the
  // log row, never in the message the user sees.
  //
  // A refused attempt through a datacenter, VPN, iCloud Private Relay or Tor
  // address restarts the block period; one from any other address is refused
  // without moving it.
  //
  // Write `{retry_after}` in the reason to tell the user when they can try
  // again: it becomes "You can try again after 17 Dec, 01:17 UTC." with the
  // block's current end, or disappears when there is no `blockFor`. A reason
  // without it is shown exactly as written.

api.access.review(code: string, details?: Record<string, unknown>)
  // Let the login through, but flag it for a human. The user is unaffected;
  // the audit row is marked `review: true` with your code and details.
  //
  // Use it for rules that are worth noticing but not worth blocking on. A
  // rule you are not confident enough to enforce is still worth shipping
  // here — a flagged row you can review beats a rule you never deployed.

api.redirect.sendUserTo(url: string)
  // Pause the login flow and send the user's browser to `url`.
  // Faable persists state so the flow can resume via /continue once the
  // user returns.

api.accessToken.setCustomClaim(name: string, value: JsonValue)
api.idToken.setCustomClaim(name: string, value: JsonValue)
  // Add a custom claim to the access token / id_token this login mints.
  // Not a verdict: it composes with `review` and with a plain return. Claims
  // persist across refreshes (they travel inside the refresh token) until
  // the next login. A later `deny` discards them.
  //
  // Rules — an invalid call throws and fails the action (the login fails
  // with a reason; nothing is silently dropped):
  //   - name matches ^[A-Za-z0-9_.:/-]{1,128}$ — namespaced names such as
  //     `https://example.com/station_id` are the convention
  //   - name is not reserved: sub, iss, aud, exp, iat, nbf, jti, scope,
  //     permissions, teams, roles, client_id, azp, sid, auth_time, nonce
  //   - value is JSON-plain: string, number, boolean, null, or arrays /
  //     objects of those
  //   - at most 10 custom claims and 2 KB serialized per token
```

`deny` and `review` are independent: an action may do both, and the deny still wins the verdict. Custom claims set by an action override a claim of the same name coming from the connection's `claims_mapping`; standard OIDC identity claims of the id_token (`email`, `name`, …) are never overridden.

On the `client-credentials` trigger the `api` object only has `accessToken.setCustomClaim`, `access.deny` and `access.review` — there is no id_token and no browser to redirect. A `deny` there answers the token request with `401 access_denied`.

### Example — block users with an unverified email and require ToS acceptance

```js
exports.onExecutePostLogin = async (event, api) => {
  if (!event.user.email_verified) {
    api.access.deny('Please verify your email before signing in.')
    return
  }

  const tosAccepted = event.user.app_metadata?.tos_accepted_at
  if (!tosAccepted) {
    api.redirect.sendUserTo('https://app.example.com/accept-tos')
  }
}
```

If the user clicks through your ToS page and you redirect them back to Faable's `/continue` endpoint, a corresponding `continue` Action picks up — typically to mark the metadata field and let the flow proceed.

### Example — onboard new users only

Send brand-new accounts through a one-time onboarding step, while returning users go straight in. Works for **every** signup flow — email/password, magic link, Google, GitHub — because they all pass through `post-login`:

```js
/**
 * @param {Event} event - The event object
 * @param {Api} api - The Faable Auth API object
 */
exports.onExecutePostLogin = async (event, api) => {
  // Only divert the user's very first login (their signup).
  if (event.stats.is_new_user) {
    api.redirect.sendUserTo('https://app.example.com/onboarding')
  }
}
```

### Example — custom claims on every token

A resource server needs to know which station a caller belongs to, whether the token was issued to a person (`authorization_code`, and its refreshes) or to a service (`client_credentials`). One action exporting both hooks:

```js
// Runs on post-login
exports.onExecutePostLogin = async (event, api) => {
  const station = event.user.app_metadata?.station_id ?? 'unassigned'
  api.accessToken.setCustomClaim('https://example.com/station_id', station)
  api.idToken.setCustomClaim('https://example.com/station_id', station)
}

// Runs on client-credentials
// Clients carry no free-form metadata, so map them here (or fetch the
// mapping from your own config at deploy time).
const STATION_BY_CLIENT = {
  'aBcD1234…': 'station_madrid_centro',
  'eFgH5678…': 'station_valencia_norte'
}
exports.onExecuteClientCredentials = async (event, api) => {
  const station = STATION_BY_CLIENT[event.client.client_id]
  if (!station) {
    api.access.deny('This client has no station assigned', {
      code: 'station-missing'
    })
    return
  }
  api.accessToken.setCustomClaim('https://example.com/station_id', station)
}
```

The claim is then present on the login tokens, on every token obtained by refreshing them, and on M2M tokens. The audit log records an `action.claims` row per action with the claim **names** and total size — never the values.

**Reading the claims back.** Access-token claims also come back from `/userinfo` and `/me` as top-level properties (profile fields always win over a same-named claim), so `session.user` in [`@faable/auth-js`](https://www.npmjs.com/package/@faable/auth-js) carries them with no extra call. To read them without a request, `auth.getClaims()` decodes the token locally, and `@faable/auth-js/react` exposes `useClaims()` / `useClaim(name)`. Treat them as display data: authorization happens where the token is validated.

### Tracking signup conversions

For **signup analytics** (Google Ads conversions, PostHog events…), you don't need an Action at all: when a flow creates a new account, the redirect back to your app carries a one-time **`signup=true`** query parameter — for every flow (register form, passwordless, social OAuth). Fire your conversion client-side when you see it:

```js
// On your OAuth landing/callback page:
const params = new URLSearchParams(window.location.search)
if (params.get('signup') === 'true') {
  analytics.capture('user_signed_up') // your one-time conversion event
}
```

The parameter only ever appears once (it lives in the callback URL, never in a token claim), and it survives Action redirects: if a `post-login` Action pauses the flow, the eventual redirect after `/continue` still carries it.

### Console logging

`console.log()` and `console.error()` calls inside your code are captured and written to [Logs](../logs.md), so you can debug behavior without exposing it to end users.

## Execution mode

In production, Actions run on a dedicated worker process via RPC (so a misbehaving action can't stall the auth server). The default timeout is 5 seconds per action. In local development, the auth server can also execute them in-process. This is an operational detail you don't usually need to think about.

## Next steps

- [Webhooks](webhooks.md) — react to events **after** they happen instead of intercepting them inline.
- [Logs](../logs.md) — inspect Action execution and `console.log` output.

## Actions inside a login flow

A [login flow](../login-flows.md) has an **Actions** node: that is where the `post-login` chain runs, exactly as it does without a custom flow. A deny stops the login there; a redirect pauses it and `continue` picks the flow back up at the same node. Conditions in the flow are a closed set of facts — for anything they cannot express, the Action is the place.
