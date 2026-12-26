import type { DateFormat, SignConvention } from '../../types';

/**
 * A bank preset tells the parser how a specific bank's CSV export looks.
 * Presets are optional hints: the generic detector handles most files on its own.
 * See CONTRIBUTING.md ("Adding a bank CSV format") before adding one.
 */
export interface BankPreset {
  id: string;
  name: string;
  country: string;
  /** Normalized header names (lowercase, letters and digits only) that must ALL be present. */
  match: string[];
  columns: {
    date: string;
    description: string;
    amount?: string;
    debit?: string;
    credit?: string;
    drcr?: string;
    currency?: string;
  };
  dateFormat?: DateFormat;
  sign?: SignConvention;
  currency?: string;
}

export const normHeader = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, '');

export const BANK_PRESETS: BankPreset[] = [
  {
    id: 'hdfc-savings',
    name: 'HDFC Bank (savings/current)',
    country: 'IN',
    match: ['date', 'narration', 'withdrawalamt', 'depositamt'],
    columns: { date: 'Date', description: 'Narration', debit: 'Withdrawal Amt.', credit: 'Deposit Amt.' },
    dateFormat: 'DMY',
    currency: 'INR',
  },
  {
    id: 'icici-savings',
    name: 'ICICI Bank (savings)',
    country: 'IN',
    match: ['transactionremarks', 'withdrawalamountinr', 'depositamountinr'],
    columns: {
      date: 'Transaction Date',
      description: 'Transaction Remarks',
      debit: 'Withdrawal Amount (INR )',
      credit: 'Deposit Amount (INR )',
    },
    dateFormat: 'DMY',
    currency: 'INR',
  },
  {
    id: 'sbi-savings',
    name: 'State Bank of India',
    country: 'IN',
    match: ['txndate', 'description', 'debit', 'credit'],
    columns: { date: 'Txn Date', description: 'Description', debit: 'Debit', credit: 'Credit' },
    dateFormat: 'DMY',
    currency: 'INR',
  },
  {
    id: 'axis-savings',
    name: 'Axis Bank',
    country: 'IN',
    match: ['trandate', 'particulars', 'dr', 'cr'],
    columns: { date: 'Tran Date', description: 'PARTICULARS', debit: 'DR', credit: 'CR' },
    dateFormat: 'DMY',
    currency: 'INR',
  },
  {
    id: 'kotak-savings',
    name: 'Kotak Mahindra Bank',
    country: 'IN',
    match: ['narration', 'withdrawaldr', 'depositcr'],
    columns: { date: 'Date', description: 'Narration', debit: 'Withdrawal (Dr)', credit: 'Deposit (Cr)' },
    dateFormat: 'DMY',
    currency: 'INR',
  },
  {
    id: 'chase-card',
    name: 'Chase credit card',
    country: 'US',
    match: ['transactiondate', 'postdate', 'description', 'category', 'type', 'amount'],
    columns: { date: 'Transaction Date', description: 'Description', amount: 'Amount' },
    dateFormat: 'MDY',
    sign: 'negative-is-debit',
    currency: 'USD',
  },
  {
    id: 'chase-checking',
    name: 'Chase checking',
    country: 'US',
    match: ['details', 'postingdate', 'description', 'amount', 'type', 'balance'],
    columns: { date: 'Posting Date', description: 'Description', amount: 'Amount' },
    dateFormat: 'MDY',
    sign: 'negative-is-debit',
    currency: 'USD',
  },
  {
    id: 'amex',
    name: 'American Express',
    country: 'US',
    match: ['date', 'description', 'cardmember', 'amount'],
    columns: { date: 'Date', description: 'Description', amount: 'Amount' },
    dateFormat: 'MDY',
    sign: 'positive-is-debit',
    currency: 'USD',
  },
  {
    id: 'bofa-checking',
    name: 'Bank of America',
    country: 'US',
    match: ['date', 'description', 'amount', 'runningbal'],
    columns: { date: 'Date', description: 'Description', amount: 'Amount' },
    dateFormat: 'MDY',
    sign: 'negative-is-debit',
    currency: 'USD',
  },
  {
    id: 'revolut',
    name: 'Revolut',
    country: 'EU',
    match: ['type', 'product', 'starteddate', 'completeddate', 'description', 'amount', 'currency'],
    columns: { date: 'Started Date', description: 'Description', amount: 'Amount', currency: 'Currency' },
    dateFormat: 'YMD',
    sign: 'negative-is-debit',
  },
];

export function findPreset(headers: string[]): BankPreset | undefined {
  const set = new Set(headers.map(normHeader));
  return BANK_PRESETS.find((p) => p.match.every((m) => set.has(m)));
}
