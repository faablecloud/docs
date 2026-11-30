---
title: React Native Quickstart
description: Add secure authentication to your React Native app with Faable Auth. Follow our guide to set up social login and passwordless flows for mobile.
rank: high
---

# React Native

In this guide we are going to implement the Faable Auth authentication service in React Native. The Identity Provider enables us to log in using Google, GitHub, Microsoft or any other OAuth 2.0 provider, with a single configuration.

Complete runnable example: [`react-native-expo`](https://github.com/faablecloud/faableauth-examples/tree/main/react-native-expo)

> ⚠️ Before starting:
>
> - Make sure you have the simulator installed according to the platform you are developing on, iOS or Android, or [Expo Go](https://expo.dev/go) on your phone.
> - Use Node.js 22.13+ or 24.3+ (required by Expo SDK 58).
> - Use your favorite code editor, in this case we will use VSCode.

![](/quickstart/login_button.webp)

## 🚀 Start

Open a new terminal to create a new project.

```bash
npx create-expo-app@latest faable-login-expo
cd faable-login-expo
```

The default template uses [Expo Router](https://docs.expo.dev/router/introduction/): every file in `src/app/` is a screen, and `src/app/_layout.tsx` wraps all of them. Run the project to check that everything is working correctly.

```bash
npx expo start
```

Press `i` (iOS), `a` (Android) or `w` (web), or scan the QR code with Expo Go.

The files we will touch end up like this:

```txt
📁faable-login-expo
└── app.json
└── .env
└── 📁src
    └── 📁app
        └── _layout.tsx
        └── index.tsx
    └── 📁lib
        └── auth.ts
        └── sign-in.ts
```

## ⚙️ Setup credentials

![](/quickstart/google_authorization_server.webp)

In the [Faable Dashboard](https://dashboard.faable.com), create a **Client** for the app. Callback URLs are matched exactly, so register every redirect URI the app will use:

| Setting               | Value                                                             |
| --------------------- | ----------------------------------------------------------------- |
| Allowed Callback URLs | `faableloginexpo://callback` (development and store builds)       |
|                       | `exp://<your-computer-ip>:8081/--/callback` (Expo Go)             |
|                       | `http://localhost:8081/callback` (web)                            |
| Allowed Web Origins   | `http://localhost:8081` (web only)                                |
| Allowed Logout URLs   | none needed: sign out revokes the refresh token, with no redirect |

The `faableloginexpo` scheme is the `scheme` field in `app.json`; use your own. In Expo Go the redirect URI contains the IP of the computer running Expo: log `redirectUri` (below) to see the exact value to register.

Put your tenant domain and client id in `.env`. Expo inlines `EXPO_PUBLIC_*` variables when it starts, so restart it after a change.

```bash
EXPO_PUBLIC_FAABLE_AUTH_DOMAIN=https://<account_id>.auth.faable.link
EXPO_PUBLIC_FAABLE_AUTH_CLIENT_ID=<xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx>
# Optional: your API identifier, so the access token is accepted by your API
EXPO_PUBLIC_FAABLE_AUTH_AUDIENCE=
```

Install **Faable Auth** and the Expo modules it needs. `npx expo install` picks the versions that match your Expo SDK.

```bash
npx expo install @faable/auth-js @faable/auth-helpers-react expo-auth-session expo-web-browser expo-crypto react-native-url-polyfill @react-native-async-storage/async-storage
```

Create `src/lib/auth.ts` with an instance of the client that will be shared across the entire application. On iOS and Android the session lives in `AsyncStorage`.

```tsx
import { createClient } from '@faable/auth-js'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { AppState, Platform } from 'react-native'
import 'react-native-url-polyfill/auto'

export const issuer = process.env.EXPO_PUBLIC_FAABLE_AUTH_DOMAIN!
export const clientId = process.env.EXPO_PUBLIC_FAABLE_AUTH_CLIENT_ID!
export const audience =
  process.env.EXPO_PUBLIC_FAABLE_AUTH_AUDIENCE || undefined

export const auth = createClient({
  domain: issuer,
  clientId,
  audience,
  storage: Platform.OS === 'web' ? undefined : AsyncStorage
})

// Outside a browser the SDK refreshes the token on a timer. JS timers are
// paused while the app is in the background, so restart it (which also runs
// a check right away) when the app comes back to the foreground.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', state => {
    if (state === 'active') auth.startAutoRefresh()
  })
}

export const signOut = () => auth.signOut()
```

> ⚠️ WARNING: importing the `react-native-url-polyfill/auto` library is required for `@faable/auth-js` to work properly.

## 🔐 Sign in with PKCE

New tenants have [OAuth 2.1](../oauth-2-1.mdx) enabled, which only allows the [Authorization Code flow with PKCE](../oauth-flows/authorization-code.mdx). `@faable/auth-js` can't run the PKCE round trip outside a browser yet, so on iOS and Android `expo-auth-session` does it: it opens `/authorize` in the system browser with an S256 challenge, catches the redirect back to the app, and exchanges the code at `/oauth/token`. The tokens are then handed to the Faable client with `setSession`, which stores them and keeps them refreshed.

Create `src/lib/sign-in.ts`:

```tsx
import * as AuthSession from 'expo-auth-session'
import * as WebBrowser from 'expo-web-browser'
import { audience, auth, clientId, issuer } from './auth'

WebBrowser.maybeCompleteAuthSession() // Required for web only

/** `faableloginexpo://callback` in a dev or store build, `exp://<host>:8081/--/callback` in Expo Go. */
export const redirectUri = AuthSession.makeRedirectUri({
  scheme: 'faableloginexpo',
  path: 'callback'
})

const discovery: AuthSession.DiscoveryDocument = {
  authorizationEndpoint: `${issuer}/authorize`,
  tokenEndpoint: `${issuer}/oauth/token`
}

export async function signIn(
  options: { connectionId?: string } = {}
): Promise<void> {
  const extraParams: Record<string, string> = {}
  if (audience) extraParams.audience = audience
  if (options.connectionId) extraParams.connection_id = options.connectionId

  const request = new AuthSession.AuthRequest({
    clientId,
    redirectUri,
    responseType: AuthSession.ResponseType.Code,
    scopes: ['openid', 'profile', 'email'],
    usePKCE: true, // S256 code challenge
    extraParams
  })

  const result = await request.promptAsync(discovery)
  if (result.type === 'cancel' || result.type === 'dismiss') return
  if (result.type === 'error') {
    throw new Error(
      result.params.error_description || result.params.error || 'Sign-in failed'
    )
  }
  if (result.type !== 'success')
    throw new Error(`Sign-in ended with "${result.type}"`)

  const tokens = await AuthSession.exchangeCodeAsync(
    {
      clientId,
      code: result.params.code,
      redirectUri,
      extraParams: {
        code_verifier: request.codeVerifier!,
        ...(audience ? { audience } : {})
      }
    },
    discovery
  )
  if (!tokens.refreshToken)
    throw new Error('The token response has no refresh_token')

  const { error } = await auth.setSession({
    access_token: tokens.accessToken,
    refresh_token: tokens.refreshToken
  })
  if (error) throw error
}
```

> 💡 Without options, `signIn()` shows your tenant's hosted login with every connection you've enabled. To skip it and go straight to one social connection, pass its id: `signIn({ connectionId: 'connection_xxxxxxxxxxxxxxxxxxxxxx' })`. You will find the connection IDs in the dashboard.

On web, the SDK runs PKCE itself. The example app adds a `src/lib/sign-in.web.ts` (Metro picks it for web builds) that calls ``auth.signIn({ redirectTo: `${window.location.origin}/callback` })`` and a `src/app/callback.tsx` screen where the SDK exchanges the code.

We define a global context for the entire application in the root layout, `src/app/_layout.tsx`. Configure the context by passing as a prop the instance of the client that we have previously configured.

```tsx
import { SessionContextProvider } from '@faable/auth-helpers-react'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { auth } from '../lib/auth'

export default function RootLayout() {
  return (
    <SessionContextProvider faableauthClient={auth}>
      <Stack screenOptions={{ headerShown: false }} />
      <StatusBar style="dark" />
    </SessionContextProvider>
  )
}
```

## 👤 User Profile

![](/quickstart/login_successful.webp)

Replace `src/app/index.tsx` with a screen that shows a login button, or the user's information once the user has completed the login flow. To do this, we will use the `useSessionContext()` hook provided with our helper library `@faable/auth-helpers-react` that allows us to **access the session and user data**.

```tsx
import { useState } from 'react'
import { useSessionContext } from '@faable/auth-helpers-react'
import { Image } from 'expo-image'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { signOut } from '../lib/auth'
import { signIn } from '../lib/sign-in'

export default function Home() {
  const { session, isLoading } = useSessionContext()
  const [error, setError] = useState<string | null>(null)

  const run = (action: () => Promise<unknown>) => async () => {
    setError(null)
    try {
      await action()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  if (isLoading) return null

  return (
    <SafeAreaView style={styles.container}>
      {!session ? (
        <Pressable onPress={run(() => signIn())} style={styles.button}>
          <Text style={styles.buttonText}>Login</Text>
        </Pressable>
      ) : (
        <View style={styles.container}>
          {session.user.picture ? (
            <Image source={session.user.picture} style={styles.avatar} />
          ) : null}
          <Text style={styles.name}>{session.user.name}</Text>
          <Pressable onPress={run(signOut)} style={styles.button}>
            <Text style={styles.buttonText}>Logout</Text>
          </Pressable>
        </View>
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16
  },
  avatar: { width: 120, height: 120, borderRadius: 9999 },
  name: { fontSize: 32 },
  button: {
    backgroundColor: '#1a1a1a',
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 9999
  },
  buttonText: { color: 'white' },
  error: { color: '#b00020' }
})
```

To call your API, read the access token from the session and send it as a bearer token:

```tsx
const { data } = await auth.getSession()
const res = await fetch('http://localhost:8000/api/private', {
  headers: { Authorization: `Bearer ${data.session?.access_token}` }
})
```

Set `EXPO_PUBLIC_FAABLE_AUTH_AUDIENCE` to your API's identifier so the token is issued for it. `localhost` on a phone or the Android emulator is the device itself: use your computer's IP, or `http://10.0.2.2:8000` from the Android emulator.

**Links:**

Here's the code repository with all of it, so you can clone it.

- [React-Native-Expo-FaableAuth Example Code](https://github.com/faablecloud/faableauth-examples/tree/main/react-native-expo)
