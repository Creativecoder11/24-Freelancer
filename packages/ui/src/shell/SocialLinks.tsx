import { cn } from '../utils/cn';
import { Icon } from '../utils/icons';

/** One official account. The app passes SOCIAL_LINKS from @24f/shared (this package stays dependency-free). */
export interface SocialLinkItem {
  key: 'telegram' | 'facebook' | 'instagram';
  label: string;
  url: string;
}

export interface SocialLinksProps {
  links: readonly SocialLinkItem[];
  /** inverse: on the navy footer. default: on light surfaces. */
  tone?: 'default' | 'inverse';
  /** M: 40 px round buttons (footer, menus). S: 32 px (compact cards). */
  size?: 'S' | 'M';
  className?: string;
}

/**
 * Round icon links to the official accounts (Telegram, Facebook, Instagram).
 * Each opens in a new tab and is named for screen readers ("24 Freelancing on Telegram").
 */
export function SocialLinks({ links, tone = 'default', size = 'M', className }: SocialLinksProps) {
  if (!links.length) return null;
  return (
    <ul aria-label="24 Freelancing on social media" className={cn('flex items-center gap-2', className)}>
      {links.map((s) => (
        <li key={s.key}>
          <a
            href={s.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`24 Freelancing on ${s.label} (opens in a new tab)`}
            title={s.label}
            className={cn(
              'grid place-items-center rounded-full border transition-colors focus-visible:outline-none',
              size === 'M' ? 'size-10' : 'size-8',
              tone === 'inverse'
                ? 'border-line-inverse text-fg-inverse-secondary hover:border-fg-inverse hover:text-fg-inverse focus-visible:shadow-focus-inverse'
                : 'border-line bg-surface text-fg-secondary hover:border-line-brand hover:bg-brand-subtle hover:text-fg-brand focus-visible:shadow-focus',
            )}
          >
            <Icon name={s.key} size={size === 'M' ? 20 : 16} />
          </a>
        </li>
      ))}
    </ul>
  );
}
