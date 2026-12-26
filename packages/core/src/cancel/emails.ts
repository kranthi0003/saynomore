import type { Subscription } from '../types';
import { getService } from '../normalize';
import { formatMoney } from '../money';
import { cadenceUnit } from '../detect';

export type EmailKind = 'cancel' | 'refund' | 'dispute';

export interface EmailDraft {
  kind: EmailKind;
  title: string;
  to: string;
  subject: string;
  body: string;
}

export interface EmailContext {
  yourName?: string;
  accountEmail?: string;
}

const sign = (ctx: EmailContext) => `Thanks,\n${ctx.yourName || '[Your name]'}${ctx.accountEmail ? `\nAccount email: ${ctx.accountEmail}` : '\nAccount email: [the email on your account]'}`;

/** Ready-to-send templates. They are deliberately plain and firm: no guilt, no essays. */
export function draftEmails(s: Subscription, ctx: EmailContext = {}): EmailDraft[] {
  const fmt = (n: number) => formatMoney(n, s.currency);
  const last = s.charges[s.charges.length - 1];
  const service = getService(s.serviceId);
  const to = service ? `${service.name} support` : `${s.name} support`;
  const priceUp = s.flags.find((f) => f.type === 'price-increase');
  const trial = s.flags.find((f) => f.type === 'trial-converted');
  const twice = s.flags.find((f) => f.type === 'billed-twice');

  const cancel: EmailDraft = {
    kind: 'cancel',
    title: 'Cancel',
    to,
    subject: `Please cancel my ${s.name} subscription`,
    body: [
      'Hello,',
      '',
      `Please cancel my ${s.name} subscription effective immediately and stop all future charges.`,
      `The most recent charge was ${fmt(last.amount)} on ${last.date} and appears on my statement as "${last.description}".`,
      '',
      'Please:',
      '1. Confirm the cancellation in writing, including the date it takes effect.',
      '2. Remove my saved payment method and any recurring mandate.',
      '3. Do not enrol me in any retention offer, pause or plan change.',
      '',
      sign(ctx),
    ].join('\n'),
  };

  const reason = twice
    ? `I was charged twice for the same service (${twice.detail})`
    : trial
      ? `my trial converted to a paid plan (${trial.detail}) and I have not used the paid service`
      : priceUp
        ? `the price increased (${priceUp.detail}) and I did not agree to the new price`
        : `I no longer use the service and did not intend to renew`;
  const refund: EmailDraft = {
    kind: 'refund',
    title: 'Refund request',
    to,
    subject: `Refund request for ${s.name} charge of ${fmt(last.amount)} on ${last.date}`,
    body: [
      'Hello,',
      '',
      `I'm requesting a refund of ${fmt(last.amount)} charged on ${last.date} ("${last.description}") because ${reason}.`,
      '',
      'Please cancel the subscription so no further charges are made, refund the amount to the original payment method, and confirm both in writing.',
      '',
      'If I do not hear back within 7 days, I will raise a dispute with my bank.',
      '',
      sign(ctx),
    ].join('\n'),
  };

  const dispute: EmailDraft = {
    kind: 'dispute',
    title: 'Bank dispute note',
    to: 'Your bank or card issuer',
    subject: `Dispute of recurring charge from ${s.name}`,
    body: [
      'Hello,',
      '',
      `I'd like to dispute a recurring charge on my account and stop future debits from this merchant.`,
      '',
      `Merchant as shown on statement: ${last.description}`,
      `Amount and date: ${fmt(last.amount)} on ${last.date}`,
      `Billing pattern: about ${fmt(s.amount)} every ${cadenceUnit(s.cadence)} since ${s.firstSeen}`,
      `Reason: ${reason}. I contacted the merchant on [date] and did not get a resolution.`,
      '',
      s.currency === 'INR'
        ? 'Please also revoke any e-mandate or UPI AutoPay registered for this merchant on my account and card.'
        : 'Please also block future recurring charges from this merchant on my card.',
      '',
      'I can share screenshots of my cancellation request on request.',
      '',
      sign(ctx),
    ].join('\n'),
  };
  return [cancel, refund, dispute];
}

export const UPI_MANDATE_TIP =
  'Paying via UPI AutoPay or a card e-mandate in India? Cancelling in the app may not stop the mandate. Open your UPI app (GPay, PhonePe, Paytm, BHIM), go to AutoPay or Mandates, and revoke it. Card mandates can be managed in your bank app or SiHub.';
