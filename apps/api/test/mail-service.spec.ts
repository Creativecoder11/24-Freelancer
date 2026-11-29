jest.mock('nodemailer', () => {
  const sendMail = jest.fn();
  const verify = jest.fn().mockResolvedValue(true);
  const close = jest.fn();
  return {
    createTransport: jest.fn(() => ({ sendMail, verify, close })),
    __mock: { sendMail, verify, close },
  };
});

import * as nodemailer from 'nodemailer';
import { SUPPORT_EMAIL } from '@24f/shared';
import { resetEnvCache } from '../src/config/env';
import { MailService, isTransient } from '../src/modules/mail/mail.service';
import { supportReply } from '../src/modules/mail/email-templates';

const mock = (nodemailer as unknown as { __mock: { sendMail: jest.Mock } })
  .__mock;
const createTransport = nodemailer.createTransport as unknown as jest.Mock;

interface SentMessage {
  from: string;
  to: string | { name: string; address: string };
  replyTo: string;
  subject: string;
  html: string;
  inReplyTo?: string;
  references?: string[];
  headers: Record<string, string>;
}
const sent = (i = 0) => (mock.sendMail.mock.calls[i] as [SentMessage])[0];

type User = {
  email: string | null;
  fullName: string | null;
  emailStatus: string;
} | null;

function service(
  user: User = {
    email: 'rahim@gmail.com',
    fullName: 'Rahim Uddin',
    emailStatus: 'ok',
  },
  committed = true,
) {
  const prisma = {
    db: {
      user: { findUnique: jest.fn().mockResolvedValue(user) },
      notification: {
        findUnique: jest
          .fn()
          .mockResolvedValue(committed ? { id: 'n1' } : null),
      },
    },
  };
  return { svc: new MailService(prisma as never), prisma };
}

/** Runs the background queue to the end (advancing fake timers when they are on). */
async function drain(svc: MailService, fakeTimers = false) {
  const inFlight = (svc as unknown as { inFlight: Set<Promise<unknown>> })
    .inFlight;
  for (let i = 0; i < 200 && inFlight.size; i++) {
    if (fakeTimers) await jest.advanceTimersByTimeAsync(5_000);
    else await Promise.allSettled([...inFlight]);
  }
}

const SMTP = {
  EMAIL_PROVIDER: 'smtp',
  SMTP_HOST: 'smtp.zoho.com',
  SMTP_USER: 'no-reply@24freelancing.com',
  SMTP_PASS: 'pw',
};
function useEnv(vars: Record<string, string>) {
  Object.assign(process.env, vars);
  resetEnvCache();
}

const approved = {
  userId: 'u1',
  type: 'task_approved',
  title: 'Task approved · +$0.120',
  body: 'b',
  linkPath: '/worker/tasks/SB-000001',
  vars: { job: 'Follow our page', reward: '$0.120', ref: 'SB-000001' },
};

beforeEach(() => {
  jest.clearAllMocks();
  mock.sendMail.mockResolvedValue({ messageId: 'x' });
});
afterEach(() => {
  jest.useRealTimers();
  useEnv({
    EMAIL_PROVIDER: 'log',
    SMTP_HOST: '',
    SMTP_USER: '',
    SMTP_PASS: '',
    SUPPORT_SMTP_USER: '',
    SUPPORT_SMTP_PASS: '',
  });
});

describe('MailService', () => {
  it('returns immediately and never throws, even when SMTP fails', async () => {
    useEnv(SMTP);
    mock.sendMail.mockRejectedValue(
      Object.assign(new Error('bad auth'), { code: 'EAUTH' }),
    );
    const { svc } = service();
    expect(svc.notification(approved)).toBeUndefined();
    expect(mock.sendMail).not.toHaveBeenCalled(); // nothing ran synchronously
    await drain(svc);
    expect(mock.sendMail).toHaveBeenCalledTimes(1); // auth errors are not retried
  });

  it('logs instead of sending with the log driver', async () => {
    const { svc, prisma } = service();
    svc.notification(approved);
    await drain(svc);
    expect(prisma.db.user.findUnique).toHaveBeenCalled();
    expect(createTransport).not.toHaveBeenCalled();
  });

  it('sends notices from EMAIL_FROM with Reply-To support@', async () => {
    useEnv(SMTP);
    const { svc } = service();
    svc.notification(approved);
    await drain(svc);
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'smtp.zoho.com',
        port: 465,
        secure: true,
        auth: { user: 'no-reply@24freelancing.com', pass: 'pw' },
      }),
    );
    const msg = sent();
    expect(msg.from).toBe('24 Freelancing <no-reply@24freelancing.com>');
    expect(msg.replyTo).toBe(SUPPORT_EMAIL);
    expect(msg.to).toEqual({ name: 'Rahim', address: 'rahim@gmail.com' });
    expect(msg.subject).toBe('Task approved · +$0.120');
    expect(msg.headers['Auto-Submitted']).toBe('auto-generated');
    expect(msg.html).toContain(`mailto:${SUPPORT_EMAIL}`);
    expect(msg.html).toContain(
      'https://24freelancing.test/worker/tasks/SB-000001',
    );
  });

  it('ignores types without a template', async () => {
    useEnv(SMTP);
    const { svc, prisma } = service();
    svc.notification({ ...approved, type: 'kyc_verified' });
    await drain(svc);
    expect(prisma.db.user.findUnique).not.toHaveBeenCalled();
    expect(mock.sendMail).not.toHaveBeenCalled();
  });

  it.each([
    ['no email on file', { email: null, fullName: 'A', emailStatus: 'ok' }],
    [
      'bouncing address',
      { email: 'a@gmail.com', fullName: 'A', emailStatus: 'bouncing' },
    ],
    [
      'reserved demo domain',
      { email: 'demo@example.com', fullName: 'A', emailStatus: 'ok' },
    ],
    [
      '.example domain',
      { email: 'ops@shelfwise.example', fullName: 'A', emailStatus: 'ok' },
    ],
    ['deleted user', null],
  ])('skips %s', async (_label, user) => {
    useEnv(SMTP);
    const { svc } = service(user);
    svc.notification(approved);
    await drain(svc);
    expect(mock.sendMail).not.toHaveBeenCalled();
  });

  it('waits for the transaction: no email when the notice never commits', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
    useEnv(SMTP);
    const { svc, prisma } = service(undefined, false);
    svc.notification({ ...approved, notificationId: 'n1', inTx: true });
    await drain(svc, true);
    expect(prisma.db.notification.findUnique).toHaveBeenCalledTimes(5);
    expect(mock.sendMail).not.toHaveBeenCalled();
  });

  it('sends once the notice is committed', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
    useEnv(SMTP);
    const { svc, prisma } = service();
    prisma.db.notification.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValue({ id: 'n1' });
    svc.notification({ ...approved, notificationId: 'n1', inTx: true });
    await drain(svc, true);
    expect(mock.sendMail).toHaveBeenCalledTimes(1);
  });

  it('retries temporary SMTP failures', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
    useEnv(SMTP);
    mock.sendMail
      .mockRejectedValueOnce(
        Object.assign(new Error('try later'), { responseCode: 421 }),
      )
      .mockRejectedValueOnce(
        Object.assign(new Error('reset'), { code: 'ECONNECTION' }),
      );
    const { svc } = service();
    svc.notification(approved);
    await drain(svc, true);
    expect(mock.sendMail).toHaveBeenCalledTimes(3);
  });

  it('sends support mail from support@ through its own login, threaded by ticket', async () => {
    useEnv({
      ...SMTP,
      SUPPORT_SMTP_USER: 'support@24freelancing.com',
      SUPPORT_SMTP_PASS: 'spw',
    });
    const { svc } = service();
    const thread = svc.ticketMessageId('0193-abc');
    expect(thread).toBe('<ticket-0193-abc@24freelancing.com>');
    svc.support(
      'karim@gmail.com',
      supportReply({
        ticket: 'TK-1',
        reply: 'Hello',
        original: 'Hi',
        url: 'https://24freelancing.com/help',
      }),
      { name: 'Karim Ahmed', tag: 'support_reply', inReplyTo: thread },
    );
    await drain(svc);
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        auth: { user: 'support@24freelancing.com', pass: 'spw' },
      }),
    );
    const msg = sent();
    expect(msg.from).toBe(`24 Freelancing Support <${SUPPORT_EMAIL}>`);
    expect(msg.replyTo).toBe(SUPPORT_EMAIL);
    expect(msg.inReplyTo).toBe(thread);
    expect(msg.references).toEqual([thread]);
    expect(msg.headers['Auto-Submitted']).toBeUndefined();
  });

  it('falls back to the main login for support mail, still replying to support@', async () => {
    useEnv(SMTP);
    const { svc } = service();
    svc.support(
      'karim@gmail.com',
      supportReply({
        ticket: 'TK-1',
        reply: 'Hello',
        original: 'Hi',
        url: 'u',
      }),
      { tag: 'support_reply' },
    );
    await drain(svc);
    const msg = sent();
    expect(msg.from).toBe('24 Freelancing <no-reply@24freelancing.com>');
    expect(msg.replyTo).toBe(SUPPORT_EMAIL);
  });
});

describe('isTransient', () => {
  it.each([
    [{ responseCode: 421 }, true],
    [{ responseCode: 451 }, true],
    [{ code: 'ETIMEDOUT' }, true],
    [{ responseCode: 550 }, false],
    [{ code: 'EAUTH', responseCode: 454 }, false],
    [new Error('x'), false],
  ])('%j → %s', (e, want) => expect(isTransient(e)).toBe(want));
});
