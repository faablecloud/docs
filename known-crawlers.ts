// Crawlers that pass as a real Chrome and so get past posthog-js's own bot
// filter (it already drops navigator.webdriver and headless user agents).
// Each one is a fingerprint measured on its own traffic and checked against
// 90 days of real visitors before being added here: none of them ever had an
// engaged session or any event other than a single page view. Matching skips
// PostHog and GTM entirely, so the visit never reaches GA4 or PostHog.
//
// Keep in sync with landing/lib/knownCrawlers.ts. The PostHog cohort 'Docs crawler
// (Linux 1920x993 NY)' (357674) excludes the history from test-account filters.

export function isKnownCrawler(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const ua = navigator.userAgent
    const { width, height } = window.screen

    // Windows Chrome at 1280x1200, from Singapore: 10-20 GA4 sessions a day on
    // the home and the docs, one page each, 895 sessions and 0 engaged in the
    // 90 days to 2026-11-29. PostHog never sees it.
    if (/Windows NT/.test(ua) && width === 1280 && height === 1200) {
      return true
    }

    // Headless Chrome in bursts of ~190 docs pages in 5 minutes (2026-11-20,
    // 21, 25 and 28), each a new person with referrer google.com, through the
    // Fastly proxy. 828 persons in 45 days, nothing but a page view.
    if (
      /X11; Linux x86_64/.test(ua) &&
      width === 1920 &&
      height === 1080 &&
      window.innerWidth === 1920 &&
      window.innerHeight === 993 &&
      Intl.DateTimeFormat().resolvedOptions().timeZone === 'America/New_York'
    ) {
      return true
    }
  } catch {
    // A browser that throws here is not worth dropping on a guess.
  }
  return false
}
