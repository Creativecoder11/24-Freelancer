/**
 * Google tags for the site. These IDs are public by design: they ship in every page's HTML.
 *
 * Google Analytics 4 (G-4FJ4F1QGZP) is configured inside the GTM container, so the site loads GTM only.
 * Loading gtag.js for the same GA4 ID as well would count every page view twice.
 *
 * Each env var overrides its default; set it to an empty string to switch that tag off (e.g. on staging).
 */
export const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID ?? 'GTM-TZ84HGTJ';

/** Search Console "HTML tag" verification: the `content` value of the google-site-verification meta. */
export const GOOGLE_SITE_VERIFICATION = process.env.GOOGLE_SITE_VERIFICATION ?? 'rQrpv5p8Jfx6QafGJ5MEn-_lRhWGmk-G9l2bLSZuXa4';

/** Production builds only, so `next dev` doesn't send test traffic into the live Analytics property. */
export const GTM_ENABLED = process.env.NODE_ENV === 'production' && GTM_ID !== '';

/** Google's install snippet for this container: defines `dataLayer`/`gtag` before gtm.js loads. No ID interpolated. */
export const GTM_INIT_SCRIPT = "window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());";
