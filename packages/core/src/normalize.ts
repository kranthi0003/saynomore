import servicesData from './data/services.json';

export interface ServiceInfo {
  id: string;
  name: string;
  emoji: string;
  category: string;
  region: string[];
  aliases: string[];
  cancelUrl: string;
  steps: string[];
  darkPatterns?: string[];
  refundNote?: string;
}

export const SERVICES: ServiceInfo[] = (servicesData as { services: ServiceInfo[] }).services;
const COMPILED = SERVICES.map((s) => ({ s, re: s.aliases.map((a) => new RegExp(a, 'i')) }));

export function getService(id?: string): ServiceInfo | undefined {
  return id ? SERVICES.find((s) => s.id === id) : undefined;
}

/** Bank/payment-rail noise that appears before the actual merchant name. */
const PREFIXES = [
  /^(DR|CR)\b[\s/:*\-]*/,
  /^(SQ|TST|PAYPAL|PP|PAYU|RAZ|RAZORPAY|CCAVENUE|BILLDESK|PADDLE|FS|DLO|STRIPE)\s?\*\s*/,
  /^(POS|ECOM|VPS|IPS|ONL|PUR|PURCHASE|DEBIT CARD PURCHASE|CARD PURCHASE|RECURRING( PAYMENT| DEBIT)?|CHECKCARD|CHECK CARD|DEBIT CARD|DBT|VISA|MC|ACH( DEBIT)?|DIRECT DEBIT|DD|SI|ME DC SI|MEDC SI|PRCR|BIL|BILLPAY|NACH|EMANDATE|E-MANDATE|AUTOPAY|PAYMENT TO)\b[\s/:*\-]*/,
];
const NOISE_TOKENS = new Set([
  'IN', 'IND', 'INDIA', 'US', 'USA', 'GB', 'IE', 'NL', 'SG', 'CA', 'MUMBAI', 'BANGALORE', 'BENGALURU', 'DELHI', 'NEW', 'GURGAON', 'GURUGRAM', 'NOIDA',
  'HYDERABAD', 'CHENNAI', 'PUNE', 'KOLKATA', 'LOS', 'GATOS', 'SAN', 'FRANCISCO', 'SEATTLE', 'DUBLIN', 'LUXEMBOURG', 'AMSTERDAM', 'NY', 'CA', 'WA',
  'INR', 'USD', 'EUR', 'GBP', 'PVT', 'LTD', 'LIMITED', 'INC', 'LLC', 'CORP', 'PTE', 'BV', 'SARL', 'COM', 'WWW', 'HTTPS', 'HTTP', 'THE', 'PAYMENT', 'PAYMENTS', 'SUBSCRIPTION', 'SUBSCR', 'MEMBERSHIP', 'BILL', 'ONLINE', 'DIGITAL', 'SERVICES', 'SERVICE',
]);
const UPI_HANDLE = /@[a-z0-9.]+/i;

/** Pulls the merchant out of a UPI/NEFT style descriptor like "UPI/412345678901/NETFLIX/netflix@icici/Payment". */
function fromRailDescriptor(s: string): string | null {
  const m = s.match(/^(UPI|IMPS|NEFT|RTGS|MMT|BIL\/ONL|BIL)[\s/\-:]+(.*)$/i);
  if (!m) return null;
  const parts = m[2].split(/[\/\-:]+/).map((p) => p.trim()).filter(Boolean);
  const good = parts.filter((p) => !/^\d+$/.test(p) && !/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(p) && !UPI_HANDLE.test(p) && /[A-Z]{3,}/i.test(p) && !/^(DR|CR|P2M|P2A|PAYMENT|PAY|COLLECT|MANDATE|AUTOPAY|UPI|INTENT|ICICI|HDFC|SBI|AXIS|YESB|YBL|OKAXIS|OKICICI|OKHDFCBANK|PAYTM|IBL|UTIB|HDFC0\w*|ICIC0\w*)$/i.test(p));
  return good[0] ?? null;
}

/** Cleans a raw statement descriptor into something comparable across months. */
export function cleanDescriptor(raw: string): string {
  let s = raw.toUpperCase().replace(/\s+/g, ' ').trim();
  const rail = fromRailDescriptor(s);
  if (rail) s = rail.toUpperCase();
  for (let i = 0; i < 3; i++) for (const p of PREFIXES) s = s.replace(p, '');
  s = s
    .replace(UPI_HANDLE, ' ')
    .replace(/\b(X{2,}|\*{2,})\d{2,}\b/g, ' ') // masked card numbers
    .replace(/\b\d{1,2}[/\-]\d{1,2}([/\-]\d{2,4})?\b/g, ' ') // inline dates
    .replace(/#?\b[A-Z]*\d[A-Z\d]{5,}\b/g, ' ') // reference numbers
    .replace(/\b\d{4,}\b/g, ' ')
    .replace(/\+?\d[\d\s\-]{7,}\d/g, ' ') // phone numbers
    .replace(/\s{2,}/g, ' ')
    .trim();
  return s;
}

export interface MerchantMatch {
  key: string;
  name: string;
  serviceId?: string;
}

const titleCase = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** Maps a raw descriptor to a stable merchant key, matching the services database when possible. */
export function identifyMerchant(raw: string): MerchantMatch {
  const cleaned = cleanDescriptor(raw);
  for (const { s, re } of COMPILED) {
    if (re.some((r) => r.test(cleaned) || r.test(raw))) return { key: `svc:${s.id}`, name: s.name, serviceId: s.id };
  }
  const tokens = cleaned
    .replace(/[^A-Z0-9&+ ]/g, ' ')
    .split(' ')
    .filter((t) => t.length > 1 && !NOISE_TOKENS.has(t) && !/^\d+$/.test(t));
  const core = tokens.slice(0, 2).join(' ') || cleaned.slice(0, 20) || raw.slice(0, 20);
  return { key: `m:${core}`, name: titleCase(core) };
}

const BILL_PATTERNS =
  /\b(RENT|LANDLORD|EMI|LOAN|MORTGAGE|INSURANCE|LIC|PREMIUM POLICY|ELECTRICITY|BESCOM|TATA POWER|ADANI|WATER|GAS|BROADBAND|ACT FIBERNET|JIOFIBER|AIRTEL|VODAFONE|\bVI\b|VERIZON|AT&T|T-MOBILE|COMCAST|XFINITY|SIP|MUTUAL FUND|MF|SCHOOL|TUITION|FEES|SALARY|MAID|SOCIETY|MAINTENANCE|CREDIT CARD|CC PAYMENT|AUTOPAY PAYMENT)\b/i;

/** True for recurring payments that are usually essential obligations rather than subscriptions. */
export function looksLikeBill(raw: string): boolean {
  return BILL_PATTERNS.test(raw);
}

const BILL_LABELS: [RegExp, string][] = [
  [/\b(RENT|LANDLORD)\b/i, 'Rent'],
  [/\b(EMI|LOAN|MORTGAGE)\b/i, 'Loan / EMI'],
  [/\b(SIP|MUTUAL FUND|MF)\b/i, 'Investment (SIP)'],
  [/\b(INSURANCE|LIC|PREMIUM POLICY)\b/i, 'Insurance'],
  [/\b(ELECTRICITY|BESCOM|TATA POWER|ADANI)\b/i, 'Electricity'],
  [/\b(BROADBAND|FIBERNET|JIOFIBER|COMCAST|XFINITY)\b/i, 'Internet'],
  [/\b(AIRTEL|VODAFONE|VERIZON|AT&T|T-MOBILE)\b/i, 'Phone'],
];

/** Friendly label for essential recurring payments, e.g. "Rent (R Sharma)". */
export function billLabel(raw: string, merchant: string): string | undefined {
  const hit = BILL_LABELS.find(([re]) => re.test(raw));
  if (!hit) return undefined;
  if (merchant.toLowerCase().includes(hit[1].toLowerCase())) return merchant;
  return merchant && !hit[1].toLowerCase().includes(merchant.toLowerCase()) ? `${hit[1]} (${merchant})` : hit[1];
}
