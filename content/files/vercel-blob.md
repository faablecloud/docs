---
title: Coming from Vercel Blob
description: Move an app from @vercel/blob to Faable Files — the same put, del, list, head and copy, what is different, and a script that copies your existing blobs with their pathnames.
rank: high
---

# Coming from Vercel Blob

`@faable/files` keeps the shape of `@vercel/blob`: `put`, `del`, `list`, `head` and `copy` have the same names and arguments, and a file has the `url`, `pathname` and `contentType` you read there. For most apps the move is the import and the token.

## In your code

```diff
- import { put } from '@vercel/blob'
+ import { put } from '@faable/files'

  const blob = await put('renders/configuration.webp', body, { access: 'public' })
```

And the token: `FAABLE_FILES_TOKEN` instead of `BLOB_READ_WRITE_TOKEN` (see [Get Started](/files/get-started#2-give-your-app-the-token)).

For uploads from the browser, `@faable/files/client` has `upload()` and your route uses `handleUpload` from `@faable/files`, with the same `onBeforeGenerateToken` and `onUploadCompleted`: see [Uploads from a Browser](/files/browser-uploads).

## What is different

| In Faable Files                                                                                             |
| ----------------------------------------------------------------------------------------------------------- |
| `access` can also be `'private'`: no URL, read through [`getSignedUrl`](/files/sdk#getsignedurl).           |
| `addRandomSuffix` is **on** by default. Pass `addRandomSuffix: false` where you rely on the exact pathname. |
| A file has no `downloadUrl`.                                                                                |
| `copy` does not take `access`: the copy keeps the source's.                                                 |
| `list` pages by pathname, with `cursor` and `hasMore`.                                                      |
| Errors are a `FilesError` with a `code` (see [Errors](/files/sdk#errors)).                                  |

## Moving your files

Your files keep their pathnames if you copy them with `addRandomSuffix: false`. Run this once, with both tokens set, and keep the map of old to new URLs: you need it to update the URLs your app has stored.

```ts
// move.mjs — BLOB_READ_WRITE_TOKEN and FAABLE_FILES_TOKEN in the environment
import { put } from '@faable/files'
import { list } from '@vercel/blob'
import { writeFile } from 'node:fs/promises'

const moved = {}
let cursor
do {
  const page = await list({ cursor, limit: 1000 })
  for (const blob of page.blobs) {
    const res = await fetch(blob.url)
    if (!res.ok) throw new Error(`${blob.pathname}: ${res.status}`)
    const file = await put(blob.pathname, res.body, {
      access: 'public',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: res.headers.get('content-type') ?? undefined
    })
    if (file.size !== blob.size)
      throw new Error(`${blob.pathname}: size differs`)
    moved[blob.url] = file.url
  }
  cursor = page.cursor
} while (cursor)

await writeFile('moved.json', JSON.stringify(moved, null, 2))
console.log(`${Object.keys(moved).length} files`)
```

Then replace the old URLs where your app keeps them — its database, its users' metadata — with the new ones from `moved.json`, and only then remove the files from Vercel.

Running it again is safe: `allowOverwrite` replaces what it copied the first time.
