import type { DateFormat, DecimalStyle } from '../types';

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
  january: 1, february: 2, march: 3, april: 4, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
};

const pad = (n: number) => String(n).padStart(2, '0');

function validYmd(y: number, m: number, d: number): string | null {
  if (y < 100) y += y >= 70 ? 1900 : 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1970 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Splits a date string into numeric parts, or returns month-name based parts. */
function dateParts(raw: string): { nums: number[]; monthName?: number; namePos?: number } | null {
  const s = raw.trim().replace(/[T ]\d{1,2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?\s*(am|pm)?$/i, '').trim();
  const tokens = s.split(/[\s/.\-,]+/).filter(Boolean);
  if (tokens.length !== 3) return null;
  const nums: number[] = [];
  let monthName: number | undefined;
  let namePos: number | undefined;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i].toLowerCase();
    if (/^\d{1,4}$/.test(t)) nums.push(Number(t));
    else if (MONTHS[t] !== undefined) {
      monthName = MONTHS[t];
      namePos = i;
      nums.push(-1);
    } else return null;
  }
  return { nums, monthName, namePos };
}

/** Returns true when the raw string looks like a date under any supported format. */
export function looksLikeDate(raw: string): boolean {
  return parseDate(raw, 'DMY') !== null || parseDate(raw, 'MDY') !== null || parseDate(raw, 'YMD') !== null;
}

export function parseDate(raw: string, fmt: DateFormat): string | null {
  if (!raw) return null;
  const p = dateParts(raw);
  if (!p) return null;
  const [a, b, c] = p.nums;
  if (p.monthName !== undefined) {
    // "12 Jan 2024", "Jan 12, 2024", "2024 Jan 12"
    if (p.namePos === 1) return a > 31 ? validYmd(a, p.monthName, c) : validYmd(c, p.monthName, a);
    if (p.namePos === 0) return validYmd(c, p.monthName, b);
    return null;
  }
  if (String(a).length === 4 || a > 31) return validYmd(a, b, c); // ISO-ish always wins
  if (fmt === 'DMY') return validYmd(c, b, a);
  if (fmt === 'MDY') return validYmd(c, a, b);
  return null;
}

/** Picks the date format that parses the most values, settling DD/MM vs MM/DD by looking at every row. */
export function detectDateFormat(values: string[], hint?: DateFormat): { format: DateFormat; ambiguous: boolean } {
  let dmyOnly = 0;
  let mdyOnly = 0;
  let ymd = 0;
  for (const v of values) {
    const p = dateParts(v);
    if (!p || p.monthName !== undefined) continue;
    const [a, b] = p.nums;
    if (String(a).length === 4) ymd++;
    else if (a > 12 && b <= 12) dmyOnly++;
    else if (b > 12 && a <= 12) mdyOnly++;
  }
  if (ymd > 0 && dmyOnly === 0 && mdyOnly === 0) return { format: 'YMD', ambiguous: false };
  if (dmyOnly > 0 && mdyOnly === 0) return { format: 'DMY', ambiguous: false };
  if (mdyOnly > 0 && dmyOnly === 0) return { format: 'MDY', ambiguous: false };
  return { format: hint ?? 'DMY', ambiguous: dmyOnly === 0 && mdyOnly === 0 };
}

export const CURRENCY_SYMBOLS: Record<string, string> = { '₹': 'INR', '$': 'USD', '€': 'EUR', '£': 'GBP', '¥': 'JPY' };
const CURRENCY_CODES = ['INR', 'USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'SGD', 'AED', 'CHF'];

export function detectCurrencyIn(text: string): string | null {
  for (const [sym, code] of Object.entries(CURRENCY_SYMBOLS)) if (text.includes(sym)) return code;
  if (/\b(rs\.?|inr)\b/i.test(text)) return 'INR';
  for (const code of CURRENCY_CODES) if (new RegExp(`\\b${code}\\b`).test(text)) return code;
  return null;
}

/** Guesses whether a column uses "1.234,56" (comma decimals) or "1,234.56" (dot decimals). */
export function detectDecimalStyle(values: string[]): DecimalStyle {
  let comma = 0;
  let dot = 0;
  for (const raw of values) {
    const v = raw.replace(/[^\d.,]/g, '');
    if (/,\d{1,2}$/.test(v) && !/\.\d{1,2}$/.test(v)) comma++;
    else if (/\.\d{1,2}$/.test(v)) dot++;
    else if (/^\d{1,3}(\.\d{3})+$/.test(v)) comma++;
  }
  return comma > dot ? 'comma' : 'dot';
}

export interface ParsedAmount {
  value: number;
  /** "dr" / "cr" when the cell itself carries a marker, e.g. "1,200.00 Dr". */
  marker?: 'dr' | 'cr';
}

/** Parses "₹1,23,456.78", "(45.00)", "45.00-", "1.234,56 €", "-$12.99", "250.00 Cr" and friends. */
export function parseAmount(raw: string, decimal: DecimalStyle = 'dot'): ParsedAmount | null {
  if (raw === undefined || raw === null) return null;
  let s = String(raw).trim();
  if (!s || s === '-' || s === '--') return null;
  let marker: ParsedAmount['marker'];
  const m = s.match(/\b(dr|cr|debit|credit)\.?$/i);
  if (m) {
    marker = m[1].toLowerCase().startsWith('d') ? 'dr' : 'cr';
    s = s.slice(0, m.index).trim();
  }
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  s = s.replace(/[₹$€£¥]|\b(rs\.?|inr|usd|eur|gbp)\b/gi, '').trim();
  if (s.startsWith('-')) {
    negative = !negative;
    s = s.slice(1);
  } else if (s.endsWith('-')) {
    negative = !negative;
    s = s.slice(0, -1);
  } else if (s.startsWith('+')) s = s.slice(1);
  s = s.replace(/\s/g, '');
  if (decimal === 'comma') s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const value = Number(s) * (negative ? -1 : 1);
  return Number.isFinite(value) ? { value, marker } : null;
}

/** RFC 4180-ish CSV reader with delimiter auto-detection. */
export function readCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const delimiter = detectDelimiter(clean);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i++;
        } else inQuotes = false;
      } else cell += ch;
    } else if (ch === '"' && cell.trim() === '') {
      inQuotes = true;
      cell = '';
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell.trim());
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c !== ''));
}

function detectDelimiter(text: string): string {
  const sample = text.split(/\r?\n/).slice(0, 40);
  let best = ',';
  let bestScore = -1;
  for (const d of [',', ';', '\t', '|']) {
    const counts = sample.map((l) => l.split(d).length - 1).filter((n) => n > 0);
    if (!counts.length) continue;
    // Prefer delimiters that appear consistently and often.
    const freq: Record<number, number> = {};
    for (const c of counts) freq[c] = (freq[c] ?? 0) + 1;
    const mode = Math.max(...Object.values(freq));
    const modeCount = Number(Object.entries(freq).find(([, v]) => v === mode)![0]);
    const score = mode * Math.min(modeCount, 12);
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }
  return best;
}
