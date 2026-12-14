import posthog from 'posthog-js'
import { isKnownCrawler } from './known-crawlers'
import { startReadTracking } from './read-tracking'

// Only run analytics on the production host. This keeps localhost and the
// *.faable.link preview/origin deploys from polluting production analytics.
const host = typeof window !== 'undefined' ? window.location.hostname : ''
const isProductionHost = host === 'faable.com' || host === 'www.faable.com'

if (isProductionHost && !isKnownCrawler()) {
  posthog.init(process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN, {
    // The same first-party host the landing and the dashboard use. The
    // /docs/ingest rewrite in next.config.mjs relays from the server, so
    // PostHog saw the proxy's IP: every docs reader came out as France.
    api_host: 'https://phevents.faable.com',
    ui_host: 'https://eu.posthog.com',
    defaults: '2026-01-30',
    capture_exceptions: false,
    debug: false
  })

  // The landing registers `app: "landing"` on the same PostHog project and the
  // same faable.com host, so without this docs traffic is indistinguishable
  // from it in any breakdown.
  posthog.register({
    app: 'docs'
  })

  // Which sections each reader had on screen, sent when the tab is hidden —
  // $pageleave misses most reads (see read-tracking.ts).
  startReadTracking(posthog)
}
