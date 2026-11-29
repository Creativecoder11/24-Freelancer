/**
 * Dev tool for transactional email.
 *
 *   pnpm --filter @24f/api email:preview                    writes every template to .storage/email-preview/
 *   pnpm --filter @24f/api email:preview --verify           checks the SMTP logins in .env (sends nothing)
 *   pnpm --filter @24f/api email:preview --send you@x.com   sends one sample (task_approved) through SMTP
 *   pnpm --filter @24f/api email:preview --send you@x.com withdrawal_paid
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { getEnv } from '../src/config/env';
import { renderHtml, type LayoutContext } from '../src/modules/mail/mail-layout';
import { EMAIL_TEMPLATES, buildNotificationEmail, otpEmail, supportReply, supportTicketReceived, type EmailBody } from '../src/modules/mail/email-templates';
import { MailService } from '../src/modules/mail/mail.service';

const SAMPLE = {
  amount: '$25.00',
  ref: 'DP-00042',
  wd_ref: 'WD-00007',
  method: 'bKash ••123',
  charge: '৳3,050.00',
  expires: 'Nov 29, 18:30 (GMT+6)',
  trx_id: 'BK7Q2LX9P1',
  balance: '$40.00',
  fee: '$1.00',
  reason: 'We couldn’t find this transaction ID in our bKash statement.',
  last3: '123',
  job: 'Follow our Facebook page and like the pinned post',
  reward: '$0.120',
  employer: 'Shelfwise',
  review_due: 'Dec 1, 10:00 (GMT+6)',
  deadline: 'Nov 30, 10:00 (GMT+6)',
  dispute_ref: 'DS-00003',
  auto: '1',
};

function samples(web: string): Record<string, EmailBody> {
  const out: Record<string, EmailBody> = {};
  for (const type of Object.keys(EMAIL_TEMPLATES)) {
    const v = type.startsWith('deposit_') ? SAMPLE : { ...SAMPLE, ref: 'SB-000123' };
    const b = buildNotificationEmail(type, { title: `Sample · ${type}`, body: 'Sample body text from the in-app notice.', url: `${web}/worker/tasks/SB-000123`, v });
    if (b) out[type] = b;
  }
  out.support_ticket_received = supportTicketReceived({
    ticket: 'TK-EF123456',
    topic: 'Payments & withdrawals',
    message: 'I withdrew $12 to bKash yesterday and it still shows processing. Can you check?',
    received: 'Nov 29, 10:00 (GMT+6)',
    url: `${web}/help`,
  });
  out.support_reply = supportReply({
    ticket: 'TK-EF123456',
    reply: 'Thanks for waiting. Your withdrawal WD-00007 was paid this morning.\n\nIt can take a few minutes to show in bKash.',
    original: 'I withdrew $12 to bKash yesterday and it still shows processing. Can you check?',
    url: `${web}/help`,
  });
  out.otp = otpEmail({ code: '482913', purpose: 'to verify your account', minutes: 10 });
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  const env = getEnv();
  const web = env.WEB_APP_URL.replace(/\/$/, '');
  const mail = new MailService({} as never);

  if (args.includes('--verify')) {
    console.log(`EMAIL_PROVIDER=${env.EMAIL_PROVIDER}  SMTP_HOST=${env.SMTP_HOST ?? '(unset)'}:${env.SMTP_PORT}`);
    console.log(await mail.verify());
    await mail.onModuleDestroy();
    return;
  }

  const sendAt = args.indexOf('--send');
  if (sendAt >= 0) {
    const to = args[sendAt + 1];
    const type = args[sendAt + 2] ?? 'task_approved';
    const body = samples(web)[type];
    if (!to || !body) throw new Error(`usage: --send <address> [${Object.keys(samples(web)).join('|')}]`);
    if (env.EMAIL_PROVIDER !== 'smtp') console.warn('EMAIL_PROVIDER is not smtp: the email is only logged.');
    const sender = type.startsWith('support_') ? 'support' : 'notice';
    await mail.deliver({ to, name: 'Rahim', body: { ...body, subject: `[Test] ${body.subject}` }, sender, reason: 'This is a test email.', tag: `test ${type}` });
    await mail.onModuleDestroy();
    return;
  }

  const dir = path.resolve(__dirname, '../.storage/email-preview');
  // The logo is copied next to the previews so they render offline, before the web app is deployed.
  fs.mkdirSync(path.join(dir, 'email'), { recursive: true });
  fs.copyFileSync(path.resolve(__dirname, '../../web/public/email/logo.png'), path.join(dir, 'email/logo.png'));
  const ctx: LayoutContext = { webUrl: web, assetUrl: '.', supportEmail: env.SUPPORT_EMAIL, reason: 'You’re receiving this email because you have a 24 Freelancing account.' };
  const all = samples(web);
  for (const [type, body] of Object.entries(all)) fs.writeFileSync(path.join(dir, `${type}.html`), renderHtml({ ...body, name: 'Rahim' }, ctx));
  const index = `<!doctype html><meta charset="utf-8"><title>Email previews</title><body style="font:15px/1.6 system-ui;padding:24px"><h1>Email previews</h1><ul>${Object.entries(all)
    .map(([t, b]) => `<li><a href="${t}.html">${t}</a> — ${b.subject.replace(/</g, '&lt;')}</li>`)
    .join('')}</ul>`;
  fs.writeFileSync(path.join(dir, 'index.html'), index);
  console.log(`Wrote ${Object.keys(all).length} previews to ${dir}/index.html`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
