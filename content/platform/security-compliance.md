---
title: Security
description: How Faable Cloud protects your applications and data — European infrastructure, tenant isolation, edge filtering, encryption, backups, change management, and how to report a vulnerability or abuse.
---

# Security

**Last updated:** 28 November 2026

This page describes the security controls that are actually in place on the Faable platform. For GDPR, the DPA and the frameworks your procurement may ask about, see [Compliance](compliance.md). If something here is not precise enough for your procurement process, write to [support@faable.com](mailto:support@faable.com) and we will answer specifics.

## Where your data runs

Faable runs **in Europe**. This is not a US platform with an optional EU region: there is no non-EU region to fall back to, and your workloads and user identities do not leave Europe.

| Component                            | Location                                   |
| ------------------------------------ | ------------------------------------------ |
| Your applications (compute, runtime) | Our European datacenter                    |
| Faable Auth identities and user data | European region, managed database provider |
| Platform databases                   | European region, managed database provider |
| Container registry                   | AWS `eu-west-3` (Paris)                    |
| Build artifacts, backups             | European region, object storage provider   |
| Product analytics                    | PostHog EU Cloud                           |

Third-party services that handle limited operational data — transactional email, error monitoring, payments — are listed in the [Privacy Policy](privacy-policy.md#7-sub-processors), together with the transfer mechanism that applies to each.

## Tenant isolation

**Customer workloads and the Faable control plane run on separate Kubernetes clusters.** The cluster that serves your applications does not host the platform's own APIs, databases, or credentials — so a compromised workload does not sit next to the control plane.

Within the workload cluster:

- Each application runs in its **own pod with its own identity, network configuration, and domains**.
- Environment variables and secrets are **scoped to the app that owns them**; access through the API is bound to the same authorization as access to the app itself.
- `faable.link` is on the **Public Suffix List**, so up-to-date browsers do not let one `<app>.faable.link` set cookies for another. See [Cookies on faable.link](../deploy/domains/cookies.md).
- Production and staging environments run in **separate namespaces** with separate credentials.

## Traffic protection

**TLS everywhere.** Every custom domain and every `*.faable.link` deployment gets a certificate automatically, issued and renewed by the platform. Traffic is served over HTTPS with modern cipher suites. Plain HTTP can be redirected to HTTPS on the same hostname: see [Redirecting HTTP to HTTPS](#redirecting-http-to-https).

**Managed request filtering at the edge.** Faable operates a managed [Web Application Firewall](../deploy/security-waf.md) in front of every application, on every plan. Rules are maintained by us as **rulesets** applied fleet-wide, so protection improves for all apps without you changing anything:

| Ruleset                             | Applies to                      | Blocks                                                                                                                              |
| ----------------------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Sensitive files and secret scanners | Every app                       | `.env`, `.git/` and other VCS metadata, cloud and SSH credentials, Terraform state, source maps, backups and dumps, debug endpoints |
| Command-injection probes            | Every app                       | Query parameters used to try to run commands on the server                                                                          |
| PHP and WordPress scanners          | Every app that does not run PHP | `*.php`, `/wp-*`, `/xmlrpc`, CMS fingerprints and WordPress REST probes                                                             |
| WordPress                           | WordPress sites on Faable       | XML-RPC, `wp-config.php` and its backups, debug logs, the installer, PHP in `uploads/`, user enumeration                            |

Matching requests are rejected with `403` **at the edge, before they reach your application** — so they do not consume your compute, do not keep a scaled-to-zero app awake, and do not appear as load in your app. Each app can add its own rules by path, user-agent or query parameter from the CLI or the dashboard; see the [WAF documentation](../deploy/security-waf.md) for the rules, what was stopped, and what the firewall does not inspect. The firewall matches **path, `User-Agent` and query parameter name**: it does not read request bodies and is not a signature engine such as the OWASP Core Rule Set, so it does not detect SQL injection or cross-site scripting — input validation stays in your code.

**Forwarded headers are set by the edge.** Faable's edge does not trust `X-Forwarded-*` headers sent by clients: on every public route it replaces `X-Forwarded-Proto` and `X-Forwarded-Host` with its own values before the request reaches your app. Read the original scheme and host from them, not from the socket: the connection your app sees always comes from an internal Faable proxy, whose address changes as the platform scales and is not a stable allowlist.

### Redirecting HTTP to HTTPS

The edge can answer plain HTTP requests to your app with a permanent redirect to the same URL over HTTPS. The redirect keeps the hostname, the path and the query string:

- `GET` gets a `301`.
- Every other method, `HEAD` included, gets a `308`, so clients repeat the request with the same method and body. A form posted over plain HTTP still arrives, over HTTPS.

**Per app.** Turn it on or off on your app's page, under **Redirect HTTP to HTTPS**, or set `https_redirect` on the app through the API. It applies to the app's `*.faable.link` host and to every custom domain that follows the app. New apps are created with it on. Apps created before the setting existed have it off until you turn it on, so their plain HTTP traffic doesn't change without notice.

**Per domain.** Each custom domain can follow the app or override it, under **Redirect HTTP to HTTPS** on the domain's page:

| Domain setting            | API value (`https_redirect`) | Plain HTTP to this domain                    |
| ------------------------- | ---------------------------- | -------------------------------------------- |
| Same as the app (default) | `null`                       | Follows the app's setting                    |
| Redirect to HTTPS         | `true`                       | Always redirected                            |
| Don't redirect            | `false`                      | Served over HTTP, whatever the app's setting |

A few requests are never redirected:

- **Domains without a certificate yet.** There is no HTTPS to send them to. The redirect starts once the domain has its certificate.
- **Domains that redirect to another domain.** If a domain sends its visitors to another domain of your project, for example `www` to the apex, that redirect already goes to HTTPS.
- **Certificate validation.** Requests under `/.well-known/acme-challenge/` keep working over plain HTTP, so certificates can still be issued and renewed.

A change takes effect within a couple of minutes, and your app doesn't restart. Clients that don't follow redirects, such as some webhook senders and `curl` without `-L`, get the `301` or `308` instead of your app's response. Give them the `https://` URL. If your app must only be used over HTTPS, you can keep checking `X-Forwarded-Proto` as a second line of defence.

### Verifying that a request came through the edge

If your app needs to tell requests that crossed the Faable edge apart from any other connection (for example, before it trusts `X-Forwarded-Proto: https`), use the **edge secret** instead of checking proxy IP addresses:

- Your app receives a per-app secret in the `FAABLE_PROXY_SECRET` environment variable.
- The edge adds the same value to every request it forwards to your app, in the `X-Faable-Proxy-Secret` header, on your `*.faable.link` host and on your custom domains alike.
- The edge **overwrites** any `X-Faable-Proxy-Secret` sent by the client, never returns it in a response, and does not record it in access logs.

A request that carries the header with the right value came through the edge. A request without it, or with a different value, did not, and should be rejected:

```js
import { timingSafeEqual } from 'node:crypto'

const expected = Buffer.from(process.env.FAABLE_PROXY_SECRET ?? '')

export function fromFaableEdge(req) {
  const got = Buffer.from(req.headers['x-faable-proxy-secret'] ?? '')
  return (
    expected.length > 0 &&
    got.length === expected.length &&
    timingSafeEqual(got, expected)
  )
}
```

Compare in constant time, as above, and never log the header or the variable.

**Where the secret lives.** It is one secret per app, the same for every deployment of that app, on its `*.faable.link` host and on all its custom domains. Faable generates it for you: you never set it and it is never displayed. It is not stored with your [environment variables](../deploy/environment.md#platform-injected-variables): the dashboard's variables page lists `FAABLE_PROXY_SECRET` under the variables Faable provides, without its value, and if you set a variable with that name yourself it is ignored. If your app moves to another cluster, its secret stays the same. Your app reads it from the environment at runtime. It is **not available during the build**, so read it when a request arrives, not at build time. Locally the variable does not exist, so a check like the one above rejects every request: skip it in development.

> [!NOTE]
> The edge secret is off by default. Turn it on in your app's **Environment Variables** page, under **Edge secret**, or set `edge_secret: true` on the app through the API. Your app restarts once to receive the variable, and again if you turn it off. While it is off, `FAABLE_PROXY_SECRET` is not set and the header is not sent, so code that requires it should fail closed, as the example does.

**Traffic visibility.** Every HTTP request to your apps is recorded with its host, status, and timing, which is what drives usage metering and lets us spot abusive traffic patterns per app.

## Encryption

- **In transit:** HTTPS/TLS between clients and the platform, and for connections between the platform and its databases and object storage.
- **At rest:** platform databases and object storage are encrypted at rest by the underlying storage providers. Backup buckets use server-side encryption.

## Backups and recovery

| What               | Frequency           | Retention | Where                                 |
| ------------------ | ------------------- | --------- | ------------------------------------- |
| Platform databases | Hourly              | 30 days   | Encrypted object storage, `eu-west-3` |
| Persistent volumes | Scheduled snapshots | Rolling   | Encrypted object storage, `eu-west-3` |

Backups are compressed, encrypted in transit, and stored in a separate account from the running cluster, so losing the cluster does not lose the backups.

**Backups protect the platform, not your archival strategy.** They exist so we can restore Faable after an infrastructure failure. If your application holds data you cannot afford to lose, keep your own exports — this is also what the [Terms of Service](terms-of-service.md#9-warranties-and-disclaimers) say.

## Change management and internal access

- **All infrastructure is GitOps-managed.** Cluster state is declared in Git and reconciled automatically. Every infrastructure change is a reviewable, revertible commit with an author and a timestamp — there is no untracked manual change in production.
- **Internal platform configuration is admin-only.** Security-relevant resources such as WAF profiles are restricted to platform administrators and service accounts; tenant tokens receive `403` on both read and write.
- **Least privilege internally.** Staff access is limited to what a role requires, and access to customer data happens only to provide support you requested, to investigate a security incident, or where the law requires it.
- **Automated tests gate deployments.** Changes to the platform go through automated test suites in CI before release.

## Product security features

| Feature                                                     | Where                                                | Available on |
| ----------------------------------------------------------- | ---------------------------------------------------- | ------------ |
| OAuth 2.0 / OIDC standard flows, RS256-signed tokens        | [Faable Auth](../auth/get-started.md)                | All plans    |
| Email verification, password policies, passwordless sign-in | Faable Auth                                          | All plans    |
| Authentication and delivery event logs                      | [Auth logs](../auth/logs.md)                         | All plans    |
| Audit logs                                                  | Faable Auth                                          | Pro          |
| Managed WAF                                                 | [Faable Deploy](../deploy/security-waf.md)           | All plans    |
| Automatic TLS certificates on custom domains                | [Custom domains](../deploy/domains/custom-domain.md) | All plans    |
| Per-app secrets, injected at runtime                        | Faable Deploy                                        | All plans    |

## Reporting a vulnerability

If you find a security issue in the platform, report it to [support@faable.com](mailto:support@faable.com) with enough detail to reproduce it. We will acknowledge it, keep you informed while we fix it, and credit you if you want. Please do not run intrusive tests against production or against other customers' applications — ask us first and we will find a way to test safely.

We do not currently run a paid bug bounty programme.

## Reporting abuse

This is different from the section above. A vulnerability is a flaw in Faable. **Abuse is something a customer has deployed on Faable** — a phishing page, malware, a spam relay, an open proxy, content that infringes someone's rights. We host applications we did not write, on `*.faable.link` subdomains and on customers' own domains, and we act on them when they break our [acceptable use policy](terms-of-service.md).

**Report it to [abuse@faable.com](mailto:abuse@faable.com)**. You do not need a Faable account, and you do not need to be the injured party.

What helps us act fast:

- the **full URL or hostname** — `something.faable.link`, or the custom domain;
- **what you saw**, in one or two sentences, and **when** you saw it;
- **evidence** you already have: a screenshot, the response headers, a sample message, the URL that linked to it;
- for phishing, **which brand or service is being impersonated**.

What happens next. We acknowledge every report, normally within two business days. We verify it ourselves rather than taking it on trust, because a takedown against a legitimate application is its own kind of harm. Where the report is confirmed, our terms let us **suspend or remove the content or the account immediately and without prior notice**, and we do; we tell the customer what happened and, where the problem can be fixed, how to fix it. Serious or repeated abuse ends the account, and we report it to the competent authorities where that is appropriate.

We also scan deployments automatically for known abuse signatures. That catches the categories we already know about — reports from people who run into something are how we find the ones we do not.

## Incident response

If an incident affects the confidentiality, integrity, or availability of your data, we investigate, contain, and notify affected customers without undue delay, with what we know, what we are doing, and what you need to do. Personal data breaches are reported to the supervisory authority within the deadlines set by the GDPR.

## Related

- [Compliance](compliance.md) — GDPR, the DPA, and the frameworks included in Pro
- [Privacy Policy](privacy-policy.md) — what we collect, why, and for how long
- [Terms of Service](terms-of-service.md) — acceptable use, liability, termination
- [Web Application Firewall](../deploy/security-waf.md) — how edge filtering works and how to add your own rules
