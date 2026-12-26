import {
  cadenceUnit,
  computeTotals,
  formatMoney,
  getService,
  yearlySavings,
  reportToCsv,
  reportToMarkdown,
  cancelChecklist,
  categoryLabel,
  type FlagType,
  type Report,
  type Subscription,
} from '@saynomore/core';
import { h, svg, toast, copyText, download, countUp, modal, append } from '../dom';
import type { Ctx } from '../main';
import { openKit, openRename, identifyWithAi } from './kit';

const FILTERS: { id: 'all' | 'attention' | FlagType; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'attention', label: '🚩 Needs attention' },
  { id: 'price-increase', label: '📈 Price went up' },
  { id: 'trial-converted', label: '🪤 Trial turned paid' },
  { id: 'billed-twice', label: '👯 Billed twice' },
  { id: 'overlap', label: '🔁 Overlap' },
  { id: 'renewal-soon', label: '⏰ Renewal soon' },
  { id: 'quiet-drip', label: '💧 Quiet drip' },
  { id: 'unknown-merchant', label: '❓ Unknown' },
  { id: 'stopped', label: '💤 Stopped' },
];

const FLAG_ICON: Record<FlagType, string> = {
  'price-increase': '📈',
  'trial-converted': '🪤',
  'billed-twice': '👯',
  overlap: '🔁',
  'renewal-soon': '⏰',
  'quiet-drip': '💧',
  stopped: '💤',
  'unknown-merchant': '❓',
};

const ATTENTION = new Set<FlagType>(['price-increase', 'trial-converted', 'billed-twice', 'overlap', 'renewal-soon', 'quiet-drip', 'unknown-merchant']);

const QUIPS: { per: Record<string, number>; text: (n: number) => string }[] = [
  { per: { INR: 250, USD: 5.5, EUR: 4, GBP: 4 }, text: (n) => `That's about ${n} fancy coffees a year. ☕` },
  { per: { INR: 400, USD: 15, EUR: 12, GBP: 11 }, text: (n) => `That's roughly ${n} pizza nights. 🍕` },
  { per: { INR: 1500, USD: 60, EUR: 50, GBP: 45 }, text: (n) => `Enough for ${n} nice dinners out. 🍽️` },
];

let currentFilter: (typeof FILTERS)[number]['id'] = 'all';
let currentCurrency: string | null = null;

export async function renderReport(main: HTMLElement, ctx: Ctx): Promise<void> {
  main.replaceChildren(h('div', { class: 'loading' }, h('div', { class: 'spinner', 'aria-hidden': 'true' }), 'Hunting for leaks…'));
  const report = await ctx.api.report();
  ctx.report = report;
  const all = [...report.subscriptions, ...report.bills];
  if (!report.transactionCount) {
    main.replaceChildren(emptyState(ctx));
    return;
  }
  const currencies = report.totals.map((t) => t.currency);
  if (!currentCurrency || !currencies.includes(currentCurrency)) currentCurrency = currencies[0] ?? null;
  const cur = currentCurrency!;
  const subs = report.subscriptions.filter((s) => s.currency === cur);
  const bills = report.bills.filter((s) => s.currency === cur);

  const heroNumber = h('span', { class: 'hero-number', 'data-value': '0' }, formatMoney(0, cur));
  const heroSub = h('p', { class: 'hero-sub' });
  const heroQuip = h('p', { class: 'hero-quip' });
  const heroLabel = h('p', { class: 'hero-label' });
  const stats = h('div', { class: 'stats' });
  const plan = h('aside', { class: 'plan card', 'aria-label': 'Your cancel plan' });
  const grid = h('div', { class: 'grid', id: 'sub-grid' });
  const chips = h('div', { class: 'chips', role: 'toolbar', 'aria-label': 'Filter subscriptions' });

  const updateTotals = () => {
    const t = computeTotals([...subs, ...bills]).find((x) => x.currency === cur) ?? { savingsYearly: 0, potentialYearly: 0, monthly: 0, yearly: 0, activeCount: 0 };
    const decided = t.savingsYearly > 0;
    heroLabel.textContent = decided ? 'Your plan saves' : 'You could save up to';
    countUp(heroNumber, decided ? t.savingsYearly : t.potentialYearly, (n) => formatMoney(Math.round(n), cur, { compact: true }));
    heroSub.replaceChildren(
      decided
        ? `From ${plural([...subs, ...bills].filter((s) => yearlySavings(s) > 0).length, 'cancel or downgrade decision')}. Flagged leaks total ${formatMoney(t.potentialYearly, cur, { compact: true })} a year.`
        : `That's what the flagged subscriptions below cost you each year. Mark them Cancel or Downgrade to build your plan.`,
    );
    const amount = decided ? t.savingsYearly : t.potentialYearly;
    const quip = QUIPS.map((q) => ({ q, n: Math.floor(amount / (q.per[cur] ?? q.per.USD)) })).filter((x) => x.n >= 2 && x.n <= 400);
    heroQuip.textContent = quip.length ? quip[Math.floor(amount) % quip.length].q.text(quip[Math.floor(amount) % quip.length].n) : '';
    stats.replaceChildren(
      stat(String(t.activeCount), 'active subscriptions'),
      stat(formatMoney(t.monthly, cur, { compact: true }), 'per month'),
      stat(formatMoney(t.yearly, cur, { compact: true }), 'per year'),
      stat(String(subs.filter((s) => s.active && s.flags.some((f) => ATTENTION.has(f.type))).length), 'need attention'),
    );
    renderPlan(plan, ctx, [...subs, ...bills], cur, () => updateTotals());
  };

  const renderGrid = () => {
    const list = subs.filter((s) => {
      if (currentFilter === 'all') return true;
      if (currentFilter === 'attention') return s.active && s.flags.some((f) => ATTENTION.has(f.type));
      return s.flags.some((f) => f.type === currentFilter);
    });
    grid.replaceChildren(
      ...(list.length ? list.map((s) => card(s, ctx, updateTotals)) : [h('p', { class: 'muted empty-filter' }, 'Nothing here. Nice. 🎉')]),
    );
    chips.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === currentFilter)));
  };

  for (const f of FILTERS) {
    const count = f.id === 'all' ? subs.length : subs.filter((s) => (f.id === 'attention' ? s.active && s.flags.some((x) => ATTENTION.has(x.type)) : s.flags.some((x) => x.type === f.id))).length;
    if (!count && f.id !== 'all') continue;
    chips.appendChild(
      h('button', { class: 'chip', 'data-id': f.id, 'aria-pressed': 'false', onClick: () => { currentFilter = f.id; renderGrid(); } }, f.label, h('span', { class: 'chip-count' }, String(count))),
    );
  }

  const unknown = subs.filter((s) => s.active && s.flags.some((f) => f.type === 'unknown-merchant'));
  const toolbar = h(
    'div',
    { class: 'toolbar' },
    chips,
    unknown.length
      ? h('button', { class: 'btn btn-ghost', onClick: () => identifyWithAi(ctx, unknown) }, `✨ Identify ${unknown.length} unknown with AI`)
      : null,
  );

  main.replaceChildren(
    h(
      'section',
      { class: 'hero card', 'aria-live': 'polite' },
      h('div', { class: 'hero-main' }, heroLabel, h('div', { class: 'hero-figure' }, heroNumber, h('span', { class: 'hero-per' }, '/year')), heroSub, heroQuip),
      stats,
      currencies.length > 1
        ? h('div', { class: 'currency-tabs', role: 'tablist' }, ...currencies.map((c) => h('button', { class: 'chip', role: 'tab', 'aria-selected': String(c === cur), onClick: () => { currentCurrency = c; renderReport(main, ctx); } }, c)))
        : null,
      report.period ? h('p', { class: 'period muted' }, `From ${report.transactionCount} transactions, ${report.period.from} to ${report.period.to}. ${ctx.api.demo ? 'Analyzed in your browser.' : 'Analyzed on your server.'}`) : null,
    ),
    h('div', { class: 'layout' }, h('div', { class: 'layout-main' }, h('h2', { class: 'section-title' }, 'Subscriptions'), toolbar, grid, billsSection(bills, ctx, updateTotals)), plan),
  );
  renderGrid();
  updateTotals();
  void all;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function stat(value: string, label: string) {
  return h('div', { class: 'stat' }, h('strong', null, value), h('span', null, label));
}

function emptyState(ctx: Ctx) {
  return h(
    'section',
    { class: 'empty card' },
    h('div', { class: 'empty-emoji', 'aria-hidden': 'true' }, '🕵️'),
    h('h1', null, 'No statements yet'),
    h('p', null, 'Drop in a few months of bank or credit card statements (CSV or PDF). Say No More finds the recurring charges, flags the leaks, and helps you cancel them. Everything stays on this server.'),
    h('button', { class: 'btn btn-primary', onClick: () => ctx.go('#/import') }, 'Import statements →'),
  );
}

function sparkline(s: Subscription): SVGElement {
  const pts = s.charges.slice(-14);
  const w = 120;
  const hgt = 32;
  const max = Math.max(...pts.map((c) => c.amount));
  const min = Math.min(...pts.map((c) => c.amount));
  const span = max - min || max || 1;
  const xy = pts.map((c, i) => [pts.length === 1 ? w / 2 : (i / (pts.length - 1)) * (w - 8) + 4, hgt - 6 - ((c.amount - min) / span) * (hgt - 12)]);
  const path = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  return svg(
    'svg',
    { viewBox: `0 0 ${w} ${hgt}`, width: w, height: hgt, class: 'spark', role: 'img', 'aria-label': `Price history: ${pts.map((c) => formatMoney(c.amount, s.currency)).join(', ')}` },
    svg('path', { d: path, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }),
    ...xy.map(([x, y]) => svg('circle', { cx: x, cy: y, r: 2.5, fill: 'currentColor' })),
  );
}

function card(s: Subscription, ctx: Ctx, onChange: () => void): HTMLElement {
  const service = getService(s.serviceId);
  const el = h('article', { class: `sub card decision-${s.decision}${s.active ? '' : ' inactive'}`, 'data-id': s.id });
  const downgradeInput = h('input', {
    type: 'number',
    min: '0',
    step: 'any',
    class: 'downgrade-input',
    placeholder: `New price per ${cadenceUnit(s.cadence)}`,
    'aria-label': `New ${s.name} price per ${cadenceUnit(s.cadence)}`,
    value: s.downgradeTo !== undefined ? String(s.downgradeTo) : '',
    hidden: s.decision !== 'downgrade',
    onChange: async () => {
      const v = downgradeInput.value === '' ? null : Number(downgradeInput.value);
      s.downgradeTo = v ?? undefined;
      await ctx.api.updateSub(s.id, { downgradeTo: v });
      onChange();
    },
  });
  const setDecision = async (d: Subscription['decision']) => {
    const next = s.decision === d ? 'undecided' : d;
    s.decision = next;
    el.className = `sub card decision-${next}${s.active ? '' : ' inactive'}`;
    el.querySelectorAll<HTMLButtonElement>('.seg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.d === next)));
    downgradeInput.hidden = next !== 'downgrade';
    if (next === 'downgrade') downgradeInput.focus();
    if (next === 'cancel') {
      el.classList.add('stamp-in');
      setTimeout(() => el.classList.remove('stamp-in'), 700);
    }
    try {
      await ctx.api.updateSub(s.id, { decision: next });
    } catch (e) {
      toast((e as Error).message, 'error');
    }
    onChange();
  };
  const seg = h(
    'div',
    { class: 'seg', role: 'group', 'aria-label': `Decision for ${s.name}` },
    ...(['keep', 'cancel', 'downgrade'] as const).map((d) =>
      h('button', { 'data-d': d, 'aria-pressed': String(s.decision === d), onClick: () => setDecision(d), disabled: !s.active }, { keep: '👍 Keep', cancel: '✋ Cancel', downgrade: '⬇️ Downgrade' }[d]),
    ),
  );
  const unknown = s.flags.some((f) => f.type === 'unknown-merchant');
  append(el, [
    h('div', { class: 'stamp', 'aria-hidden': 'true' }, 'SAY NO MORE'),
    h(
      'header',
      { class: 'sub-head' },
      h('span', { class: 'sub-emoji', 'aria-hidden': 'true' }, s.emoji),
      h('div', { class: 'sub-title' }, h('h3', null, s.name), h('p', { class: 'muted small', title: s.sampleDescriptor }, service ? categoryLabel(s.category) : s.sampleDescriptor)),
      h('span', { class: `pill pill-${s.cadence}` }, s.cadence === 'unknown' ? 'once' : s.cadence),
    ),
    h(
      'div',
      { class: 'sub-money' },
      h('div', null, h('strong', { class: 'amount' }, formatMoney(s.amount, s.currency)), h('span', { class: 'muted' }, ` / ${cadenceUnit(s.cadence)}`)),
      h('div', { class: 'yearly' }, h('strong', null, formatMoney(s.yearly, s.currency, { compact: true })), h('span', { class: 'muted' }, ' / year')),
    ),
    s.flags.length
      ? h('ul', { class: 'flags' }, ...s.flags.map((f) => h('li', { class: `flag flag-${f.type}` }, h('span', { class: 'flag-title' }, `${FLAG_ICON[f.type]} ${f.title}`), h('span', { class: 'flag-detail' }, f.detail))))
      : null,
    h(
      'div',
      { class: 'sub-meta' },
      sparkline(s),
      h(
        'dl',
        null,
        h('div', null, h('dt', null, 'First seen'), h('dd', null, s.firstSeen)),
        h('div', null, h('dt', null, s.active ? 'Next charge' : 'Last charge'), h('dd', null, s.active ? (s.nextCharge ?? '?') : s.lastSeen)),
        h('div', null, h('dt', null, 'Charges'), h('dd', null, String(s.charges.length))),
      ),
    ),
    s.active ? h('div', { class: 'decide' }, seg, downgradeInput) : null,
    h(
      'div',
      { class: 'sub-actions' },
      h('button', { class: 'btn btn-small', onClick: () => openKit(ctx, s, onChange) }, s.active ? '🧰 Cancel kit' : '🧾 Refund kit'),
      unknown ? h('button', { class: 'btn btn-small btn-ghost', onClick: () => openRename(ctx, s) }, '🏷️ Who is this?') : null,
      h(
        'button',
        {
          class: 'btn btn-small btn-ghost',
          title: 'Hide this item if it is not a subscription',
          onClick: async () => {
            await ctx.api.updateSub(s.id, { dismissed: true });
            toast(`Hid ${s.name}. Restore it from Settings.`);
            ctx.refresh();
          },
        },
        'Not a subscription',
      ),
    ),
  ]);
  return el;
}

function billsSection(bills: Subscription[], ctx: Ctx, onChange: () => void) {
  if (!bills.length) return null;
  return h(
    'details',
    { class: 'bills' },
    h('summary', null, h('h2', { class: 'section-title inline' }, `Other recurring payments (${bills.length})`), h('span', { class: 'muted small' }, ' Rent, EMIs, investments and utilities. Not counted as leaks.')),
    h('div', { class: 'grid' }, ...bills.map((b) => card(b, ctx, onChange))),
  );
}

function renderPlan(plan: HTMLElement, ctx: Ctx, items: Subscription[], cur: string, onChange: () => void) {
  const chosen = items.filter((s) => s.active && (s.decision === 'cancel' || s.decision === 'downgrade'));
  const total = chosen.reduce((sum, s) => sum + yearlySavings(s), 0);
  const report = ctx.report!;
  const merged: Report = { ...report, subscriptions: report.subscriptions.map((s) => items.find((i) => i.id === s.id) ?? s), bills: report.bills.map((s) => items.find((i) => i.id === s.id) ?? s) };
  plan.replaceChildren(
    h('h2', null, '✋ Your cancel plan'),
    chosen.length
      ? h(
          'ol',
          { class: 'plan-list' },
          ...chosen.map((s) =>
            h(
              'li',
              { class: s.done ? 'done' : '' },
              h('label', null,
                h('input', {
                  type: 'checkbox',
                  checked: !!s.done,
                  onChange: async (e: Event) => {
                    s.done = (e.target as HTMLInputElement).checked;
                    await ctx.api.updateSub(s.id, { done: s.done });
                    if (s.done) toast(`Nice. ${s.name}: said no. 🎉`);
                    onChange();
                  },
                }),
                h('span', null, `${s.decision === 'cancel' ? 'Cancel' : 'Downgrade'} ${s.name}`),
              ),
              h('span', { class: 'plan-save' }, `${formatMoney(yearlySavings(s), cur, { compact: true })}/yr`),
            ),
          ),
        )
      : h('p', { class: 'muted' }, 'Mark subscriptions as Cancel or Downgrade and they show up here as a checklist.'),
    h('div', { class: 'plan-total' }, h('span', null, 'Total saved'), h('strong', null, `${formatMoney(total, cur, { compact: true })}/yr`)),
    h(
      'div',
      { class: 'plan-actions' },
      h('button', { class: 'btn btn-primary btn-block', disabled: !chosen.length, onClick: () => copyText(cancelChecklist(merged), 'Checklist copied') }, '📋 Copy checklist'),
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn btn-small', onClick: () => download('saynomore-report.csv', reportToCsv(merged), 'text/csv') }, '⬇️ CSV'),
        h('button', { class: 'btn btn-small', onClick: () => download('saynomore-report.md', reportToMarkdown(merged), 'text/markdown') }, '⬇️ Markdown'),
        h('button', { class: 'btn btn-small', onClick: () => modal('Report preview', h('pre', { class: 'pre' }, reportToMarkdown(merged)), { wide: true }) }, '👀 Preview'),
      ),
    ),
  );
}
