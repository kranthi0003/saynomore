import { formatMoney, type CurrencyTotals, type Report, type Subscription } from '@saynomore/core';
import { h, svg } from '../dom';

const monthName = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' });
const dayName = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export function nextPayment(s: Subscription) {
  if (!s.active) return 'Inactive';
  return s.nextCharge ? `Expected ${dayName.format(new Date(s.nextCharge))}` : 'Date uncertain';
}

const shapes: Record<string, string> = {
  fitness: 'M4 9l5-5 2 2-5 5zM13 18l5-5 2 2-5 5zM8.5 8.5l7 7M3 6l3-3M18 21l3-3',
  video: 'M3 7Q3 4 6 4H18Q21 4 21 7V17Q21 20 18 20H6Q3 20 3 17ZM10 9l5 3-5 3z',
  other: 'M16 16l5 5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0M8.5 9a2 2 0 1 1 3 1.7q-1 .5-1 1.2M10.5 14h.01',
  apps: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 17h6M17 14v6',
  'cloud-storage': 'M7 18a5 5 0 0 1-.6-10A6 6 0 0 1 18 10a4 4 0 0 1 0 8Z',
  shopping: 'M5 8h14l1 12H4zM9 11V6a3 3 0 0 1 6 0v5',
  music: 'M8 18a3 2.5 0 1 1-6 0 3 2.5 0 0 1 6 0V6l12-3v12a3 2.5 0 1 1-6 0 3 2.5 0 0 1 6 0M8 10l12-3',
  news: 'M4 4h13v14a2 2 0 0 0 4 0V8h-4M4 4v14q0 2 2 2h13M8 8h5M8 12h5M8 16h3',
  wellness: 'M12 20Q3 14 3 9a5 5 0 0 1 9-3 5 5 0 0 1 9 3q0 5-9 11Z',
  ai: 'M10 4q1 8 8 9-7 1-8 8-1-7-8-8 7-1 8-9ZM18 3v6M15 6h6',
};

export function categoryIcon(s: Subscription) {
  const d = shapes[s.category];
  return h('span', { class: 'merchant-icon', 'data-category': s.category, 'aria-hidden': 'true' },
    d ? svg('svg', { viewBox: '0 0 24 24', width: 22, height: 22, fill: 'none', stroke: 'currentColor',
      'stroke-width': 1.7, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg('path', { d }))
      : Array.from(s.name)[0]?.toUpperCase(),
  );
}

function chargeChart(subs: Subscription[], period: NonNullable<Report['period']>, currency: string) {
  // Keep missing months in their calendar positions. This is cash paid, not the monthly equivalent.
  const end = new Date(period.to);
  const months = new Map<string, number>();
  for (let offset = 11; offset >= 0; offset--) {
    const date = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - offset, 1));
    const key = date.toISOString().slice(0, 7);
    if (key >= period.from.slice(0, 7)) months.set(key, 0);
  }
  for (const s of subs) {
    for (const charge of s.charges) {
      const key = charge.date.slice(0, 7);
      if (months.has(key)) months.set(key, months.get(key)! + charge.amount);
    }
  }
  const peak = Math.max(...months.values());
  if (!peak) return null;

  const caption = h('figcaption');
  const bars = h('div', { class: 'bars', role: 'radiogroup', 'aria-label': 'Subscription charges by month' });
  for (const [key, total] of months) {
    const date = new Date(`${key}-01`);
    const month = monthName.format(date);
    const last = key === period.to.slice(0, 7);
    const from = key === period.from.slice(0, 7) ? new Date(period.from).getUTCDate() : 1;
    const to = last ? end.getUTCDate() : new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    const days = from === to ? `${from}` : `${from}–${to}`;
    const label = `${month} ${days}, ${date.getUTCFullYear()}`;
    const amount = total ? formatMoney(total, currency) : 'No entries';
    const show = () => caption.replaceChildren(`Charged · ${label}`, h('strong', null, amount));
    if (last) show();
    const description = `${label}: ${amount}`;
    const radio = h('input', {
      type: 'radio', name: 'charge-month', checked: last, 'aria-label': description, title: description, onChange: show,
    });
    const bar = h('span', { class: 'bar', 'aria-hidden': 'true' });
    bar.style.height = `${100 * total / peak}%`;
    bars.append(h('label', null, radio, bar, h('span', { class: 'month', 'aria-hidden': 'true' }, month)));
  }
  return h('figure', { class: 'history' }, caption, bars);
}

export function spending(totals: CurrencyTotals, subs: Subscription[], period: Report['period']) {
  const { activeCount, monthly, yearly, currency } = totals;
  return h('section', { class: 'spending', 'aria-label': 'Subscription spending' },
    h('div', { class: 'estimate' },
      h('h2', null, 'Monthly estimate'),
      h('strong', null, formatMoney(monthly, currency)),
      h('p', null, `${formatMoney(yearly, currency)} / year`, h('span', null, `${activeCount} active`)),
    ),
    period ? chargeChart(subs, period, currency) : null,
  );
}
