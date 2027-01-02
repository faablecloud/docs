---
title: Required rules
description: Choose which bot signals refuse a form outright in Faable Challenge, for a whole site or for one form. The eleven rules, when each one turns away real people, the same-IP rule with IPv4 and IPv6, and the required-rule-failed error with its failed_rules.
rank: normal
---

# Required rules

By default, the signals of a check only inform: they add to the [bot score](/challenge/verify#bot-score), and `success` stays `true`. A required rule makes one of them decide. If a form does not meet it, the verify answers `success: false` with `required-rule-failed`, however low the score.

A new site has none, so nothing changes until you choose one.

## Choosing the rules

1. In the dashboard, open **Challenge**, then your site.
2. In **Required rules**, press **Choose the rules**.
3. Press a starting point (**Contact form**, **Login**, **Sign-up** or **Payment**), or turn on the rules you want one by one.
4. Press **Save**. The rules apply from the next form sent.

Next to each rule, the screen shows how many of the last verifications did not meet it. Look at that number **before** you turn a rule on: if it is high, the rule would turn away many of the people who use your form today.

Viewers of the project can see the rules, but not change them.

## The rules

| Rule                   | What the form must meet                                              | Who else it can turn away                                           |
| ---------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `ip-changed`           | It is sent from the IP that solved the check.                        | People whose IP changes as they fill it in, such as with some VPNs. |
| `ip-family-changed`    | The check and the form do not mix IPv4 and IPv6.                     | Ordinary visitors with IPv6, if your site has an AAAA record.       |
| `honeypot`             | The hidden field that people cannot see is empty.                    | Almost nobody.                                                      |
| `no-interaction`       | There was a key, a paste, a tap or pointer movement before the send. | People who use dictation or some assistive tools.                   |
| `headless-ua`          | The browser does not say it is headless.                             | Your own automated tests.                                           |
| `headless-env`         | The page has what every desktop Chrome has.                          | Your own automated tests.                                           |
| `ua-mismatch`          | The page and the request name the same browser.                      | People with an extension that rewrites the User-Agent.              |
| `malformed-user-agent` | The User-Agent is not wrapped in quotes.                             | Almost nobody.                                                      |
| `webdriver`            | No program drives the browser.                                       | Your own automated tests, and AI agents acting for a person.        |
| `tor-exit`             | The IP is not a Tor exit.                                            | People who use Tor for privacy.                                     |
| `datacenter`           | The IP does not belong to a hosting company.                         | People behind many company and commercial VPNs.                     |

What could not be looked at never fails a rule. A verify without `remoteip` passes `ip-changed`, and a widget too old to report how the form was used passes `no-interaction`.

The signals of the browser come from the browser itself, so a determined bot can forge them. The rules stop the tools that do not bother to.

## The same-IP rule

`ip-changed` compares the IP that solved the check with the `remoteip` your server sends, so it only works if you send one.

**Send the visitor's IP, not your proxy's.** Behind a load balancer or a CDN, the address of the connection is the proxy's. With that in `remoteip`, this rule refuses **every** form. In Express, for example, `req.ip` is the visitor's only after you configure [`trust proxy`](https://expressjs.com/en/guide/behind-proxies.html). If the screen shows that almost no verification met the rule, this is the likely cause.

Two IPv6 addresses of the same `/64` network count as the same IP, because a device changes its address inside it on its own.

IPv4 on one side and IPv6 on the other does not fail `ip-changed`. To refuse that too, turn on **Also between IPv4 and IPv6** (`ip-family-changed`) under it. `challenge.faable.com` is reached over IPv4, so leave it off if your site has an AAAA record: a visitor with IPv6 would solve the check over one and send the form over the other.

## Rules for one form

A site can protect several forms. To ask more of one of them, give its widget an [action](/challenge/widget):

```html
<div
  class="faable-challenge"
  data-sitekey="fcs_pk_…"
  data-action="signup"
></div>
```

Then press **Add a form** in **Required rules** and write the same action. Its rules **add to** the rules of all forms and never replace them.

The action is written in the page, so a bot can change it. Send the action you expect in the verify call, and a token with a different one fails with `action-mismatch`:

```json
{
  "secret": "fcs_sk_…",
  "response": "fct_…",
  "remoteip": "203.0.113.7",
  "action": "signup"
}
```

Without it, a bot that changes the action skips the rules of that form. The rules of all forms still apply.

## When a rule is not met

The verify names the rules in `failed_rules`:

```json
{
  "success": false,
  "action": "signup",
  "signals": [],
  "remoteip_match": false,
  "failed_rules": ["ip-changed"],
  "error-codes": ["required-rule-failed"]
}
```

Other fields are left out here; the [Verify API](/challenge/verify#response) lists them all. A server that already decides on `success` needs no change.

The token is spent. To let a real person try again, [reset the widget](/challenge/widget) to get a new one, and show a message that helps without saying which rule failed:

> We couldn't verify you. Try again, and if it keeps failing turn off your VPN or ad blocker for this page.

In **Challenge → Verifications**, the detail of the verification says which rule refused it.

## Related

- [Verify API](/challenge/verify): every field and error code.
- [The Widget](/challenge/widget): actions, events and resetting it.
- [With Faable Auth](/challenge/faable-auth): sign-ups of Faable Auth have their own protection, and these rules do not apply to them.
