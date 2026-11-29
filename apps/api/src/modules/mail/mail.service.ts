import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { createTransport, type Mail } from 'nodemailer';
import { maskEmail } from '@24f/shared';
import { getEnv } from '../../config/env';
import { PrismaService } from '../../common/prisma.service';
import { renderHtml, renderText, type LayoutContext } from './mail-layout';
import {
  buildNotificationEmail,
  hasEmailTemplate,
  type EmailBody,
  type Vars,
} from './email-templates';

export interface NotificationEmail {
  userId: string;
  type: string;
  title?: string;
  body?: string;
  linkPath?: string | null;
  vars?: Vars;
  /** The in-app row this email belongs to. With `inTx`, the email waits until that row is committed. */
  notificationId?: string;
  /** The notice was written inside a caller's transaction that may still roll back. */
  inTx?: boolean;
}

type Sender = 'notice' | 'support';

interface Outgoing {
  to: string;
  name?: string | null;
  body: EmailBody;
  sender: Sender;
  reason: string;
  /** For logs only. */
  tag: string;
  messageId?: string;
  inReplyTo?: string;
}

/** Waits before each look for the committed notification row (ms). ~45 s in total. */
const COMMIT_WAITS = [250, 1_000, 3_000, 10_000, 30_000];
/** Waits before each retry of a temporary SMTP failure (ms). */
const RETRY_WAITS = [5_000, 30_000, 120_000];
const TRANSIENT_CODES = new Set([
  'ECONNECTION',
  'ETIMEDOUT',
  'ESOCKET',
  'EDNS',
  'ECONNRESET',
  'ECONNREFUSED',
  'EPIPE',
]);

/** Addresses that can never receive mail (demo fixtures, tests), RFC 2606 / 6761. */
const UNDELIVERABLE =
  /@(?:[^@]*\.)?(?:example\.(?:com|net|org)|example|test|invalid|local|localhost)$/i;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Transactional email (Doc 11 §7.4). Every public method returns at once and sends in the
 * background: a slow or broken SMTP server never delays or fails the request that caused the
 * email. Failures are logged, temporary ones retried a few times.
 *
 * Drivers: EMAIL_PROVIDER=smtp sends through SMTP_*; anything else logs the email instead.
 * Notices go out as EMAIL_FROM; support-ticket mail as SUPPORT_EMAIL_FROM (through its own
 * SUPPORT_SMTP_* login when set). Every email carries Reply-To: SUPPORT_EMAIL.
 */
@Injectable()
export class MailService implements OnModuleDestroy {
  private readonly log = new Logger('Mail');
  private transports = new Map<Sender, Mail>();
  private readonly inFlight = new Set<Promise<unknown>>();

  constructor(private readonly prisma: PrismaService) {}

  get enabled(): boolean {
    return getEnv().EMAIL_PROVIDER === 'smtp';
  }

  // ---------------------------------------------------------------------------------------
  // Public API (all fire-and-forget)
  // ---------------------------------------------------------------------------------------

  /** Emails a user about a notification type that has a template; other types are ignored. */
  notification(n: NotificationEmail): void {
    if (!hasEmailTemplate(n.type)) return;
    this.background(`notice ${n.type}`, async () => {
      if (
        n.inTx &&
        n.notificationId &&
        !(await this.committed(n.notificationId))
      ) {
        this.log.debug(
          `skip ${n.type}: notification ${n.notificationId} never committed`,
        );
        return;
      }
      const user = await this.prisma.db.user.findUnique({
        where: { id: n.userId },
        select: { email: true, fullName: true, emailStatus: true },
      });
      if (!user?.email || user.emailStatus !== 'ok') return;
      const env = getEnv();
      const url = n.linkPath
        ? `${env.WEB_APP_URL.replace(/\/$/, '')}${n.linkPath.startsWith('/') ? '' : '/'}${n.linkPath}`
        : null;
      const body = buildNotificationEmail(n.type, {
        title: n.title ?? '',
        body: n.body ?? '',
        url,
        v: n.vars ?? {},
      });
      if (!body) return;
      await this.deliver({
        to: user.email,
        name: firstName(user.fullName),
        body,
        sender: 'notice',
        reason:
          'You’re receiving this email because you have a 24 Freelancing account.',
        tag: n.type,
      });
    });
  }

  /** Support-ticket mail (confirmation, agent reply) to any address, sent as support@. */
  support(
    to: string,
    body: EmailBody,
    opts: {
      name?: string | null;
      tag: string;
      messageId?: string;
      inReplyTo?: string;
    },
  ): void {
    this.background(`support ${opts.tag}`, () =>
      this.deliver({
        to,
        name: firstName(opts.name),
        body,
        sender: 'support',
        reason:
          'You’re receiving this email because you contacted 24 Freelancing support.',
        tag: opts.tag,
        messageId: opts.messageId,
        inReplyTo: opts.inReplyTo,
      }),
    );
  }

  /** One-time codes. Sent in the background like everything else. */
  otp(to: string, body: EmailBody): void {
    this.background('otp', () =>
      this.deliver({
        to,
        body,
        sender: 'notice',
        reason:
          'You’re receiving this email because someone entered this address on 24 Freelancing.',
        tag: 'otp',
      }),
    );
  }

  /** Message-ID shared by a ticket's confirmation and replies, so mail apps thread them. */
  ticketMessageId(contactMessageId: string): string {
    const domain = getEnv().SUPPORT_EMAIL.split('@')[1] ?? '24freelancing.com';
    return `<ticket-${contactMessageId}@${domain}>`;
  }

  /** Checks the SMTP logins (no mail is sent). For scripts and health checks. */
  async verify(): Promise<Record<Sender, string>> {
    const out = {} as Record<Sender, string>;
    for (const s of ['notice', 'support'] as const) {
      try {
        const t = this.transport(s);
        out[s] = t ? ((await t.verify()) ? 'ok' : 'failed') : 'not configured';
      } catch (e) {
        out[s] = `failed: ${errText(e)}`;
      }
    }
    return out;
  }

  /** Gives queued emails up to 10 s to finish on shutdown. */
  async onModuleDestroy() {
    let timer: NodeJS.Timeout | undefined;
    const cap = new Promise<void>((r) => (timer = setTimeout(r, 10_000)));
    await Promise.race([Promise.allSettled([...this.inFlight]), cap]);
    clearTimeout(timer);
    for (const t of this.transports.values()) t.close();
    this.transports.clear();
  }

  // ---------------------------------------------------------------------------------------
  // Internals
  // ---------------------------------------------------------------------------------------

  private background(label: string, fn: () => Promise<void>) {
    const p = new Promise<void>((resolve) => setImmediate(resolve))
      .then(fn)
      .catch((e) => this.log.error(`${label} failed: ${errText(e)}`))
      .finally(() => this.inFlight.delete(p));
    this.inFlight.add(p);
  }

  /** True once the notification row is visible outside the transaction that wrote it. */
  private async committed(id: string): Promise<boolean> {
    for (const wait of COMMIT_WAITS) {
      await sleep(wait);
      if (
        await this.prisma.db.notification.findUnique({
          where: { id },
          select: { id: true },
        })
      )
        return true;
    }
    return false;
  }

  private layout(reason: string): LayoutContext {
    const env = getEnv();
    const web = env.WEB_APP_URL.replace(/\/$/, '');
    // Mail apps can't load images from a developer's machine; use the live site's logo there.
    const assetUrl = /\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:|\/|$)/.test(web)
      ? 'https://24freelancing.com'
      : web;
    return { webUrl: web, assetUrl, supportEmail: env.SUPPORT_EMAIL, reason };
  }

  /** Renders and sends one email, retrying temporary SMTP failures. */
  async deliver(m: Outgoing): Promise<void> {
    const env = getEnv();
    if (UNDELIVERABLE.test(m.to)) {
      this.log.debug(`skip ${m.tag} → ${maskEmail(m.to)}: reserved domain`);
      return;
    }
    const content = { ...m.body, name: m.name };
    const ctx = this.layout(m.reason);
    const html = renderHtml(content, ctx);
    const text = renderText(content, ctx);

    const transport = this.transport(m.sender);
    if (!transport) {
      this.log.log(
        `[email:${env.EMAIL_PROVIDER}] ${m.tag} → ${maskEmail(m.to)} "${m.body.subject}" (not sent: EMAIL_PROVIDER is not smtp)`,
      );
      return;
    }
    const supportLogin = m.sender === 'support' && !!env.SUPPORT_SMTP_USER;
    const message = {
      from: supportLogin ? env.SUPPORT_EMAIL_FROM : env.EMAIL_FROM,
      to: m.name ? { name: m.name, address: m.to } : m.to,
      replyTo: env.SUPPORT_EMAIL,
      subject: m.body.subject,
      html,
      text,
      ...(m.messageId ? { messageId: m.messageId } : {}),
      ...(m.inReplyTo
        ? { inReplyTo: m.inReplyTo, references: [m.inReplyTo] }
        : {}),
      headers:
        m.sender === 'notice'
          ? {
              'Auto-Submitted': 'auto-generated',
              'X-Auto-Response-Suppress': 'OOF, AutoReply',
            }
          : {},
    };

    for (let attempt = 0; ; attempt++) {
      try {
        await transport.sendMail(message);
        this.log.log(`sent ${m.tag} → ${maskEmail(m.to)}`);
        return;
      } catch (e) {
        const retry = attempt < RETRY_WAITS.length && isTransient(e);
        this.log.warn(
          `send ${m.tag} → ${maskEmail(m.to)} failed (attempt ${attempt + 1}${retry ? ', will retry' : ''}): ${errText(e)}`,
        );
        if (!retry) throw e;
        await sleep(RETRY_WAITS[attempt]);
      }
    }
  }

  /** SMTP transport per sender, created on first use. Null when not sending (log driver). */
  private transport(sender: Sender): Mail | null {
    const env = getEnv();
    if (env.EMAIL_PROVIDER !== 'smtp' || !env.SMTP_HOST) return null;
    const useSupport = sender === 'support' && !!env.SUPPORT_SMTP_USER;
    const key: Sender = useSupport ? 'support' : 'notice';
    let t = this.transports.get(key);
    if (!t) {
      t = createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE,
        auth: useSupport
          ? { user: env.SUPPORT_SMTP_USER!, pass: env.SUPPORT_SMTP_PASS! }
          : { user: env.SMTP_USER!, pass: env.SMTP_PASS! },
        pool: true,
        maxConnections: 2,
        connectionTimeout: 15_000,
        greetingTimeout: 15_000,
        socketTimeout: 30_000,
      });
      this.transports.set(key, t);
    }
    return t;
  }
}

function firstName(full: string | null | undefined): string | null {
  const f = (full ?? '').trim().split(/\s+/)[0];
  return f ? f.slice(0, 40) : null;
}

function errText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** Network trouble and 4xx SMTP replies are temporary; 5xx and auth errors are not. */
export function isTransient(e: unknown): boolean {
  const err = e as { code?: string; responseCode?: number };
  if (err?.code === 'EAUTH') return false;
  if (err?.code && TRANSIENT_CODES.has(err.code)) return true;
  return (
    typeof err?.responseCode === 'number' &&
    err.responseCode >= 400 &&
    err.responseCode < 500
  );
}

export { UNDELIVERABLE as UNDELIVERABLE_ADDRESS };
