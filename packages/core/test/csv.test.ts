import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAmount, parseDate, parseStatementCsv, readCsv } from '../src';

const fx = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

describe('primitives', () => {
  it('parses Indian, US, EU and marker amounts', () => {
    expect(parseAmount('₹1,23,456.78')?.value).toBe(123456.78);
    expect(parseAmount('(45.00)')?.value).toBe(-45);
    expect(parseAmount('45.00-')?.value).toBe(-45);
    expect(parseAmount('-$12.99')?.value).toBe(-12.99);
    expect(parseAmount('1.234,56 €', 'comma')?.value).toBe(1234.56);
    expect(parseAmount('1,200.00 Dr')).toEqual({ value: 1200, marker: 'dr' });
    expect(parseAmount('Total')).toBeNull();
  });

  it('parses dates in every supported shape', () => {
    expect(parseDate('05/01/25', 'DMY')).toBe('2025-01-05');
    expect(parseDate('05/01/2025', 'MDY')).toBe('2025-05-01');
    expect(parseDate('2025-01-31', 'DMY')).toBe('2025-01-31');
    expect(parseDate('12-Jan-2025', 'MDY')).toBe('2025-01-12');
    expect(parseDate('Jan 12, 2025', 'DMY')).toBe('2025-01-12');
    expect(parseDate('31/02/2025', 'DMY')).toBeNull();
  });

  it('reads quoted CSV with embedded commas and quotes', () => {
    expect(readCsv('a,"b, c","d ""q"""\n1,2,3')).toEqual([
      ['a', 'b, c', 'd "q"'],
      ['1', '2', '3'],
    ]);
  });
});

describe('parseStatementCsv', () => {
  it('skips bank preamble and totals, uses debit/credit columns (ICICI)', () => {
    const r = parseStatementCsv(fx('icici-preamble.csv'));
    expect(r.presetId).toBe('icici-savings');
    expect(r.transactions).toHaveLength(4);
    expect(r.transactions[0]).toEqual({ date: '2025-01-05', description: 'UPI/500112233445/NETFLIX/netflixupi@hdfc/Payment', amount: 649, currency: 'INR' });
    expect(r.transactions[1].amount).toBe(-145000);
  });

  it('handles a signed amount column with MM/DD dates (US)', () => {
    const r = parseStatementCsv(fx('us-signed.csv'));
    expect(r.mapping.dateFormat).toBe('MDY');
    expect(r.mapping.sign).toBe('negative-is-debit');
    expect(r.transactions.find((t) => t.description === 'SPOTIFY USA')).toMatchObject({ date: '2025-01-31', amount: 11.99 });
    expect(r.transactions.find((t) => t.description.startsWith('PAYROLL'))!.amount).toBe(-2500);
  });

  it('handles semicolons, comma decimals and a currency column (EU)', () => {
    const r = parseStatementCsv(fx('eu-semicolon.csv'));
    expect(r.mapping.decimal).toBe('comma');
    expect(r.transactions.map((t) => t.amount)).toEqual([10.99, 10.99, 12.99, -3250]);
    expect(r.transactions[0]).toMatchObject({ date: '2025-01-02', currency: 'EUR' });
  });

  it('uses a Dr/Cr column and currency symbols in cells', () => {
    const r = parseStatementCsv(fx('drcr-column.csv'));
    expect(r.transactions.map((t) => t.amount)).toEqual([1675.6, 1675.6, -499]);
    expect(r.transactions[0].currency).toBe('INR');
  });

  it('guesses columns without a header but lowers confidence', () => {
    const r = parseStatementCsv(fx('headerless.csv'), { currencyHint: 'USD' });
    expect(r.confidence).toBeLessThan(0.7);
    expect(r.transactions).toHaveLength(3);
    expect(r.transactions[0]).toMatchObject({ description: 'GOOGLE *Google One', amount: 2.99 });
  });

  it('applies an explicit mapping from the mapping UI', () => {
    const r = parseStatementCsv(fx('headerless.csv'), {
      mapping: { date: 0, description: 1, amount: 2, headerRow: -1, dateFormat: 'DMY', sign: 'positive-is-debit', decimal: 'dot', defaultCurrency: 'GBP' },
    });
    expect(r.transactions[0]).toEqual({ date: '2025-01-03', description: 'GOOGLE *Google One', amount: 2.99, currency: 'GBP' });
  });
});
