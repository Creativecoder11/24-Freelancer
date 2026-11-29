import { SUPPORT_EMAIL } from '@24f/shared';
import {
  renderHtml,
  renderText,
  type LayoutContext,
} from '../src/modules/mail/mail-layout';
import {
  EMAIL_TEMPLATES,
  buildNotificationEmail,
  otpEmail,
  supportReply,
  supportTicketReceived,
  ticketId,
} from '../src/modules/mail/email-templates';

const ctx: LayoutContext = {
  webUrl: 'https://24freelancing.com',
  assetUrl: 'https://24freelancing.com',
  supportEmail: SUPPORT_EMAIL,
  reason: 'You have an account.',
};

const fullVars = {
  amount: '$25.00',
  ref: 'DP-00042',
  wd_ref: 'WD-00007',
  method: 'bKash ••123',
  charge: '৳3,050.00',
  expires: 'Nov 29, 18:30 (GMT+6)',
  trx_id: 'BK123XYZ',
  balance: '$40.00',
  fee: '$1.00',
  reason: 'Transaction ID not found',
  last3: '123',
  job: 'Follow our page',
  reward: '$0.120',
  employer: 'Shelfwise',
  review_due: 'Dec 1, 10:00 (GMT+6)',
  deadline: 'Nov 30, 10:00 (GMT+6)',
  dispute_ref: 'DS-00003',
  auto: '1',
};

describe('email templates', () => {
  it.each(Object.keys(EMAIL_TEMPLATES))(
    '%s renders with the support footer and the CTA',
    (type) => {
      const body = buildNotificationEmail(type, {
        title: 'Title',
        body: 'Body',
        url: 'https://24freelancing.com/x',
        v: fullVars,
      });
      expect(body).not.toBeNull();
      const html = renderHtml({ ...body!, name: 'Rahim' }, ctx);
      const text = renderText({ ...body!, name: 'Rahim' }, ctx);
      expect(body!.subject.length).toBeGreaterThan(3);
      expect(html).toContain(`mailto:${SUPPORT_EMAIL}`);
      expect(html).toContain(`>${SUPPORT_EMAIL}</a>`);
      expect(html).toContain('https://24freelancing.com/email/logo.png');
      expect(html).toContain('Hi Rahim,');
      expect(html).toContain('href="https://24freelancing.com/x"');
      expect(text).toContain(SUPPORT_EMAIL);
      expect(text).toContain('https://24freelancing.com/x');
    },
  );

  it('only emails the types it has templates for', () => {
    expect(
      buildNotificationEmail('kyc_verified', {
        title: 't',
        body: 'b',
        url: null,
        v: {},
      }),
    ).toBeNull();
    expect(
      buildNotificationEmail('toString', {
        title: 't',
        body: 'b',
        url: null,
        v: {},
      }),
    ).toBeNull();
  });

  it('drops detail rows whose value is missing instead of printing blanks', () => {
    const body = buildNotificationEmail('withdrawal_requested', {
      title: '',
      body: '',
      url: null,
      v: { amount: '$5.00' },
    })!;
    expect(body.details).toEqual([
      { label: 'Amount', value: '$5.00', strong: true },
    ]);
    expect(body.cta).toBeUndefined();
  });

  it('shows the reason box for rejections and fix requests', () => {
    const rej = buildNotificationEmail('withdrawal_rejected', {
      title: '',
      body: '',
      url: null,
      v: fullVars,
    })!;
    expect(rej.note).toEqual({
      title: 'Reason',
      text: 'Transaction ID not found',
      tone: 'danger',
    });
    const fix = buildNotificationEmail('submission_needs_fix', {
      title: '',
      body: '',
      url: null,
      v: fullVars,
    })!;
    expect(fix.badge).toEqual({ label: 'Revision requested', tone: 'warning' });
    expect(fix.note?.title).toBe('What to fix');
  });

  it('escapes everything user-controlled', () => {
    const body = buildNotificationEmail('submission_rejected', {
      title: '',
      body: '',
      url: 'https://24freelancing.com/t?a=1&b="2"',
      v: {
        job: '<script>alert(1)</script>',
        reason: '<img src=x onerror=alert(1)>',
        employer: 'A & B',
      },
    })!;
    const html = renderHtml({ ...body, name: '<b>Eve</b>' }, ctx);
    expect(html).not.toContain('<script>alert');
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<b>Eve</b>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('A &amp; B');
    expect(html).toContain(
      'href="https://24freelancing.com/t?a=1&amp;b=&quot;2&quot;"',
    );
  });

  it('builds support-ticket mail with a stable ticket ID', () => {
    const id = '01936f2e-1c2b-7a3d-9f00-abcdef123456';
    expect(ticketId(id)).toBe('TK-EF123456');
    const received = supportTicketReceived({
      ticket: ticketId(id),
      topic: 'Payments & withdrawals',
      message: 'Where is my\npayout?',
      received: 'Nov 29, 10:00 (GMT+6)',
      url: 'https://24freelancing.com/help',
    });
    expect(received.subject).toBe('We received your message [TK-EF123456]');
    const html = renderHtml(received, ctx);
    expect(html).toContain('Where is my<br>payout?');
    const reply = supportReply({
      ticket: 'TK-EF123456',
      reply: 'It was sent today.',
      original: 'Where is my payout?',
      url: 'https://24freelancing.com/help',
    });
    expect(reply.subject).toBe(
      'Re: Your message to 24 Freelancing [TK-EF123456]',
    );
    expect(reply.paragraphs).toEqual(['It was sent today.']);
  });

  it('renders the OTP code as the headline detail', () => {
    const b = otpEmail({
      code: '482913',
      purpose: 'to verify your account',
      minutes: 10,
    });
    expect(b.subject).toContain('482913');
    expect(b.details?.[0]).toEqual({
      label: 'Code',
      value: '482913',
      strong: true,
    });
  });
});
