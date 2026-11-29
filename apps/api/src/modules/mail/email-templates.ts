import type { EmailContent, EmailDetail, Tone } from './mail-layout';

/**
 * Email content per notification type. A type is emailed only when it has an entry here
 * (and, for catalogue types, when the catalogue and the user's preferences allow it).
 *
 * Values arrive pre-formatted ("$25.00", "Oct 26, 10:15 (GMT+6)"); a missing value drops its
 * detail row instead of printing a blank, so a builder never fails on a partial `v`.
 */

export type Vars = Record<string, string | number | null | undefined>;
export interface TemplateInput {
  /** In-app title and body, used when a builder has nothing better. */
  title: string;
  body: string;
  /** Absolute link to the page the notice points at, or null. */
  url: string | null;
  v: Vars;
}
export type EmailBody = Omit<EmailContent, 'name'>;
type Builder = (i: TemplateInput) => EmailBody;

const s = (x: Vars[string]) =>
  x === null || x === undefined ? '' : String(x).trim();

function rows(
  ...r: [label: string, value: Vars[string], strong?: boolean][]
): EmailDetail[] {
  return r
    .filter(([, v]) => s(v))
    .map(([label, v, strong]) => ({
      label,
      value: s(v),
      ...(strong ? { strong } : {}),
    }));
}

const cta = (label: string, url: string | null) =>
  url ? { label, url } : undefined;
const reason = (text: Vars[string], title = 'Reason', tone: Tone = 'danger') =>
  s(text) ? { title, text: s(text), tone } : undefined;
const quoted = (job: Vars[string]) => (s(job) ? `“${s(job)}”` : 'your task');

// ----- Deposits (employer) ---------------------------------------------------------------

const deposit: Record<string, Builder> = {
  deposit_initiated: ({ v, url }) => ({
    subject: `Deposit ${s(v.ref)} started · ${s(v.amount)}`,
    badge: { label: 'Awaiting payment', tone: 'warning' },
    heading: 'Complete your deposit',
    paragraphs: [
      `You started a deposit of ${s(v.amount)}. Finish the payment${s(v.expires) ? ` by ${s(v.expires)}` : ''}, or the deposit expires and nothing is added to your balance.`,
    ],
    details: rows(
      ['Amount', v.amount, true],
      ['Reference', v.ref],
      ['Method', v.method],
      ['You pay', v.charge],
      ['Pay by', v.expires],
    ),
    cta: cta('View deposit', url),
    footnote:
      'Didn’t start this deposit? You can ignore it, as nothing is charged until you pay.',
  }),
  deposit_submitted: ({ v, url }) => ({
    subject: `Deposit ${s(v.ref)} received · under review`,
    badge: { label: 'Under review', tone: 'info' },
    heading: 'We’re checking your payment',
    paragraphs: [
      `Thanks, we received the details of your ${s(v.amount)} deposit. Our team checks the transaction and adds the funds to your balance once it’s confirmed.`,
    ],
    details: rows(
      ['Amount', v.amount, true],
      ['Reference', v.ref],
      ['Method', v.method],
      ['Transaction ID', v.trx_id],
      ['You sent', v.charge],
    ),
    cta: cta('View deposit', url),
    footnote:
      'We’ll email you again when the deposit is approved, or if we can’t match the payment.',
  }),
  deposit_completed: ({ v, url, title, body }) => ({
    subject: title,
    badge: { label: 'Completed', tone: 'success' },
    heading: 'Your deposit is complete',
    paragraphs: [
      s(v.amount)
        ? `${s(v.amount)} was added to your balance. You can use it for your jobs right away.`
        : body,
    ],
    details: rows(
      ['Amount', v.amount, true],
      ['Reference', v.ref],
      ['Method', v.method],
      ['Deposit balance', v.balance],
    ),
    cta: cta('View deposit', url),
  }),
  deposit_failed: ({ v, url, title, body }) => ({
    subject: title,
    badge: {
      label: /declin/i.test(title) ? 'Declined' : 'Failed',
      tone: 'danger',
    },
    heading: title,
    paragraphs: [
      s(v.ref)
        ? `Deposit ${s(v.ref)} could not be completed, so nothing was added to your balance.`
        : body,
    ],
    details: rows(
      ['Amount', v.amount, true],
      ['Reference', v.ref],
      ['Method', v.method],
    ),
    note: reason(v.reason),
    cta: cta('View deposit', url),
    footnote:
      'If you already sent the money, reply to this email with your transaction ID and we’ll look into it.',
  }),
  deposit_refunded: ({ v, url, title, body }) => ({
    subject: title,
    badge: { label: 'Refunded', tone: 'info' },
    heading: 'Your deposit refund is on its way',
    paragraphs: [body],
    details: rows(
      ['Refund', v.amount, true],
      ['Fee', v.fee],
      ['Reference', v.ref],
    ),
    cta: cta('View deposit', url),
  }),
};

// ----- Withdrawals (worker) --------------------------------------------------------------

const withdrawal: Record<string, Builder> = {
  withdrawal_requested: ({ v, url }) => ({
    subject: `Withdrawal requested · ${s(v.amount)}`,
    badge: { label: 'Requested', tone: 'info' },
    heading: 'We received your withdrawal request',
    paragraphs: [
      `Your withdrawal of ${s(v.amount)}${s(v.method) ? ` to ${s(v.method)}` : ''} is in the queue. We’ll email you when it’s sent.`,
    ],
    details: rows(
      ['Amount', v.amount, true],
      ['Reference', v.wd_ref],
      ['Send to', v.method],
    ),
    cta: cta('Track withdrawal', url),
    footnote: 'Didn’t request this? Contact support right away.',
  }),
  withdrawal_processing: ({ v, url }) => ({
    subject: `Withdrawal processing · ${s(v.amount)}`,
    badge: { label: 'Processing', tone: 'info' },
    heading: 'Your withdrawal is being sent',
    paragraphs: [
      `We approved your withdrawal and are sending ${s(v.amount)}${s(v.method) ? ` to ${s(v.method)}` : ''}.`,
    ],
    details: rows(
      ['Amount', v.amount, true],
      ['Reference', v.wd_ref],
      ['Send to', v.method],
    ),
    cta: cta('Track withdrawal', url),
  }),
  withdrawal_paid: ({ v, url }) => ({
    subject: `Withdrawal paid · ${s(v.amount)}`,
    badge: { label: 'Paid', tone: 'success' },
    heading: 'Your withdrawal has been paid',
    paragraphs: [
      `${s(v.amount)} was sent${s(v.last3) ? ` to your mobile wallet ending ${s(v.last3)}` : ''}. It can take a few minutes to show up in your account.`,
    ],
    details: rows(
      ['Amount', v.amount, true],
      ['Reference', v.wd_ref],
      ['Sent to', s(v.last3) ? `Wallet ending ${s(v.last3)}` : ''],
    ),
    cta: cta('View withdrawal', url),
  }),
  withdrawal_rejected: ({ v, url }) => ({
    subject: 'Withdrawal rejected and refunded',
    badge: { label: 'Rejected', tone: 'danger' },
    heading: 'Your withdrawal was rejected',
    paragraphs: [
      `We couldn’t approve this withdrawal. ${s(v.amount) || 'The amount'} is back in your balance.`,
    ],
    details: rows(['Amount', v.amount, true], ['Reference', v.wd_ref]),
    note: reason(v.reason),
    cta: cta('View withdrawal', url),
  }),
  withdrawal_failed: ({ v, url, title, body }) => ({
    subject: title,
    badge: { label: 'Failed', tone: 'danger' },
    heading: 'Your withdrawal could not be sent',
    paragraphs: [
      s(v.amount)
        ? `The payment didn’t go through. ${s(v.amount)} is back in your balance.`
        : body,
    ],
    details: rows(['Amount', v.amount, true], ['Reference', v.wd_ref]),
    note: reason(v.reason),
    cta: cta('View withdrawal', url),
  }),
  withdrawal_cancelled: ({ v, url }) => ({
    subject: 'Withdrawal cancelled',
    badge: { label: 'Cancelled', tone: 'neutral' },
    heading: 'Your withdrawal was cancelled',
    paragraphs: [`${s(v.amount) || 'The amount'} is back in your balance.`],
    details: rows(['Amount', v.amount, true], ['Reference', v.wd_ref]),
    cta: cta('View wallet', url),
  }),
};

// ----- Tasks and reviews (worker, employer) ----------------------------------------------

const approved =
  (auto: boolean): Builder =>
  ({ v, url }) => ({
    subject: `Task approved · +${s(v.reward).replace(/^\+/, '')}`,
    badge: { label: 'Approved', tone: 'success' },
    heading: auto ? 'Your task was auto-approved' : 'Your task was approved',
    paragraphs: [
      auto
        ? `${quoted(v.job)} was approved when the review window ended. The reward is in your balance.`
        : `${s(v.employer) || 'The employer'} approved ${quoted(v.job)}. The reward is in your balance.`,
    ],
    details: rows(
      ['Task', v.job],
      ['Reward', s(v.reward) ? `+${s(v.reward).replace(/^\+/, '')}` : '', true],
      ['Submission', v.ref],
      ['Employer', v.employer],
    ),
    cta: cta('View task', url),
  });

const tasks: Record<string, Builder> = {
  task_reserved: ({ v, url }) => ({
    subject: `Task started: ${s(v.job)}`,
    badge: { label: 'In progress', tone: 'brand' },
    heading: 'Your task slot is reserved',
    paragraphs: [
      `You started ${quoted(v.job)}. Complete the steps and submit your proof${s(v.expires) ? ` by ${s(v.expires)}` : ''}. After that the slot goes back to other workers.`,
    ],
    details: rows(
      ['Task', v.job],
      ['Reward', v.reward, true],
      ['Submit by', v.expires],
    ),
    cta: cta('Open task', url),
  }),
  submission_received: ({ v, url }) => ({
    subject: `Submission ${s(v.ref)} is under review`,
    badge: { label: 'Under review', tone: 'info' },
    heading: 'Your submission is under review',
    paragraphs: [
      `We sent your proof for ${quoted(v.job)} to the employer.${s(v.review_due) ? ` They review it by ${s(v.review_due)}.` : ''}${s(v.auto) ? ' If they don’t decide by then, it’s approved automatically.' : ''}`,
    ],
    details: rows(
      ['Task', v.job],
      ['Submission', v.ref],
      ['Reward', v.reward, true],
      ['Review due by', v.review_due],
    ),
    cta: cta('View submission', url),
  }),
  task_approved: approved(false),
  task_auto_approved: approved(true),
  submission_needs_fix: ({ v, url }) => ({
    subject: `Fix requested: ${s(v.job)}`,
    badge: { label: 'Revision requested', tone: 'warning' },
    heading: 'Your submission needs a fix',
    paragraphs: [
      `${s(v.employer) || 'The employer'} reviewed ${quoted(v.job)} and asked you to fix it and resubmit.`,
    ],
    details: rows(
      ['Task', v.job],
      ['Submission', v.ref],
      ['Resubmit by', v.deadline],
    ),
    note: reason(v.reason, 'What to fix', 'warning'),
    cta: cta('Fix and resubmit', url),
  }),
  submission_rejected: ({ v, url }) => ({
    subject: `Submission rejected: ${s(v.job)}`,
    badge: { label: 'Rejected', tone: 'danger' },
    heading: 'Your submission was rejected',
    paragraphs: [
      `${s(v.employer) || 'The employer'} rejected your submission for ${quoted(v.job)}.`,
    ],
    details: rows(['Task', v.job], ['Submission', v.ref]),
    note: reason(v.reason),
    cta: cta('View task', url),
    footnote:
      'Think this decision is wrong? You can open a dispute from the task page.',
  }),
  task_rejected: ({ v, url, title, body }) => ({
    subject: title,
    badge: { label: 'Rejected', tone: 'danger' },
    heading: 'Your submission was rejected',
    paragraphs: [body],
    details: rows(['Submission', v.ref]),
    cta: cta('View task', url),
  }),
  dispute_opened: ({ v, url, title }) => ({
    subject: title,
    badge: { label: 'Under review', tone: 'info' },
    heading: title,
    paragraphs: [
      'A 24 Freelancing reviewer will look at your submission and the employer’s decision. We aim to decide within 48 hours.',
    ],
    details: rows(['Dispute', v.dispute_ref], ['Submission', v.ref]),
    cta: cta('View task', url),
  }),
  dispute_resolved: ({ v, url, title, body }) => ({
    subject: title,
    badge: {
      label: 'Resolved',
      tone: /favour|favor/i.test(title) ? 'success' : 'neutral',
    },
    heading: title,
    paragraphs: [
      body || 'A 24 Freelancing reviewer made a decision on your dispute.',
    ],
    details: rows(['Dispute', v.dispute_ref], ['Submission', v.ref]),
    cta: cta('View details', url),
  }),
  dispute_against_decision: ({ v, url, title, body }) => ({
    subject: title,
    badge: { label: 'Dispute opened', tone: 'warning' },
    heading: title,
    paragraphs: [body],
    details: rows(['Submission', v.ref]),
    cta: cta('View submission', url),
  }),
};

export const EMAIL_TEMPLATES: Record<string, Builder> = {
  ...deposit,
  ...withdrawal,
  ...tasks,
};

export function hasEmailTemplate(type: string): boolean {
  return Object.prototype.hasOwnProperty.call(EMAIL_TEMPLATES, type);
}

export function buildNotificationEmail(
  type: string,
  input: TemplateInput,
): EmailBody | null {
  const b = hasEmailTemplate(type) ? EMAIL_TEMPLATES[type] : undefined;
  return b ? b(input) : null;
}

// ----- Support tickets -------------------------------------------------------------------

export function ticketId(contactMessageId: string): string {
  return `TK-${contactMessageId.replace(/-/g, '').slice(-8).toUpperCase()}`;
}

export function supportTicketReceived(i: {
  ticket: string;
  topic: string;
  message: string;
  received: string;
  url: string;
}): EmailBody {
  return {
    subject: `We received your message [${i.ticket}]`,
    badge: { label: 'Ticket received', tone: 'brand' },
    heading: 'We received your message',
    paragraphs: [
      'Thanks for contacting 24 Freelancing support. Our team replies in the order requests arrive, and we’ll answer by email.',
    ],
    details: rows(
      ['Ticket ID', i.ticket],
      ['Topic', i.topic],
      ['Received', i.received],
    ),
    note: { title: 'Your message', text: i.message, tone: 'neutral' },
    cta: cta('Visit the Help center', i.url),
    footnote:
      'Want to add something? Reply to this email and keep the ticket ID in the subject.',
  };
}

export function supportReply(i: {
  ticket: string;
  reply: string;
  original: string;
  url: string;
}): EmailBody {
  return {
    subject: `Re: Your message to 24 Freelancing [${i.ticket}]`,
    badge: { label: 'Support reply', tone: 'success' },
    heading: 'A reply from 24 Freelancing support',
    paragraphs: [i.reply],
    details: rows(['Ticket ID', i.ticket]),
    note: { title: 'Your original message', text: i.original, tone: 'neutral' },
    cta: cta('Visit the Help center', i.url),
    footnote:
      'Need anything else? Reply to this email and our team will pick it up.',
  };
}

export function otpEmail(i: {
  code: string;
  purpose: string;
  minutes: number;
}): EmailBody {
  return {
    subject: `Your 24 Freelancing code: ${i.code}`,
    badge: { label: 'Verification', tone: 'brand' },
    heading: 'Your verification code',
    paragraphs: [`Use this code ${i.purpose}.`],
    details: rows(
      ['Code', i.code, true],
      ['Expires in', `${i.minutes} minutes`],
    ),
    footnote:
      'Never share this code with anyone, including 24 Freelancing staff. If you didn’t request it, you can ignore this email.',
  };
}
