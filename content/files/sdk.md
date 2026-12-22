---
title: Server SDK
description: Reference for @faable/files on your server — put, getSignedUrl, head, list, copy, del and createFilesClient, with their options, results and error codes.
rank: high
---

# Server SDK

`@faable/files` is the server side of Faable Files. It has no dependencies and runs on Node 22+ and on other server runtimes with `fetch`.

```sh
npm install @faable/files
```

It is for **servers only**: it uses your store's token, which must never reach a browser, and a browser bundle that imports it fails to build. Browsers upload through `@faable/files/client` — see [Uploads from a Browser](/files/browser-uploads).

Every function reads the token from `FAABLE_FILES_TOKEN`, or takes it as `{ token }`. Wherever a function names a file, its pathname and any of its URLs both work.

## put

Uploads a file.

```ts
import { put } from '@faable/files'

const file = await put('renders/configuration.webp', body, { access: 'public' })
```

The body can be a string, a `Buffer` or any `ArrayBuffer` view, a `Blob`, a web `ReadableStream` or a Node stream. A stream is sent as it is read, never held whole. Up to 100 MB a file.

| Option               | Default                                                                  |
| -------------------- | ------------------------------------------------------------------------ |
| `access`             | Required: `'public'` or `'private'`                                      |
| `contentType`        | From the extension, a `Blob`'s own type, or `application/octet-stream`   |
| `addRandomSuffix`    | `true`: 16 random characters before the extension (`a.webp` → `a-…webp`) |
| `allowOverwrite`     | `false`: the same pathname again fails with `already_exists`             |
| `cacheControlMaxAge` | 30 days, in seconds: how long browsers and the CDN keep a public file    |

It returns the file:

| Field          | What                                                               |
| -------------- | ------------------------------------------------------------------ |
| `url`          | Where a public file is served; `null` for a private one            |
| `pathname`     | Its pathname in the store, with the random suffix if one was added |
| `access`       | `'public'` or `'private'`                                          |
| `size`         | Bytes                                                              |
| `contentType`  | As it is served                                                    |
| `cacheControl` | The `Cache-Control` it is served with                              |
| `sha256`       | Hex SHA-256 of the bytes; also its ETag                            |
| `uploadedAt`   | A `Date`                                                           |

## getSignedUrl

A URL that reads one file, private or public, until it expires.

```ts
import { getSignedUrl } from '@faable/files'

const { url, expiresAt } = await getSignedUrl('invoices/2026-12.pdf', {
  expiresIn: 600 // seconds: 3600 by default, 604800 (7 days) at most
})
```

Anyone with the URL can read the file until `expiresAt`. Sign it when someone asks for the file, with a short `expiresIn`, rather than storing it.

## head

The file's information, without its bytes: the same fields `put` returns.

```ts
import { head } from '@faable/files'

const info = await head(file.url)
```

It fails with `not_found` if there is no such file.

## list

Files in pathname order, a page at a time.

```ts
import { list } from '@faable/files'

let page = await list({ prefix: 'renders/' })
for (const file of page.blobs) console.log(file.pathname, file.size)
while (page.hasMore) {
  page = await list({ prefix: 'renders/', cursor: page.cursor })
}
```

| Option   | What                                              |
| -------- | ------------------------------------------------- |
| `prefix` | Only pathnames that start with it                 |
| `limit`  | At most this many; 1000, the default, is the most |
| `cursor` | Where the previous page ended                     |

A page has `blobs`, `hasMore` and, when there is more, `cursor`.

## copy

Copies a file to another pathname of the same store. No bytes move, so it takes the same time at any size. The copy keeps the source's access.

```ts
import { copy } from '@faable/files'

await copy(file.url, 'archive/configuration.webp')
```

## del

Deletes one file or up to 100. A pathname with no file is not an error.

```ts
import { del } from '@faable/files'

await del([file.url, 'archive/configuration.webp'])
```

## Several stores

The functions above use `FAABLE_FILES_TOKEN`. For another store, make a client with its token:

```ts
import { createFilesClient } from '@faable/files'

const media = createFilesClient({ token: process.env.MEDIA_FILES_TOKEN })
await media.put('a.png', png, { access: 'public' })
```

## Errors

What the service refuses is a `FilesError` with a stable `code` and the HTTP `status`:

```ts
import { FilesError, put } from '@faable/files'

try {
  await put(pathname, body, { access: 'public', addRandomSuffix: false })
} catch (e) {
  if (e instanceof FilesError && e.code === 'already_exists') {
    // pick another name, or pass allowOverwrite: true
  }
  throw e
}
```

| `code`                             | When                                            |
| ---------------------------------- | ----------------------------------------------- |
| `not_found`                        | There is no file at that pathname               |
| `already_exists`                   | The pathname is taken and overwriting is off    |
| `too_large`                        | The file is over 100 MB                         |
| `quota_exceeded`                   | The store is full                               |
| `invalid_token`, `read_only_token` | A missing or revoked token, or a read-only one  |
| `not_available`                    | The project is not in the beta                  |
| `invalid_pathname`                 | Empty, `.` or `..` segments, control characters |
| `rate_limited`                     | Over 600 calls a minute for one token           |
| `network_error`                    | Faable Files could not be reached               |

Reads and deletes are tried once more after a 429, a 5xx or a failed connection. Uploads and copies are not.

## Environment

| Variable             | What                                                                |
| -------------------- | ------------------------------------------------------------------- |
| `FAABLE_FILES_TOKEN` | The store's token, read by every call that is not given `token`     |
| `FAABLE_FILES_URL`   | Another Faable Files address; `https://files.faable.com` by default |
