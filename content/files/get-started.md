---
title: Get Started
description: Store your first file with Faable Files — create a store, give your app its token with faable files connect, and upload from your server with put() from @faable/files.
rank: entry
---

# Get Started with Faable Files

Three steps: create a store, give its token to your app, and put a file from your server.

> Faable Files is in a closed beta: these steps work in the projects that are in it. To join, write to [support@faable.com](mailto:support@faable.com).

## 1. Create a store

With the [CLI](/cli), in your project:

```sh
faable files stores create uploads
```

```
✅ Created store uploads (store_…)
Public host: https://uploads-1a2b3c4d.files.faable.link
```

A store name is lowercase letters, digits and dashes, and starts with a letter. You can also create it in the console, at `https://dashboard.faable.com/files/<project_id>`.

## 2. Give your app the token

If your app runs on Faable, connect it:

```sh
faable files connect uploads --app my-api
```

That creates a read-write token for the store and sets it as `FAABLE_FILES_TOKEN` in the app's secrets. The app restarts with it. Connecting again replaces the token and revokes the old one.

If your app runs somewhere else, create a token and put it in your app's environment yourself:

```sh
faable files tokens create uploads --label my-api
```

The token (`fft_…`) is printed **only once**: store it right away. Add `--kind ro` for a token that can read but not write. Never send a token to a browser: browsers upload through [their own tokens](/files/browser-uploads).

## 3. Put a file

```sh
npm install @faable/files
```

```ts
import { put } from '@faable/files'

const file = await put('avatars/ana.webp', buffer, { access: 'public' })

file.url
// https://uploads-1a2b3c4d.files.faable.link/avatars/ana-Xk3p9QmZ2vB7tR1s.webp
```

`put` reads the token from `FAABLE_FILES_TOKEN`. The body can be a string, a `Buffer`, a `Blob`, or a stream, such as an incoming request or `fs.createReadStream()`; a stream is sent as it is read. Save `file.url` (or `file.pathname`) where your app keeps its data.

A **private** file has no URL. Store it with `access: 'private'` and sign a URL when someone needs to read it:

```ts
import { getSignedUrl, put } from '@faable/files'

await put('invoices/2026-12.pdf', pdf, { access: 'private' })

const { url } = await getSignedUrl('invoices/2026-12.pdf', { expiresIn: 600 })
```

## From the command line

The same store, from a terminal:

```sh
faable files put uploads ./logo.png brand/logo.png --public   # prints the URL
faable files ls uploads brand/
faable files url uploads invoices/2026-12.pdf --expires-in 600
faable files rm uploads brand/logo.png
```

## Next

- [Server SDK](/files/sdk): every function, option and error.
- [Uploads from a Browser](/files/browser-uploads): let your users upload straight to the store.
- [Coming from Vercel Blob](/files/vercel-blob): move an app from `@vercel/blob`.
