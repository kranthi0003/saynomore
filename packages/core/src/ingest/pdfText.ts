import type { DateFormat, Transaction } from '../types';
import { detectCurrencyIn, detectDateFormat, parseAmount, parseDate } from './primitives';

const DATE_AT_START =
  /^(\d{1,2}[/.\- ]\d{1,2}[/.\- ]\d{2,4}|\d{4}[/.\-]\d{1,2}[/.\-]\d{1,2}|\d{1,2}[ \-](?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[ \-,]+\d{2,4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]* \d{1,2},? \d{4})\b/i;
const AMOUNT_TOKEN = /^\(?[-+]?[₹$€£]?\s?\d{1,3}(?:[,.\s]?\d{2,3})*(?:[.,]\d{2})\)?-?(?:\s?(?:cr|dr))?$/i;
const CREDIT_WORDS = /\b(refund|reversal|cashback|salary|payment received|thank you|interest credit|credited)\b/i;

/**
 * Best-effort parser for text extracted from PDF statements (one string per visual line).
 * Expects lines like "05/01/2025  NETFLIX.COM  649.00  45,210.33" or "Jan 5, 2025 SPOTIFY 11.99".
 */
export function parseStatementLines(
  lines: string[],
  opts: { currencyHint?: string; dateHint?: DateFormat } = {},
): { transactions: Transaction[]; warnings: string[] } {
  const currency = detectCurrencyIn(lines.slice(0, 80).join(' ')) ?? opts.currencyHint ?? 'USD';
  const candidates = lines.map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => DATE_AT_START.test(l));
  const df = detectDateFormat(
    candidates.map((l) => l.match(DATE_AT_START)![1]),
    opts.dateHint ?? (currency === 'USD' ? 'MDY' : 'DMY'),
  );
  const transactions: Transaction[] = [];
  let prevBalance: number | null = null;
  for (const line of candidates) {
    const dm = line.match(DATE_AT_START)!;
    const date = parseDate(dm[1], df.format);
    if (!date) continue;
    let rest = line.slice(dm[0].length).trim();
    // Some statements print a second (value/posting) date right after the first.
    const second = rest.match(DATE_AT_START);
    if (second) rest = rest.slice(second[0].length).trim();

    const tokens = rest.split(' ');
    const amounts: { raw: string; value: number; marker?: 'dr' | 'cr' }[] = [];
    while (tokens.length) {
      let tok = tokens[tokens.length - 1];
      if (/^(cr|dr)\.?$/i.test(tok) && tokens.length > 1) {
        tok = `${tokens[tokens.length - 2]} ${tok}`;
        if (!AMOUNT_TOKEN.test(tok)) break;
        tokens.splice(-2, 2);
      } else {
        if (!AMOUNT_TOKEN.test(tok)) break;
        tokens.pop();
      }
      const decimal = /,\d{2}\)?-?$/.test(tok.replace(/\s?(cr|dr)$/i, '')) ? 'comma' : 'dot';
      const a = parseAmount(tok, decimal);
      if (!a) break;
      amounts.unshift({ raw: tok, ...a });
      if (amounts.length === 3) break;
    }
    if (!amounts.length) continue;
    const description = tokens.join(' ').trim();
    if (!description) continue;

    const txn = amounts.length >= 2 ? amounts[amounts.length - 2] : amounts[0];
    const balance = amounts.length >= 2 ? amounts[amounts.length - 1].value : null;
    let debit: boolean;
    if (txn.marker) debit = txn.marker === 'dr';
    else if (txn.value < 0) debit = true;
    else if (balance !== null && prevBalance !== null && Math.abs(Math.abs(balance - prevBalance) - Math.abs(txn.value)) < 0.01) {
      debit = balance < prevBalance;
    } else debit = !CREDIT_WORDS.test(description);
    if (balance !== null) prevBalance = balance;
    const value = Math.abs(txn.value);
    if (!value) continue;
    transactions.push({ date, description, amount: debit ? value : -value, currency });
  }
  const warnings = ['PDF import is in beta. Please check the results, or export a CSV from your bank for best accuracy.'];
  if (!transactions.length) warnings.push('No transactions could be read from this PDF.');
  return { transactions, warnings };
}
