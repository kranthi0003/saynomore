import type { ColumnMapping, DateFormat, ParseResult, Transaction } from '../types';
import { findPreset, normHeader } from './formats';
import {
  detectCurrencyIn,
  detectDateFormat,
  detectDecimalStyle,
  looksLikeDate,
  parseAmount,
  parseDate,
  readCsv,
} from './primitives';

const DATE_KEYS = ['transactiondate', 'txndate', 'trandate', 'date', 'transdate', 'postingdate', 'posteddate', 'postdate', 'bookingdate', 'starteddate', 'valuedate', 'valuedt', 'completeddate', 'buchungstag', 'buchungsdatum', 'datum', 'fecha'];
const DESC_KEYS = ['description', 'narration', 'particulars', 'transactionremarks', 'transactiondetails', 'merchant', 'merchantname', 'payee', 'remarks', 'memo', 'name', 'details', 'verwendungszweck', 'buchungstext', 'beschreibung', 'libelle', 'concepto'];
const DEBIT_KEYS = ['debit', 'debitamount', 'debitamt', 'withdrawal', 'withdrawals', 'withdrawalamt', 'withdrawaldr', 'withdrawalamountinr', 'dr', 'paidout', 'moneyout'];
const CREDIT_KEYS = ['credit', 'creditamount', 'creditamt', 'deposit', 'deposits', 'depositamt', 'depositcr', 'depositamountinr', 'cr', 'paidin', 'moneyin'];
const AMOUNT_KEYS = ['amount', 'amt', 'transactionamount', 'billingamount', 'amountinr', 'amountusd', 'amounteur', 'amountgbp', 'value', 'betrag', 'montant', 'importe'];
const DRCR_KEYS = ['drcr', 'crdr', 'debitcredit', 'transactiontype', 'type', 'details', 'indicator'];
const CURRENCY_KEYS = ['currency', 'ccy', 'currencycode', 'whrung', 'waehrung', 'devise', 'moneda'];

const DRCR_VALUE = /^(dr|cr|d|c|debit|credit)\.?$/i;

function findCol(headers: string[], keys: string[], taken: Set<number>, loose?: (h: string) => boolean): number | undefined {
  const norm = headers.map(normHeader);
  for (const k of keys) {
    const i = norm.findIndex((h, idx) => h === k && !taken.has(idx));
    if (i >= 0) return i;
  }
  if (loose) {
    const i = norm.findIndex((h, idx) => !taken.has(idx) && loose(h));
    if (i >= 0) return i;
  }
  return undefined;
}

function headerScore(row: string[]): number {
  const norm = row.map(normHeader);
  let score = 0;
  if (norm.some((h) => DATE_KEYS.includes(h) || h.endsWith('date'))) score += 2;
  if (norm.some((h) => DESC_KEYS.includes(h))) score += 1;
  if (norm.some((h) => AMOUNT_KEYS.includes(h) || DEBIT_KEYS.includes(h) || h.startsWith('amount') || h.startsWith('withdrawal'))) score += 1;
  if (row.some((c) => looksLikeDate(c))) score -= 2; // data rows are not headers
  return score;
}

function column(rows: string[][], idx: number | undefined): string[] {
  if (idx === undefined) return [];
  return rows.map((r) => r[idx] ?? '').filter((v) => v !== '');
}

/** Guess columns purely from cell contents when there is no usable header row. */
function guessByContent(data: string[][]): Partial<ColumnMapping> {
  const width = Math.max(...data.map((r) => r.length));
  const stats = Array.from({ length: width }, (_, i) => {
    const vals = data.map((r) => r[i] ?? '');
    const nonEmpty = vals.filter(Boolean);
    return {
      i,
      date: nonEmpty.filter(looksLikeDate).length / Math.max(1, data.length),
      num: nonEmpty.filter((v) => parseAmount(v) !== null).length / Math.max(1, nonEmpty.length),
      fill: nonEmpty.length / Math.max(1, data.length),
      textLen: nonEmpty.reduce((s, v) => s + (parseAmount(v) === null ? v.length : 0), 0) / Math.max(1, nonEmpty.length),
    };
  });
  const dateCol = [...stats].sort((a, b) => b.date - a.date)[0];
  const rest = stats.filter((s) => s.i !== dateCol.i && !(s.date > 0.5));
  const desc = [...rest].sort((a, b) => b.textLen - a.textLen)[0];
  const numeric = rest.filter((s) => s.i !== desc?.i && s.num > 0.9);
  const out: Partial<ColumnMapping> = { date: dateCol.i, description: desc?.i };
  const partial = numeric.filter((s) => s.fill < 0.95);
  if (partial.length >= 2) {
    out.debit = partial[0].i;
    out.credit = partial[1].i;
  } else if (numeric.length) {
    out.amount = numeric[0].i;
  }
  return out;
}

export interface ParseOptions {
  /** Force a mapping (from the column-mapping UI). */
  mapping?: ColumnMapping;
  currencyHint?: string;
  filename?: string;
}

export function parseStatementCsv(text: string, opts: ParseOptions = {}): ParseResult {
  const rows = readCsv(text);
  const warnings: string[] = [];
  if (!rows.length) {
    return {
      transactions: [],
      mapping: emptyMapping(),
      confidence: 0,
      warnings: ['The file is empty.'],
      headers: [],
      preview: [],
      rows,
    };
  }
  if (opts.mapping) {
    const applied = applyMapping(rows, opts.mapping);
    const headers = opts.mapping.headerRow >= 0 ? rows[opts.mapping.headerRow] : rows[0].map((_, i) => `Column ${i + 1}`);
    return {
      ...applied,
      mapping: opts.mapping,
      confidence: 1,
      headers,
      preview: rows.slice(Math.max(0, opts.mapping.headerRow + 1), opts.mapping.headerRow + 9),
      rows,
    };
  }

  // 1. Find the header row (banks love to put account details above it).
  let headerRow = -1;
  let best = 1;
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const s = headerScore(rows[i]);
    if (s > best) {
      best = s;
      headerRow = i;
      if (s >= 4) break;
    }
  }
  const headers = headerRow >= 0 ? rows[headerRow] : rows[0].map((_, i) => `Column ${i + 1}`);
  const width = Math.max(...rows.map((r) => r.length));
  while (headers.length < width) headers.push(`Column ${headers.length + 1}`);
  const data = rows.slice(headerRow + 1).filter((r) => r.some((c) => looksLikeDate(c)));

  let confidence = 1;
  let m: Partial<ColumnMapping> = {};
  const preset = headerRow >= 0 ? findPreset(headers) : undefined;
  const taken = new Set<number>();
  const byName = (name?: string) => {
    if (!name) return undefined;
    const i = headers.findIndex((h) => normHeader(h) === normHeader(name));
    return i >= 0 ? i : undefined;
  };

  if (preset) {
    m = {
      date: byName(preset.columns.date),
      description: byName(preset.columns.description),
      amount: byName(preset.columns.amount),
      debit: byName(preset.columns.debit),
      credit: byName(preset.columns.credit),
      drcr: byName(preset.columns.drcr),
      currency: byName(preset.columns.currency),
    };
  } else if (headerRow >= 0) {
    const pick = (keys: string[], loose?: (h: string) => boolean) => {
      const i = findCol(headers, keys, taken, loose);
      if (i !== undefined) taken.add(i);
      return i;
    };
    m.date = pick(DATE_KEYS, (h) => h.endsWith('date'));
    m.description = pick(DESC_KEYS);
    m.debit = pick(DEBIT_KEYS, (h) => h.startsWith('withdrawal') || h.startsWith('debit'));
    m.credit = pick(CREDIT_KEYS, (h) => h.startsWith('deposit') || h.startsWith('credit'));
    if (m.debit === undefined || m.credit === undefined) {
      if (m.debit !== undefined) taken.delete(m.debit);
      if (m.credit !== undefined) taken.delete(m.credit);
      m.debit = m.credit = undefined;
      m.amount = pick(AMOUNT_KEYS, (h) => h.startsWith('amount'));
    }
    m.currency = pick(CURRENCY_KEYS);
    // A DR/CR column only counts if its values really look like DR/CR markers.
    const norm = headers.map(normHeader);
    for (const k of DRCR_KEYS) {
      const i = norm.findIndex((h, idx) => h === k && !taken.has(idx));
      if (i < 0) continue;
      const vals = column(data, i);
      if (vals.length && vals.filter((v) => DRCR_VALUE.test(v)).length / vals.length > 0.8) {
        m.drcr = i;
        break;
      }
    }
    if (m.date === undefined || m.description === undefined || (m.amount === undefined && m.debit === undefined)) {
      const guess = guessByContent(data);
      m = { ...guess, ...Object.fromEntries(Object.entries(m).filter(([, v]) => v !== undefined)) };
      confidence -= 0.3;
      warnings.push('Some columns were guessed from their contents. Please check the mapping.');
    }
  } else {
    m = guessByContent(data);
    confidence -= 0.35;
    warnings.push('No header row found, so columns were guessed from their contents.');
  }

  if (m.date === undefined || m.description === undefined || (m.amount === undefined && m.debit === undefined)) {
    return {
      transactions: [],
      mapping: { ...emptyMapping(), ...m, headerRow },
      confidence: 0,
      warnings: [...warnings, 'Could not work out which columns hold the date, description and amount.'],
      headers,
      preview: rows.slice(headerRow + 1, headerRow + 9),
      rows,
    };
  }

  // 2. Formats: dates, decimals, currency, sign convention.
  const currencyFromText = detectCurrencyIn(
    [headers.join(' '), opts.filename ?? '', ...rows.slice(0, Math.min(rows.length, 60)).map((r) => r.join(' '))].join(' '),
  );
  const currency = currencyFromText ?? preset?.currency ?? opts.currencyHint ?? 'USD';
  const dateHint: DateFormat | undefined = preset?.dateFormat ?? (currency === 'USD' ? 'MDY' : 'DMY');
  const df = detectDateFormat(column(data, m.date), dateHint);
  if (df.ambiguous && !preset) {
    confidence -= 0.1;
    warnings.push(`Dates could be read as day/month or month/day. Assumed ${df.format === 'MDY' ? 'month/day' : 'day/month'}.`);
  }
  const amountCols = [m.amount, m.debit, m.credit].filter((v): v is number => v !== undefined);
  const decimal = detectDecimalStyle(amountCols.flatMap((i) => column(data, i)));

  let sign = preset?.sign ?? 'negative-is-debit';
  if (m.amount !== undefined && m.drcr === undefined && !preset?.sign) {
    let neg = 0;
    let pos = 0;
    for (const v of column(data, m.amount)) {
      const a = parseAmount(v, decimal);
      if (!a || a.marker) continue;
      if (a.value < 0) neg++;
      else if (a.value > 0) pos++;
    }
    // Spending rows outnumber income rows on nearly every statement.
    sign = neg >= pos ? 'negative-is-debit' : 'positive-is-debit';
    if (neg === 0 || pos === 0) {
      sign = 'positive-is-debit';
      if (neg > 0) sign = 'negative-is-debit';
    }
  }

  const mapping: ColumnMapping = {
    date: m.date,
    description: m.description,
    amount: m.amount,
    debit: m.debit,
    credit: m.credit,
    drcr: m.drcr,
    currency: m.currency,
    headerRow,
    dateFormat: df.format,
    sign,
    decimal,
    defaultCurrency: currency,
  };

  const applied = applyMapping(rows, mapping);
  const parsedShare = applied.transactions.length / Math.max(1, data.length);
  if (parsedShare < 0.8) confidence -= 0.3;
  if (!applied.transactions.length) confidence = 0;
  if (preset) confidence = Math.max(confidence, 0.95);

  return {
    transactions: applied.transactions,
    mapping,
    confidence: Math.max(0, Math.min(1, confidence)),
    presetId: preset?.id,
    presetName: preset?.name,
    warnings: [...warnings, ...applied.warnings],
    headers,
    preview: rows.slice(headerRow + 1, headerRow + 9),
    rows,
  };
}

export function emptyMapping(): ColumnMapping {
  return { date: 0, description: 1, amount: 2, headerRow: -1, dateFormat: 'DMY', sign: 'negative-is-debit', decimal: 'dot', defaultCurrency: 'USD' };
}

/** Turns raw CSV rows into transactions using a known mapping. */
export function applyMapping(rows: string[][], m: ColumnMapping): { transactions: Transaction[]; warnings: string[] } {
  const transactions: Transaction[] = [];
  let skipped = 0;
  for (const r of rows.slice(m.headerRow + 1)) {
    const date = parseDate(r[m.date] ?? '', m.dateFormat);
    if (!date) {
      if (r.some((c) => c)) skipped++;
      continue;
    }
    const description = (r[m.description] ?? '').replace(/\s+/g, ' ').trim();
    let amount: number | null = null;
    if (m.debit !== undefined || m.credit !== undefined) {
      const d = m.debit !== undefined ? parseAmount(r[m.debit] ?? '', m.decimal) : null;
      const c = m.credit !== undefined ? parseAmount(r[m.credit] ?? '', m.decimal) : null;
      if (d && d.value !== 0) amount = Math.abs(d.value);
      else if (c && c.value !== 0) amount = -Math.abs(c.value);
    } else if (m.amount !== undefined) {
      const a = parseAmount(r[m.amount] ?? '', m.decimal);
      if (a) {
        const markerCell = m.drcr !== undefined ? (r[m.drcr] ?? '').toLowerCase() : '';
        const marker = a.marker ?? (markerCell.startsWith('d') ? 'dr' : markerCell.startsWith('c') ? 'cr' : undefined);
        if (marker) amount = marker === 'dr' ? Math.abs(a.value) : -Math.abs(a.value);
        else amount = m.sign === 'negative-is-debit' ? -a.value : a.value;
      }
    }
    if (amount === null || !Number.isFinite(amount) || amount === 0) {
      skipped++;
      continue;
    }
    const cur = m.currency !== undefined ? (r[m.currency] ?? '').trim().toUpperCase() : '';
    transactions.push({
      date,
      description,
      amount: Math.round(amount * 100) / 100,
      currency: /^[A-Z]{3}$/.test(cur) ? cur : m.defaultCurrency,
    });
  }
  const warnings = skipped ? [`Skipped ${skipped} row${skipped === 1 ? '' : 's'} without a valid date or amount (totals, balances and similar).`] : [];
  return { transactions, warnings };
}
