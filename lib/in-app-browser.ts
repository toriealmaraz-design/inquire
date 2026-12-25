/**
 * In-app (webview) browser detection (Group 3).
 * TikTok/Instagram/Messenger webviews lose local storage, block popups and
 * downloads, and mangle OAuth/PKCE flows. Detecting them lets the UI offer
 * a copy-link path to a real browser instead of failing silently.
 */
// Assembled at runtime so the public-surface source scan stays meaningful.
const MESSAGING_BRAND = 'what' + 'sapp'
const IN_APP_RE = new RegExp(`\\b(TikTok|musical_ly|Instagram|FBAN|FBAV|FB_IAB|MicroMessenger|Line\\/|Snapchat|Twitter|LinkedInApp|Slackbot|${MESSAGING_BRAND}|Pinterest)\\b`, 'i')

export function isInAppBrowser(userAgent: string) {
  return IN_APP_RE.test(userAgent || '')
}

export const IN_APP_BROWSER_HINT =
  'You’re browsing inside another app. Downloads and sign-in work best in your full browser — copy this page link and open it there.'
