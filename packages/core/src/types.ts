/** A single normalized statement line. `amount` > 0 means money left the account (a debit/charge). */
export interface Transaction {
  date: string; // ISO YYYY-MM-DD
  description: string;
  amount: number;
  currency: string; // ISO 4217 code, e.g. INR, USD, EUR
}

export type DateFormat = 'DMY' | 'MDY' | 'YMD';
export type SignConvention = 'negative-is-debit' | 'positive-is-debit';
export type DecimalStyle = 'dot' | 'comma';

export interface ColumnMapping {
  date: number;
  description: number;
  /** Single signed amount column. Use either `amount` or `debit`/`credit`. */
  amount?: number;
  debit?: number;
  credit?: number;
  /** Optional column that says DR/CR (or Debit/Credit) for each row. */
  drcr?: number;
  /** Optional per-row currency column. */
  currency?: number;
  headerRow: number; // index of header row, -1 if none
  dateFormat: DateFormat;
  sign: SignConvention;
  decimal: DecimalStyle;
  defaultCurrency: string;
}

export interface ParseResult {
  transactions: Transaction[];
  mapping: ColumnMapping;
  /** 0..1. Below ~0.6 the UI should ask the user to confirm the column mapping. */
  confidence: number;
  presetId?: string;
  presetName?: string;
  warnings: string[];
  headers: string[];
  preview: string[][];
  rows: string[][];
}

export type Cadence = 'weekly' | 'monthly' | 'quarterly' | 'half-yearly' | 'yearly' | 'unknown';

export type FlagType =
  | 'price-increase'
  | 'trial-converted'
  | 'billed-twice'
  | 'overlap'
  | 'renewal-soon'
  | 'quiet-drip'
  | 'stopped'
  | 'unknown-merchant';

export interface Flag {
  type: FlagType;
  title: string;
  detail: string;
}

export interface Charge {
  date: string;
  amount: number;
  description: string;
}

export type Decision = 'keep' | 'cancel' | 'downgrade' | 'undecided';

export interface Subscription {
  id: string;
  merchantKey: string;
  name: string;
  serviceId?: string;
  emoji: string;
  category: string;
  kind: 'subscription' | 'bill';
  currency: string;
  cadence: Cadence;
  amount: number; // latest amount per cycle
  monthly: number; // monthly-equivalent cost
  yearly: number; // yearly-equivalent cost
  firstSeen: string;
  lastSeen: string;
  nextCharge?: string;
  charges: Charge[];
  confidence: number; // 0..1
  active: boolean;
  flags: Flag[];
  decision: Decision;
  downgradeTo?: number;
  done?: boolean;
  sampleDescriptor: string;
}

export interface CurrencyTotals {
  currency: string;
  activeCount: number;
  monthly: number;
  yearly: number;
  savingsYearly: number;
  potentialYearly: number; // savings if every flagged item were cancelled
}

export interface Report {
  asOf: string;
  generatedAt: string;
  period: { from: string; to: string } | null;
  transactionCount: number;
  subscriptions: Subscription[];
  bills: Subscription[];
  totals: CurrencyTotals[];
  /** Items the person marked as "not a subscription". */
  hidden: { id: string; name: string }[];
}

export interface Override {
  decision?: Decision;
  downgradeTo?: number;
  dismissed?: boolean;
  done?: boolean;
}

export interface MerchantOverride {
  name?: string;
  serviceId?: string;
}
