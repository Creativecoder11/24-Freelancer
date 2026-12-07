/**
 * The one HTML email layout, in the website's colours (packages/ui/src/styles/tokens.css):
 * canvas #F6F4EF, white card, brand #004488 buttons, ink #0B1A2C footer like the site footer.
 *
 * Email clients ignore most CSS, so this is tables and inline styles only, 600px wide and
 * fluid below that. Every dynamic value goes through `esc()`; nothing here trusts its input.
 */
import { SOCIAL_LINKS } from '@24f/shared';

export type Tone =
  'success' | 'warning' | 'danger' | 'info' | 'brand' | 'neutral';

export interface EmailDetail {
  label: string;
  value: string;
  /** Larger, bold value (the amount line). */
  strong?: boolean;
}

export interface EmailContent {
  subject: string;
  /** Inbox preview line. Defaults to the first paragraph. */
  preheader?: string;
  badge?: { label: string; tone: Tone };
  heading: string;
  /** Recipient's first name for the greeting; omitted → "Hi there,". */
  name?: string | null;
  paragraphs: string[];
  details?: EmailDetail[];
  /** Highlighted box: a reason, a quoted message, a next step. Line breaks are kept. */
  note?: { title?: string; text: string; tone: Tone };
  /** Absolute URL. */
  cta?: { label: string; url: string };
  /** Small print under the button. */
  footnote?: string;
}

export interface LayoutContext {
  webUrl: string;
  assetUrl: string;
  supportEmail: string;
  /** Why this person got the email (footer). */
  reason?: string;
}

const C = {
  canvas: '#F6F4EF',
  surface: '#FFFFFF',
  subtle: '#FCFBF8',
  border: '#E0DCD3',
  borderSubtle: '#EDEAE3',
  text: '#0B1A2C',
  text2: '#4D4A44',
  text3: '#6D6961',
  brand: '#004488',
  inverse: '#0B1A2C',
  inverseText: '#FFFFFF',
  inverseText2: '#C9C4B9',
  inverseLink: '#86AED6',
  inverseBorder: '#2C3A4B',
};

const TONES: Record<Tone, { bg: string; fg: string; bar: string }> = {
  success: { bg: '#ECFDF3', fg: '#067647', bar: '#12B76A' },
  warning: { bg: '#FFFAEB', fg: '#B54708', bar: '#F79009' },
  danger: { bg: '#FEF3F2', fg: '#B42318', bar: '#F04438' },
  info: { bg: '#F0F9FF', fg: '#0086C9', bar: '#0086C9' },
  brand: { bg: '#EEF4FA', fg: '#004488', bar: '#004488' },
  neutral: { bg: '#EDEAE3', fg: '#4D4A44', bar: '#C9C4B9' },
};

const SANS =
  "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const DISPLAY =
  "'Bricolage Grotesque',Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";

export function esc(s: string | number | null | undefined): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Escaped text with line breaks kept. */
const multiline = (s: string) => esc(s).replace(/\r?\n/g, '<br>');

function badge(b: NonNullable<EmailContent['badge']>) {
  const t = TONES[b.tone];
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px 0;"><tr><td style="background:${t.bg};color:${t.fg};border-radius:999px;padding:4px 12px;font:600 12px/16px ${SANS};letter-spacing:0.2px;">&#9679;&nbsp;${esc(b.label)}</td></tr></table>`;
}

function details(rows: EmailDetail[]) {
  const trs = rows
    .map(
      (r, i) =>
        `<tr><td style="padding:12px 16px;${i ? `border-top:1px solid ${C.borderSubtle};` : ''}font:400 14px/20px ${SANS};color:${C.text3};vertical-align:top;" width="42%">${esc(r.label)}</td><td align="right" style="padding:12px 16px;${i ? `border-top:1px solid ${C.borderSubtle};` : ''}font:${r.strong ? `700 18px/24px ${DISPLAY}` : `600 14px/20px ${SANS}`};color:${C.text};text-align:right;vertical-align:top;word-break:break-word;">${esc(r.value)}</td></tr>`,
    )
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px 0;background:${C.subtle};border:1px solid ${C.border};border-radius:10px;border-collapse:separate;">${trs}</table>`;
}

function note(n: NonNullable<EmailContent['note']>) {
  const t = TONES[n.tone];
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px 0;"><tr><td style="background:${t.bg};border-left:4px solid ${t.bar};border-radius:6px;padding:14px 16px;">${n.title ? `<p style="margin:0 0 4px 0;font:600 14px/20px ${SANS};color:${t.fg};">${esc(n.title)}</p>` : ''}<p style="margin:0;font:400 14px/22px ${SANS};color:${C.text};">${multiline(n.text)}</p></td></tr></table>`;
}

function button(cta: NonNullable<EmailContent['cta']>) {
  const href = esc(cta.url);
  // Bulletproof button: VML for Outlook, a padded link everywhere else.
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 8px 0;"><tr><td align="center" bgcolor="${C.brand}" style="border-radius:10px;">
<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" href="${href}" style="height:44px;v-text-anchor:middle;width:220px;" arcsize="23%" stroke="f" fillcolor="${C.brand}"><center style="color:#ffffff;font-family:Arial,sans-serif;font-size:15px;font-weight:bold;">${esc(cta.label)}</center></v:roundrect><![endif]-->
<!--[if !mso]><!--><a href="${href}" target="_blank" style="display:inline-block;padding:12px 24px;font:600 15px/20px ${SANS};color:#ffffff;text-decoration:none;border-radius:10px;background:${C.brand};">${esc(cta.label)}&nbsp;&rarr;</a><!--<![endif]-->
</td></tr></table>`;
}

export function renderHtml(c: EmailContent, ctx: LayoutContext): string {
  const web = ctx.webUrl.replace(/\/$/, '');
  const support = esc(ctx.supportEmail);
  const greeting = c.name ? `Hi ${esc(c.name)},` : 'Hi there,';
  const preheader = c.preheader ?? c.paragraphs[0] ?? c.heading;
  const link = (path: string, label: string) =>
    `<a href="${esc(web + path)}" target="_blank" style="color:${C.inverseLink};text-decoration:none;">${label}</a>`;

  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light">
<title>${esc(c.subject)}</title>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
  body{margin:0;padding:0;-webkit-text-size-adjust:100%;}
  a{color:${C.brand};}
  @media only screen and (max-width:620px){
    .px{padding-left:20px!important;padding-right:20px!important;}
    .h1{font-size:22px!important;line-height:30px!important;}
  }
</style>
</head>
<body style="margin:0;padding:0;background:${C.canvas};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all;">${esc(preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.canvas};">
<tr><td align="center" style="padding:32px 12px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
    <tr><td class="px" style="padding:0 8px 20px 8px;">
      <a href="${esc(web)}" target="_blank" style="text-decoration:none;"><img src="${esc(ctx.assetUrl)}/email/logo.png" width="171" height="36" alt="24 Freelancing" style="display:block;border:0;outline:none;width:171px;height:36px;font:700 20px/36px ${DISPLAY};color:${C.brand};"></a>
    </td></tr>
    <tr><td style="background:${C.surface};border:1px solid ${C.border};border-radius:16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr><td style="height:4px;line-height:4px;font-size:0;background:${C.brand};border-radius:16px 16px 0 0;">&nbsp;</td></tr>
        <tr><td class="px" style="padding:32px 40px 32px 40px;">
          ${c.badge ? badge(c.badge) : ''}
          <h1 class="h1" style="margin:0 0 16px 0;font:700 26px/34px ${DISPLAY};letter-spacing:-0.4px;color:${C.text};">${esc(c.heading)}</h1>
          <p style="margin:0 0 12px 0;font:400 16px/24px ${SANS};color:${C.text};">${greeting}</p>
          ${c.paragraphs.map((p) => `<p style="margin:0 0 16px 0;font:400 16px/24px ${SANS};color:${C.text2};">${multiline(p)}</p>`).join('')}
          ${c.details?.length ? details(c.details) : ''}
          ${c.note ? note(c.note) : ''}
          ${c.cta ? button(c.cta) : ''}
          ${c.footnote ? `<p style="margin:16px 0 0 0;font:400 13px/20px ${SANS};color:${C.text3};">${multiline(c.footnote)}</p>` : ''}
        </td></tr>
      </table>
    </td></tr>
    <tr><td style="padding-top:16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.inverse};border-radius:16px;">
        <tr><td class="px" style="padding:28px 40px;">
          <p style="margin:0 0 4px 0;font:600 15px/22px ${SANS};color:${C.inverseText};">Questions? We&rsquo;re here to help.</p>
          <p style="margin:0 0 16px 0;font:400 14px/22px ${SANS};color:${C.inverseText2};">Email our support team at <a href="mailto:${support}" style="color:${C.inverseLink};font-weight:600;text-decoration:underline;">${support}</a> or visit the ${link('/help', 'Help center')}.</p>
          <p style="margin:0 0 16px 0;font:400 14px/22px ${SANS};color:${C.inverseText2};">Follow us:&nbsp; ${SOCIAL_LINKS.map((s) => `<a href="${esc(s.url)}" target="_blank" style="color:${C.inverseLink};font-weight:600;text-decoration:none;">${esc(s.label)}</a>`).join(' &nbsp;&middot;&nbsp; ')}</p>
          <p style="margin:0;padding-top:16px;border-top:1px solid ${C.inverseBorder};font:400 12px/18px ${SANS};color:${C.inverseText2};">
            ${link('/help', 'Help center')} &nbsp;&middot;&nbsp; ${link('/legal/terms', 'Terms')} &nbsp;&middot;&nbsp; ${link('/legal/privacy', 'Privacy')}<br>
            ${ctx.reason ? `${esc(ctx.reason)}<br>` : ''}&copy; ${new Date().getFullYear()} 24 Freelancing. All rights reserved.
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
}

/** Plain-text part: same content, read top to bottom. */
export function renderText(c: EmailContent, ctx: LayoutContext): string {
  const out: string[] = [];
  if (c.badge) out.push(`[${c.badge.label}]`);
  out.push(c.heading, '', c.name ? `Hi ${c.name},` : 'Hi there,', '');
  for (const p of c.paragraphs) out.push(p, '');
  if (c.details?.length) {
    for (const d of c.details) out.push(`${d.label}: ${d.value}`);
    out.push('');
  }
  if (c.note)
    out.push(...(c.note.title ? [`${c.note.title}:`] : []), c.note.text, '');
  if (c.cta) out.push(`${c.cta.label}: ${c.cta.url}`, '');
  if (c.footnote) out.push(c.footnote, '');
  out.push(
    '—',
    `Questions? Email ${ctx.supportEmail} or visit ${ctx.webUrl.replace(/\/$/, '')}/help`,
    `Follow us: ${SOCIAL_LINKS.map((s) => `${s.label} ${s.url}`).join(' | ')}`,
  );
  if (ctx.reason) out.push(ctx.reason);
  out.push(`© ${new Date().getFullYear()} 24 Freelancing`);
  return out.join('\n');
}
