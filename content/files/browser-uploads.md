---
title: Uploads from a Browser
description: Let users upload files from the browser straight to Faable Files with upload() from @faable/files/client and a handleUpload route on your server, which decides who uploads what and hears when it is stored.
rank: high
---

# Uploads from a Browser

A file your users pick in the browser can go **straight to Faable Files**, without passing through your server and without your store token ever reaching the page. Your server only decides whether the upload is allowed: it hands the browser a token good for **one file, one time**.

1. The browser asks a route of your app for an upload token, saying which pathname it wants.
2. Your route checks who is asking and what they may upload, and answers with the token.
3. The browser sends the file to Faable Files with that token, up to 25 MB.
4. Faable Files calls your route back once the file is stored.

## The browser

```ts
import { upload } from '@faable/files/client'

const input = document.querySelector('input[type=file]')
const file = await upload('avatars/me.webp', input.files[0], {
  access: 'public',
  handleUploadUrl: '/api/avatar/upload'
})

file.url // where it is served, if public
```

| Option            | What                                                            |
| ----------------- | --------------------------------------------------------------- |
| `access`          | Required: what you ask for. Your server's answer decides.       |
| `handleUploadUrl` | Required: your route that calls `handleUpload`                  |
| `contentType`     | By default, from the extension or the `File`'s own type         |
| `clientPayload`   | A string passed as it is to `onBeforeGenerateToken`             |
| `headers`         | Headers for the call to your route, for your own authentication |
| `signal`          | An `AbortSignal` to cancel                                      |

The body can be a `File` or `Blob`, an `ArrayBuffer` or a string. `@faable/files/client` carries nothing of the server SDK.

## Your route

`handleUpload` answers both calls: the browser's request for a token and Faable Files' callback.

```ts
// app/api/avatar/upload/route.ts — any web Request handler (Next.js, Hono…)
import { handleUpload } from '@faable/files'

export async function POST(request: Request) {
  const body = await request.json()
  const result = await handleUpload({
    body,
    request,
    onBeforeGenerateToken: async (pathname, clientPayload) => {
      const user = await currentUser(request) // your own auth
      if (!user) throw new Error('Not signed in')
      return {
        access: 'public',
        allowedContentTypes: ['image/webp', 'image/png'],
        maximumSizeInBytes: 5_000_000,
        tokenPayload: JSON.stringify({ userId: user.id })
      }
    },
    onUploadCompleted: async ({ blob, tokenPayload }) => {
      const { userId } = JSON.parse(tokenPayload!)
      await saveAvatar(userId, blob.url)
    }
  })
  return Response.json(result)
}
```

Throw in `onBeforeGenerateToken` to refuse. Whatever it returns sets what the token allows, and what the browser asked for does not override it:

| Option                | Default                                                   |
| --------------------- | --------------------------------------------------------- |
| `access`              | `'private'`                                               |
| `allowedContentTypes` | Any type. Exact types or a family: `image/*`              |
| `maximumSizeInBytes`  | 25 MB, which is also the most                             |
| `validUntil`          | 10 minutes from now (ms since the epoch); an hour at most |
| `addRandomSuffix`     | `true`                                                    |
| `allowOverwrite`      | `false`                                                   |
| `cacheControlMaxAge`  | 30 days                                                   |
| `callbackUrl`         | The request's own URL, when it is absolute                |
| `tokenPayload`        | A string, up to 1 KB, handed back to `onUploadCompleted`  |

The token is for that pathname only and works once. It stops working as soon as the store token that asked for it is revoked.

With Express or another framework whose request URL is not absolute, pass `request: req` for the headers and give `callbackUrl` yourself.

## The callback

When the file is stored, Faable Files sends a `POST` to the callback URL, signed with your store token in the `x-faable-signature` header. `handleUpload` checks the signature before it calls `onUploadCompleted`, and refuses a call that is not signed. To check one yourself, use `verifyCallback` from `@faable/files`.

The callback URL has to be **https on a public host**, so it is not called in local development: there, use the file `upload()` returns in the browser. A failed callback is retried a few times, and an upload that succeeded is not undone if the callback never arrives. If your app must know about every upload, also check the store with [`list`](/files/sdk#list).

## Errors

`upload()` throws a `FilesError` with the same codes as the [server SDK](/files/sdk#errors), and these from the upload token:

| `code`                     | When                                                   |
| -------------------------- | ------------------------------------------------------ |
| `too_large`                | The file is over the token's `maximumSizeInBytes`      |
| `content_type_not_allowed` | Its type is not in `allowedContentTypes`               |
| `pathname_not_allowed`     | The file is not sent to the pathname the token is for  |
| `upload_token_expired`     | The token is past its `validUntil`                     |
| `upload_token_used`        | The token was used already: it uploads one file        |
| `invalid_token`            | The token is not valid, or its store token was revoked |
