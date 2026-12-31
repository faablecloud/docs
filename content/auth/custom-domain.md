---
title: Custom Domain
description: Configure a custom domain for Faable Auth so your users see your own branded login experience.
---

# Custom Domain

Faable Auth allows you to serve the authentication UI from your own domain (e.g. `auth.example.com`) instead of the default Faable-hosted URL. This gives your users a fully branded login experience.

> **Plan requirement**: adding a custom domain is available on the **Pro** plan. A domain that is already active keeps serving your login after a downgrade. See [Auth pricing](pricing.mdx).

## Step 1 — Add your domain in Settings

1. Open your auth project in the [Faable Dashboard](https://dashboard.faable.com).
2. Navigate to **Settings → Custom Domain**.
3. Enter the domain you want to use (e.g. `auth.example.com`) and click **Add Domain**.

Faable Auth will generate two DNS records you need to add to your registrar: a **CNAME** record to route traffic, and a **TXT** record to prove ownership of the domain.

## Step 2 — Point your DNS to Faable Auth

In your DNS registrar's control panel, create a `CNAME` record for your subdomain pointing to your tenant's own domain. Copy the value from **Settings → Custom Domain**:

```txt
auth    IN    CNAME    your-domain.faableauth.com.
```

> **Note:** Replace `auth` with the subdomain you chose (e.g. `auth`, `login`, `id`). The trailing dot is intentional and may be required by some DNS providers.

> A tenant created before December 31, 2026 has a domain ending in `.auth.faable.link`. Records that already point there keep working.

DNS changes can take anywhere from a few minutes to 48 hours to propagate worldwide.

## Step 3 — Verify domain ownership

To confirm you control the domain, Faable Auth requires a `TXT` record in your DNS. The exact value is shown in **Settings → Custom Domain** after you add your domain.

Add the record as follows:

```txt
_faable-challenge.auth    IN    TXT    "faable-verification=<your-verification-token>"
```

Replace `<your-verification-token>` with the token shown in your dashboard. The prefix `_faable-challenge` must be prepended to the subdomain you are verifying.

Once you have added both records, click **Verify** in the dashboard. Faable Auth will query your DNS and confirm:

- The `CNAME` record points to your tenant's domain.
- The `TXT` record contains the expected verification token.

Verification is usually instant once DNS has propagated. If it fails, double-check the record values and wait a few more minutes before retrying.

## What happens after verification

Once your domain is verified, Faable Auth will:

- Automatically provision a TLS certificate for your domain via Let's Encrypt.
- Route all authentication traffic through your custom domain.
- Keep the certificate renewed automatically.

Your users will now see `https://auth.example.com` in their browser during sign-in, sign-up, and password reset flows.

## Troubleshooting

| Issue                      | Likely cause                   | Fix                                                        |
| -------------------------- | ------------------------------ | ---------------------------------------------------------- |
| Verification keeps failing | DNS not yet propagated         | Wait a few minutes and retry                               |
| TXT record not found       | Wrong prefix or missing record | Ensure the record name starts with `_faable-challenge.`    |
| CNAME not resolving        | Typo in record value           | Confirm the target is exactly the one your dashboard shows |
| Certificate not issued     | Domain not reachable yet       | Check that the CNAME resolves publicly before verifying    |
