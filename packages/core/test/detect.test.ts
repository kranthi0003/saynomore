import { describe, expect, it } from 'vitest';
import {
  analyze,
  buildIcs,
  cancelChecklist,
  cleanDescriptor,
  draftEmails,
  extractJsonArray,
  identifyMerchant,
  inferCadence,
  parseStatementCsv,
  parseStatementLines,
  sampleStatementIndia,
  sampleStatementUS,
  yearlySavings,
  type Transaction,
} from '../src';

const TODAY = new Date('2026-06-15T00:00:00Z');
const tx = (date: string, description: string, amount: number, currency = 'USD'): Transaction => ({ date, description, amount, currency });
const months = (from: string, n: number, desc: string, amount: (i: number) => number, currency = 'USD') =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(`${from}T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + i);
    return tx(d.toISOString().slice(0, 10), desc, amount(i), currency);
  });

describe('merchant normalization', () => {
  it('pulls merchants out of UPI, card and processor descriptors', () => {
    expect(identifyMerchant('UPI/412398765432/SPOTIFY INDIA/spotify.bdsi@icici/Autopay').serviceId).toBe('spotify');
    expect(identifyMerchant('ME DC SI 4512XXXXXXXX8812 NETFLIX COM').serviceId).toBe('netflix');
    expect(identifyMerchant('GOOGLE *YouTubePremium g.co/helppay#').serviceId).toBe('youtube');
    expect(identifyMerchant('GOOGLE *Google One').serviceId).toBe('google-one');
    expect(identifyMerchant('OPENAI *CHATGPT SUBSCR').serviceId).toBe('chatgpt');
    expect(identifyMerchant('SQ *MINDFUL MONTHLY BOX').name).toBe('Mindful Monthly');
    expect(cleanDescriptor('POS 4512XXXXXXXX8812 SOME CAFE 12/03 REF123456789')).toBe('SOME CAFE');
  });
});

describe('cadence', () => {
  it('detects common cadences and tolerates a skipped month', () => {
    expect(inferCadence(['2025-01-01', '2025-01-08', '2025-01-15', '2025-01-22']).cadence).toBe('weekly');
    expect(inferCadence(['2025-01-05', '2025-02-04', '2025-03-06', '2025-05-05'])).toEqual({ cadence: 'monthly', regularity: 1 });
    expect(inferCadence(['2025-01-01', '2025-04-02', '2025-07-01']).cadence).toBe('quarterly');
    expect(inferCadence(['2024-03-10', '2025-03-11']).cadence).toBe('yearly');
  });
});

describe('analyze', () => {
  it('finds a monthly subscription with a price increase and predicts the next charge', () => {
    const r = analyze(months('2026-01-06', 5, 'NETFLIX.COM', (i) => (i < 3 ? 15.49 : 17.99)), { today: '2026-06-01' });
    const s = r.subscriptions[0];
    expect(s).toMatchObject({ serviceId: 'netflix', cadence: 'monthly', amount: 17.99, active: true, nextCharge: '2026-06-06' });
    expect(s.flags.map((f) => f.type)).toContain('price-increase');
  });

  it('flags a trial that converted to a paid plan', () => {
    const t = [tx('2026-01-20', 'HEADSPACE.COM', 1), ...months('2026-02-20', 4, 'HEADSPACE.COM', () => 12.99)];
    const s = analyze(t, { today: '2026-06-01' }).subscriptions[0];
    expect(s.flags[0].type).toBe('trial-converted');
    expect(s.amount).toBe(12.99);
  });

  it('flags the same merchant billing twice on separate schedules', () => {
    const t = [...months('2026-01-04', 5, 'APPLE.COM/BILL', () => 75, 'INR'), ...months('2026-01-16', 5, 'APPLE.COM/BILL', () => 219, 'INR')];
    const subs = analyze(t, { today: '2026-06-01' }).subscriptions;
    expect(subs).toHaveLength(2);
    expect(subs.every((s) => s.flags.some((f) => f.type === 'billed-twice'))).toBe(true);
  });

  it('flags overlapping music services and stopped subscriptions', () => {
    const t = [
      ...months('2026-01-12', 5, 'SPOTIFY', () => 119, 'INR'),
      ...months('2026-01-18', 5, 'JIOSAAVN PRO', () => 99, 'INR'),
      ...months('2025-06-14', 4, 'LINKEDIN PREMIUM', () => 1600, 'INR'),
    ];
    const subs = analyze(t, { today: '2026-06-01' }).subscriptions;
    expect(subs.find((s) => s.serviceId === 'spotify')!.flags.map((f) => f.type)).toContain('overlap');
    const li = subs.find((s) => s.serviceId === 'linkedin')!;
    expect(li.active).toBe(false);
    expect(li.flags[0].type).toBe('stopped');
  });

  it('treats a single old charge from a known service as a yearly renewal', () => {
    const t = [tx('2025-06-25', 'AMAZON PRIME MEMBERSHIP', 1499, 'INR'), ...months('2025-06-01', 12, 'SPOTIFY', () => 119, 'INR')];
    const prime = analyze(t, { today: '2026-06-01' }).subscriptions.find((s) => s.serviceId === 'prime')!;
    expect(prime.cadence).toBe('yearly');
    expect(prime.nextCharge).toBe('2026-06-25');
    expect(prime.flags.map((f) => f.type)).toContain('renewal-soon');
  });

  it('does not flag variable everyday spending as a subscription', () => {
    const food = Array.from({ length: 40 }, (_, i) => tx(`2026-0${1 + (i % 5)}-${String(1 + ((i * 7) % 27)).padStart(2, '0')}`, 'UPI/1234/SWIGGY/swiggy@icici', 150 + ((i * 97) % 600), 'INR'));
    expect(analyze(food).subscriptions).toHaveLength(0);
  });

  it('separates rent and SIPs as bills', () => {
    const r = analyze([...months('2026-01-03', 5, 'NEFT DR-SBIN0004321-R SHARMA-RENT FOR FLAT 402', () => 28000, 'INR')]);
    expect(r.subscriptions).toHaveLength(0);
    expect(r.bills[0]).toMatchObject({ kind: 'bill', name: 'Rent (Sharma)' });
  });

  it('computes savings from decisions, including downgrades', () => {
    const t = months('2026-01-06', 5, 'NETFLIX.COM', () => 20);
    const id = analyze(t).subscriptions[0].id;
    const cancel = analyze(t, { overrides: { [id]: { decision: 'cancel' } } });
    expect(yearlySavings(cancel.subscriptions[0])).toBe(240);
    expect(cancel.totals[0].savingsYearly).toBe(240);
    const down = analyze(t, { overrides: { [id]: { decision: 'downgrade', downgradeTo: 12 } } });
    expect(down.totals[0].savingsYearly).toBe(96);
    expect(cancelChecklist(down)).toContain('Downgrade to $12: Netflix (saves $96/year)');
    expect(analyze(t, { overrides: { [id]: { dismissed: true } } }).hidden).toEqual([{ id, name: 'Netflix' }]);
  });

  it('finds every planted leak in the India and US sample statements', () => {
    for (const csv of [sampleStatementIndia(TODAY), sampleStatementUS(TODAY)]) {
      const p = parseStatementCsv(csv);
      expect(p.confidence).toBeGreaterThan(0.9);
      const r = analyze(p.transactions, { today: '2026-06-15' });
      const types = new Set(r.subscriptions.flatMap((s) => s.flags.map((f) => f.type)));
      for (const t of ['price-increase', 'trial-converted', 'overlap', 'renewal-soon', 'stopped', 'unknown-merchant']) expect(types).toContain(t);
      expect(r.subscriptions.map((s) => s.name).join()).not.toMatch(/Swiggy|Starbucks|Bigbasket|Wholefds|Uber/i);
    }
  });
});

describe('cancel kit', () => {
  const sub = analyze(months('2026-01-06', 5, 'NETFLIX.COM', (i) => (i < 3 ? 15.49 : 17.99))).subscriptions[0];

  it('drafts cancel, refund and dispute emails with real facts', () => {
    const [cancel, refund, dispute] = draftEmails(sub, { yourName: 'Asha' });
    expect(cancel.body).toContain('$17.99 on 2026-05-06');
    expect(cancel.body).toContain('Asha');
    expect(refund.body).toContain('the price increased');
    expect(dispute.subject).toBe('Dispute of recurring charge from Netflix');
  });

  it('builds a valid calendar reminder before the charge', () => {
    const ics = buildIcs({ uid: 'x', date: '2026-07-06', title: 'Decide on Netflix, today', description: 'Line one\nline two', leadDays: 3, now: TODAY });
    expect(ics).toContain('DTSTART;VALUE=DATE:20260703');
    expect(ics).toContain('SUMMARY:Decide on Netflix\\, today');
    expect(ics).toContain('DESCRIPTION:Line one\\nline two');
    expect(ics.split('\r\n').every((l) => l.length <= 75)).toBe(true);
  });
});

describe('PDF text and AI helpers', () => {
  it('parses statement lines with balances and markers', () => {
    const { transactions } = parseStatementLines([
      'Account statement INR',
      '05/01/2025  NETFLIX.COM  649.00  45,210.33',
      '06/01/2025  SALARY ACME  1,45,000.00  1,90,210.33',
      '07/01/2025  SPOTIFY  119.00 Dr',
    ]);
    expect(transactions).toEqual([
      { date: '2025-01-05', description: 'NETFLIX.COM', amount: 649, currency: 'INR' },
      { date: '2025-01-06', description: 'SALARY ACME', amount: -145000, currency: 'INR' },
      { date: '2025-01-07', description: 'SPOTIFY', amount: 119, currency: 'INR' },
    ]);
  });

  it('extracts JSON arrays from chatty model replies', () => {
    expect(extractJsonArray('Sure!\n```json\n[{"a":1}]\n```')).toEqual([{ a: 1 }]);
    expect(extractJsonArray('no json here')).toEqual([]);
  });
});

describe('overlap', () => {
  it('only compares services billed in the same currency', () => {
    const t = [...months('2026-01-02', 5, 'PLANET FITNESS CLUB FEES', () => 15), ...months('2026-01-10', 5, 'CULTFIT', () => 999, 'INR')];
    expect(analyze(t).subscriptions.flatMap((s) => s.flags).some((f) => f.type === 'overlap')).toBe(false);
  });
});
