/**
 * Official 24 Freelancing social accounts. The one place to change them: the website footer,
 * mobile menu, dashboard sidebar, About and Help pages, SEO data (schema.org sameAs),
 * GET /public/config and every email footer read from this list.
 * Tracking parameters from the share links (mibextid, gwpx, utm_source) are removed.
 */
export type SocialKey = 'telegram' | 'facebook' | 'instagram';

export interface SocialLink {
  key: SocialKey;
  /** Network name, e.g. "Telegram". */
  label: string;
  /** Short line under the name on contact cards. */
  description: string;
  /** Verb for the link button on contact cards. */
  action: string;
  url: string;
}

export const SOCIAL_LINKS: readonly SocialLink[] = Object.freeze([
  {
    key: 'telegram',
    label: 'Telegram',
    description: 't.me/Twenty_Four_Freelancing_24',
    action: 'Join',
    url: 'https://t.me/Twenty_Four_Freelancing_24',
  },
  {
    key: 'facebook',
    label: 'Facebook',
    description: 'Follow 24 Freelancing on Facebook',
    action: 'Follow',
    url: 'https://www.facebook.com/share/1FGR8SEb5J/',
  },
  {
    key: 'instagram',
    label: 'Instagram',
    description: '@24_freelancing',
    action: 'Follow',
    url: 'https://www.instagram.com/24_freelancing/',
  },
]);

export function socialUrl(key: SocialKey): string {
  return SOCIAL_LINKS.find((s) => s.key === key)!.url;
}
