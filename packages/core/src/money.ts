const LOCALE: Record<string, string> = { INR: 'en-IN', USD: 'en-US', EUR: 'de-DE', GBP: 'en-GB' };

export function formatMoney(amount: number, currency: string, opts: { compact?: boolean } = {}): string {
  const rounded = Math.abs(amount) >= 1000 || Number.isInteger(amount) ? 0 : 2;
  try {
    return new Intl.NumberFormat(LOCALE[currency] ?? 'en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: opts.compact ? 0 : rounded,
      minimumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}
