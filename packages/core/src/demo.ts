/**
 * Realistic, entirely fictional sample statements for the demo and tests.
 * Dates are generated relative to `today` so the demo always looks current.
 */

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Row {
  date: Date;
  desc: string;
  amount: number; // + debit, - credit
}

const DAY = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');
const addMonths = (d: Date, n: number, day: number) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, day));
const utc = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

function monthly(rows: Row[], start: Date, end: Date, fromMonth: number, toMonth: number, day: number, desc: string, amount: (i: number) => number) {
  for (let m = fromMonth; m <= toMonth; m++) {
    const d = addMonths(start, m, day);
    if (d > end || d < start) continue;
    rows.push({ date: d, desc, amount: amount(m) });
  }
}

function build(today: Date, seed: number, plan: (rows: Row[], start: Date, end: Date, r: () => number) => void): Row[] {
  const end = new Date(utc(today).getTime() - 2 * DAY);
  const start = addMonths(end, -12, 1);
  const rows: Row[] = [];
  plan(rows, start, end, rng(seed));
  return rows.filter((x) => x.date >= start && x.date <= end).sort((a, b) => a.date.getTime() - b.date.getTime());
}

export function sampleStatementIndia(today = new Date()): string {
  const rows = build(today, 42, (rows, start, end, r) => {
    const t = utc(today).getTime();
    monthly(rows, start, end, 0, 12, 1, 'NEFT CR-HDFC0000001-ACME TECHNOLOGIES PVT LTD-SALARY', () => -145000);
    monthly(rows, start, end, 0, 12, 3, 'NEFT DR-SBIN0004321-R SHARMA-RENT FOR FLAT 402', () => 28000);
    monthly(rows, start, end, 0, 12, 5, 'NACH DR ICICI PRUDENTIAL MF SIP 51234987', () => 5000);
    monthly(rows, start, end, 0, 12, 7, 'ME DC SI 4512XXXXXXXX8812 NETFLIX COM', (m) => (m < 6 ? 499 : 649));
    monthly(rows, start, end, 0, 12, 12, 'UPI/412398765432/SPOTIFY INDIA/spotify.bdsi@icici/Autopay', () => 119);
    monthly(rows, start, end, 4, 12, 18, 'POS 4512XXXXXXXX8812 JIOSAAVN PRO MUMBAI', () => 99);
    monthly(rows, start, end, 0, 12, 22, 'ME DC SI 4512XXXXXXXX8812 GOOGLE *Google One', () => 130);
    monthly(rows, start, end, 0, 12, 4, 'ME DC SI 4512XXXXXXXX8812 APPLE.COM/BILL', () => 75);
    monthly(rows, start, end, 5, 12, 16, 'ME DC SI 4512XXXXXXXX8812 APPLE.COM/BILL', () => 219);
    monthly(rows, start, end, 6, 6, 10, 'UPI/412311112222/CULTFIT/cult.fit@hdfcbank/Trial', () => 99);
    monthly(rows, start, end, 7, 12, 10, 'UPI/412333334444/CULTFIT/cult.fit@hdfcbank/Autopay', () => 999);
    monthly(rows, start, end, 6, 12, 9, 'ME DC SI 4512XXXXXXXX8812 OPENAI *CHATGPT SUBSCR', () => Math.round(1950 * (0.985 + r() * 0.03)));
    monthly(rows, start, end, 0, 6, 14, 'LINKEDIN PREMIUM 4512XXXXXXXX8812 BANGALORE', () => 1600);
    monthly(rows, start, end, 0, 12, 26, 'PAYU*KLARITY DIGITAL PVT 4512XXXXXXXX8812', () => 349);
    rows.push({ date: new Date(t - (365 - 21) * DAY), desc: 'AMAZON PRIME MEMBERSHIP AMAZON.IN', amount: 1499 });
    // Everyday noise that should NOT be flagged.
    for (let m = 0; m <= 12; m++) {
      const n = 4 + Math.floor(r() * 5);
      for (let i = 0; i < n; i++) rows.push({ date: addMonths(start, m, 1 + Math.floor(r() * 28)), desc: `UPI/4${Math.floor(r() * 1e11)}/SWIGGY/swiggy@icici/Food order`, amount: Math.round(180 + r() * 700) });
      for (let i = 0; i < 2; i++) rows.push({ date: addMonths(start, m, 1 + Math.floor(r() * 28)), desc: `UPI/4${Math.floor(r() * 1e11)}/BIGBASKET/bigbasket@hdfcbank/Groceries`, amount: Math.round(900 + r() * 2600) });
      rows.push({ date: addMonths(start, m, 1 + Math.floor(r() * 28)), desc: 'POS 4512XXXXXXXX8812 HPCL FUEL STATION BLR', amount: Math.round(1500 + r() * 1500) });
      rows.push({ date: addMonths(start, m, 1 + Math.floor(r() * 28)), desc: `AMAZON PAY INDIA PRIVATE LIMITED ORDER ${Math.floor(r() * 1e7)}`, amount: Math.round(300 + r() * 4000) });
      rows.push({ date: addMonths(start, m, 11), desc: 'BESCOM ELECTRICITY BILL PAYMENT', amount: Math.round(1100 + r() * 1400) });
      if (r() > 0.5) rows.push({ date: addMonths(start, m, 1 + Math.floor(r() * 28)), desc: 'ATM WDL HDFC ATM KORAMANGALA', amount: 5000 });
    }
  });
  let balance = 182340.55;
  const lines = [
    'HDFC BANK Ltd.,,,,,,',
    'Account Statement,,,,,,',
    'Account No :,50100XXXXXX4321,,,,,',
    'Customer Name :,DEMO USER,,,,,',
    ',,,,,,',
    'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance',
  ];
  rows.forEach((x, i) => {
    balance -= x.amount;
    const d = `${pad(x.date.getUTCDate())}/${pad(x.date.getUTCMonth() + 1)}/${String(x.date.getUTCFullYear()).slice(2)}`;
    const fmt = (n: number) => n.toFixed(2);
    lines.push(
      [d, `"${x.desc}"`, `0000${400000 + i}`, d, x.amount > 0 ? fmt(x.amount) : '', x.amount < 0 ? fmt(-x.amount) : '', fmt(balance)].join(','),
    );
  });
  lines.push(',,,,,,', 'STATEMENT SUMMARY,,,,,,');
  return lines.join('\n') + '\n';
}

export function sampleStatementUS(today = new Date()): string {
  const rows = build(today, 7, (rows, start, end, r) => {
    const t = utc(today).getTime();
    monthly(rows, start, end, 0, 12, 6, 'NETFLIX.COM LOS GATOS CA', (m) => (m < 5 ? 15.49 : 17.99));
    monthly(rows, start, end, 0, 12, 9, 'Spotify USA', () => 11.99);
    monthly(rows, start, end, 0, 12, 14, 'HULU 877-8244858 CA', () => 9.99);
    monthly(rows, start, end, 2, 12, 19, 'DISNEY PLUS BURBANK CA', () => 9.99);
    monthly(rows, start, end, 3, 12, 24, 'MAX.COM NEW YORK NY', () => 16.99);
    monthly(rows, start, end, 0, 12, 2, 'PLANET FITNESS CLUB FEES', () => 15);
    monthly(rows, start, end, 0, 5, 11, 'NYTIMES*NYTIMES SUBSCR', () => 4);
    monthly(rows, start, end, 6, 12, 11, 'NYTIMES*NYTIMES SUBSCR', () => 25);
    monthly(rows, start, end, 6, 6, 20, 'HEADSPACE.COM TRIAL', () => 1);
    monthly(rows, start, end, 7, 12, 20, 'HEADSPACE.COM', () => 12.99);
    monthly(rows, start, end, 0, 12, 17, 'OPENAI *CHATGPT SUBSCR', () => 20);
    monthly(rows, start, end, 0, 12, 27, 'GOOGLE *Google One', () => 2.99);
    monthly(rows, start, end, 0, 12, 21, 'SQ *MINDFUL MONTHLY BOX', () => 34);
    monthly(rows, start, end, 0, 4, 3, 'LINKEDIN PRE 7323004 CA', () => 39.99);
    rows.push({ date: new Date(t - (365 - 18) * DAY), desc: 'Amazon Prime*2K4LM8 Amzn.com/bill WA', amount: 139 });
    for (let m = 0; m <= 12; m++) {
      rows.push({ date: addMonths(start, m, 25), desc: 'AUTOMATIC PAYMENT - THANK YOU', amount: -(900 + Math.round(r() * 400)) });
      const n = 5 + Math.floor(r() * 6);
      for (let i = 0; i < n; i++) rows.push({ date: addMonths(start, m, 1 + Math.floor(r() * 28)), desc: 'STARBUCKS STORE 08812', amount: Math.round((4 + r() * 6) * 100) / 100 });
      for (let i = 0; i < 3; i++) rows.push({ date: addMonths(start, m, 1 + Math.floor(r() * 28)), desc: 'WHOLEFDS MKT 10230', amount: Math.round((40 + r() * 120) * 100) / 100 });
      for (let i = 0; i < 2; i++) rows.push({ date: addMonths(start, m, 1 + Math.floor(r() * 28)), desc: `AMAZON MKTPL*${Math.floor(r() * 1e6).toString(36).toUpperCase()}`, amount: Math.round((10 + r() * 90) * 100) / 100 });
      rows.push({ date: addMonths(start, m, 1 + Math.floor(r() * 28)), desc: 'UBER *TRIP HELP.UBER.COM', amount: Math.round((12 + r() * 30) * 100) / 100 });
      rows.push({ date: addMonths(start, m, 1 + Math.floor(r() * 28)), desc: 'SHELL OIL 57444', amount: Math.round((35 + r() * 25) * 100) / 100 });
    }
  });
  const lines = ['Transaction Date,Post Date,Description,Category,Type,Amount,Memo'];
  for (const x of [...rows].reverse()) {
    const d = `${pad(x.date.getUTCMonth() + 1)}/${pad(x.date.getUTCDate())}/${x.date.getUTCFullYear()}`;
    const p = new Date(x.date.getTime() + DAY);
    const pd = `${pad(p.getUTCMonth() + 1)}/${pad(p.getUTCDate())}/${p.getUTCFullYear()}`;
    lines.push([d, pd, x.desc, x.amount > 0 ? 'Shopping' : '', x.amount > 0 ? 'Sale' : 'Payment', (-x.amount).toFixed(2), ''].join(','));
  }
  return lines.join('\n') + '\n';
}
