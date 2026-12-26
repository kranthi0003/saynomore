import {
  cadenceUnit,
  cancelChecklist,
  computeTotals,
  formatMoney,
  reportToCsv,
  reportToMarkdown,
  yearlySavings,
  type Decision,
  type FlagType,
  type Report,
  type Subscription,
} from '@saynomore/core';
import { h, toast, copyText, download, modal } from '../dom';
import type { Ctx } from '../main';
import { chargeHistory, identifyWithAi, openKit, openRename } from './kit';
import { categoryIcon, nextPayment, spending } from './spending';

type View = 'review' | 'all' | 'plan';

const reasons: Record<FlagType, string> = {
  'trial-converted': 'Trial became a paid plan',
  'price-increase': 'Price went up',
  'billed-twice': 'Possible double billing',
  overlap: 'Similar services',
  'renewal-soon': 'Annual renewal coming up',
  'quiet-drip': 'Long-running charge',
  'unknown-merchant': 'Unrecognized merchant',
  stopped: 'Payments stopped',
};

const flagged = (s: Subscription) => s.active && s.flags.some((f) => f.type !== 'stopped');
const needsReview = (s: Subscription) => flagged(s) && s.decision === 'undecided';
const inPlan = (s: Subscription) => s.active && (s.decision === 'cancel' || s.decision === 'downgrade');
const amount = (s: Subscription) => formatMoney(s.amount, s.currency);
const shortName = (s: Subscription) => s.serviceId && s.name.length > 32 ? s.name.split(' (')[0] : s.name;

function reason(s: Subscription) {
  if (!s.active) return `Last charged ${s.lastSeen}`;
  if (s.decision === 'keep') return 'Keeping';
  if (inPlan(s)) return `${s.done ? 'Done' : 'In your plan'} · ${s.decision === 'cancel' ? 'Cancel' : 'Downgrade'}`;
  const flag = s.flags[0];
  if (!flag) return 'Recurring payment';
  if (flag.type === 'overlap') return `You pay for ${flag.title}`;
  if (flag.type === 'price-increase' && s.charges[0]) return `Price went up from ${formatMoney(s.charges[0].amount, s.currency)}`;
  return reasons[flag.type];
}

export async function renderReport(main: HTMLElement, ctx: Ctx): Promise<void> {
  main.replaceChildren(h('p', { class: 'loading' }, 'Checking recurring payments…'));
  const report = await ctx.api.report();
  ctx.report = report;
  if (!report.transactionCount) {
    main.replaceChildren(h('section', { class: 'empty card' },
      h('h1', null, 'No statements yet'),
      h('p', { class: 'muted' }, 'Import a few months of bank or card statements to find your subscriptions. Your files stay on this server.'),
      h('button', { class: 'btn btn-primary', onClick: () => ctx.go('#/import') }, 'Import statements →'),
    ));
    return;
  }

  const currency = h('select', { class: 'select', 'aria-label': 'Currency' },
    ...report.totals.map((t) => h('option', { value: t.currency }, t.currency)),
  );
  const content = h('section', { class: 'report' });
  main.replaceChildren(content);

  function showCurrency() {
    const cur = currency.value;
    const subs = report.subscriptions.filter((s) => s.currency === cur);
    const bills = report.bills.filter((s) => s.currency === cur);
    const items = [...subs, ...bills];
    let view: View = subs.some(needsReview) ? 'review' : items.some(inPlan) ? 'plan' : 'all';
    const heading = h('h1', { tabindex: '-1' }, 'Your subscriptions');
    const intro = h('div', { class: 'intro' });
    const totals = report.totals.find((t) => t.currency === cur);
    const overview = totals && subs.length ? spending(totals, subs, report.period) : null;
    const list = h('div', { class: 'report-body' });
    const tabs = h('div', { class: 'views', role: 'group', 'aria-label': 'Subscription views' });
    const filter = h('select', { class: 'select', 'aria-label': 'Filter subscriptions', onChange: renderList },
      h('option', { value: '' }, 'All reasons'),
      h('option', { value: 'flagged' }, 'All flagged charges'),
      ...Object.entries(reasons).filter(([type]) => subs.some((s) => s.flags.some((f) => f.type === type)))
        .map(([type, label]) => h('option', { value: type }, label)),
    );

    function switchView(next: View) {
      view = next;
      render();
      tabs.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
    }

    function review(s: Subscription) {
      const index = subs.filter(needsReview).indexOf(s);
      openReview(ctx, s, () => {
        report.totals = computeTotals([...report.subscriptions, ...report.bills]);
        render();
        const next = view === 'review' ? subs.filter(needsReview)[index] : s;
        const target = Array.from(list.querySelectorAll<HTMLButtonElement>('[data-item]')).find((b) => b.dataset.item === next?.id);
        const group = target?.closest('details');
        if (group) group.open = true;
        (target ?? tabs.querySelector<HTMLButtonElement>('[aria-pressed="true"]') ?? heading).focus();
      });
    }

    function row(s: Subscription) {
      return h('button', { class: 'charge', 'data-item': s.id, onClick: () => review(s) },
        categoryIcon(s),
        h('span', { class: 'merchant' }, h('strong', null, shortName(s)), h('span', null, nextPayment(s))),
        h('span', { class: 'reason', 'data-flag': s.decision === 'undecided' ? s.flags[0]?.type : undefined }, reason(s)),
        h('span', { class: 'price' }, h('strong', null, amount(s)), h('span', null, ` / ${cadenceUnit(s.cadence)}`)),
        h('span', { class: 'chevron', 'aria-hidden': 'true' }, '›'),
      );
    }

    function renderList() {
      if (view === 'plan') {
        const chosen = items.filter(inPlan);
        list.replaceChildren(chosen.length
          ? plan(ctx, report, chosen, review)
          : h('p', { class: 'empty-list' }, 'No changes planned. Select a subscription to plan a cancellation or downgrade.'));
        return;
      }
      const shown = view === 'review' ? subs.filter(needsReview) : subs.filter((s) =>
        !filter.value || (filter.value === 'flagged' ? flagged(s) : s.flags.some((f) => f.type === filter.value)));
      const unknown = subs.filter((s) => s.active && s.flags.some((f) => f.type === 'unknown-merchant'));
      const rows = shown.length ? h('div', { class: 'charges-list' }, ...shown.map(row))
        : h('p', { class: 'empty-list' }, view === 'review' ? 'All caught up. You can change any decision under All.'
          : filter.value ? 'No charges match this filter.' : 'No subscriptions found. Try importing more months of statements.');
      if (view === 'review') {
        list.replaceChildren(rows);
        return;
      }
      list.replaceChildren(h('div', { class: 'list-tools' }, filter,
        unknown.length && !ctx.api.demo ? h('button', { class: 'text-btn', onClick: () => identifyWithAi(ctx, unknown) }, 'Identify unknown merchants with AI') : null,
      ), rows);
      if (bills.length) list.append(h('details', { class: 'more' },
        h('summary', null, `Other recurring payments (${bills.length})`),
        h('p', { class: 'muted' }, 'Bills, rent and investments are separate from subscription spending.'),
        h('div', { class: 'charges-list' }, ...bills.map(row)),
      ));
    }

    function render() {
      const queue = subs.filter(needsReview);
      const chosen = items.filter(inPlan);
      const started = subs.some((s) => flagged(s) && s.decision !== 'undecided');
      intro.replaceChildren(
        heading,
        h('div', { class: 'row wrap' },
          report.totals.length > 1 ? currency : null,
          queue.length ? h('button', { class: 'btn btn-primary', onClick: () => {
            if (view !== 'review') switchView('review');
            review(queue[0]);
          } }, started ? 'Review next →' : 'Start review →') : null,
        ),
      );
      const tab = (key: View, label: string, n: number) => h('button', {
        'aria-pressed': String(view === key), onClick: () => switchView(key),
      }, label, h('span', null, String(n)));
      tabs.replaceChildren(tab('review', 'To review', queue.length), tab('all', 'All', subs.length), tab('plan', 'My plan', chosen.length));
      if (chosen.length && view !== 'plan') {
        const savings = chosen.reduce((sum, s) => sum + yearlySavings(s), 0);
        tabs.append(h('span', { class: 'plan-hint' }, `${formatMoney(savings, cur)}/year in planned savings`));
      }
      renderList();
    }

    content.replaceChildren(intro, ...(overview ? [overview] : []), tabs, list, reportTools(report, cur));
    render();
  }
  currency.addEventListener('change', showCurrency);
  showCurrency();
}

function openReview(ctx: Ctx, s: Subscription, onSaved: () => void) {
  const unit = cadenceUnit(s.cadence);
  const price = h('input', {
    class: 'input', type: 'number', min: '0', step: 'any', required: true, value: s.downgradeTo ?? '',
    onInput: () => price.setCustomValidity(''),
  });
  const error = h('p', { class: 'form-error', role: 'alert' });
  const actions = h('fieldset', { class: 'decisions' });
  const save = async (decision: Decision, downgradeTo?: number) => {
    actions.disabled = true;
    try {
      const done = s.decision === decision && s.downgradeTo === downgradeTo && !!s.done;
      await ctx.api.updateSub(s.id, { decision, downgradeTo: downgradeTo ?? null, done });
      Object.assign(s, { decision, downgradeTo, done });
      dialog.close();
      onSaved();
      toast(decision === 'keep' ? `Keeping ${shortName(s)}. Change this under All.`
        : decision === 'undecided' ? 'Decision cleared.' : `${shortName(s)} in My plan · ${formatMoney(yearlySavings(s), s.currency)}/year in estimated savings`);
    } catch (e) {
      error.textContent = (e as Error).message;
      actions.disabled = false;
    }
  };
  const form = h('form', {
    class: 'stack', hidden: true,
    onSubmit: (e: Event) => {
      e.preventDefault();
      if (price.valueAsNumber >= s.amount) {
        price.setCustomValidity(`Enter a price below ${amount(s)}.`);
        price.reportValidity();
        return;
      }
      void save('downgrade', price.valueAsNumber);
    },
  },
    h('label', { class: 'field' }, `New price per ${unit} (${s.currency})`, price),
    h('button', { class: 'btn btn-primary', type: 'submit' }, 'Save downgrade'),
  );
  const downgrade = h('button', {
    class: 'btn', 'aria-expanded': 'false',
    onClick: () => {
      form.hidden = !form.hidden;
      downgrade.setAttribute('aria-expanded', String(!form.hidden));
      if (!form.hidden) price.focus();
    },
  }, s.decision === 'downgrade' ? 'Edit price' : 'Downgrade');
  actions.append(
    h('div', { class: 'review-options' },
      h('button', { class: 'btn', disabled: s.decision === 'keep', onClick: () => save('keep') }, s.decision === 'keep' ? 'Keeping' : 'Keep'),
      h('button', { class: 'btn', disabled: s.decision === 'cancel', onClick: () => save('cancel') }, s.decision === 'cancel' ? 'In cancel plan' : 'Plan to cancel'),
      downgrade,
    ),
    form,
    h('p', { class: 'muted small' }, 'This only updates your plan. Nothing is cancelled automatically.'),
  );
  if (s.decision !== 'undecided') actions.append(h('button', { class: 'text-btn', onClick: () => save('undecided') }, 'Clear decision'));
  const dialog = modal(s.name, h('div', { class: 'review stack' },
    h('div', { class: 'review-price' }, h('strong', null, amount(s)), ` / ${unit}`),
    ...s.flags.map((flag) => h('div', { class: 'finding' }, h('strong', null, reasons[flag.type]), h('p', null, flag.detail))),
    s.flags.some((f) => f.type === 'unknown-merchant')
      ? h('button', { class: 'text-btn', onClick: () => { dialog.close(); openRename(ctx, s); } }, 'Identify this merchant') : null,
    s.active ? h('p', { class: 'muted' },
      `${formatMoney(s.yearly, s.currency)} a year.${s.nextCharge ? ` Next charge expected around ${s.nextCharge}.` : ''}`) : null,
    s.active ? actions : null,
    error,
    chargeHistory(s),
    h('div', { class: 'review-tools' },
      h('button', { class: 'text-btn', onClick: () => { dialog.close(); openKit(ctx, s); } }, s.active ? 'How to cancel' : 'Request a refund'),
      h('button', { class: 'text-btn muted', onClick: async () => {
        try {
          await ctx.api.updateSub(s.id, { dismissed: true });
          dialog.close();
          toast(`Hid ${shortName(s)}. Restore it from Settings.`);
          ctx.refresh();
        } catch (e) {
          error.textContent = (e as Error).message;
        }
      } }, s.kind === 'bill' ? 'Hide payment' : 'Not a subscription'),
    ),
  ));
}

function plan(ctx: Ctx, report: Report, chosen: Subscription[], review: (s: Subscription) => void) {
  const savings = chosen.reduce((sum, s) => sum + yearlySavings(s), 0);
  const rows = chosen.map((s) => {
    const check = h('input', {
      type: 'checkbox', checked: !!s.done, 'aria-label': `Mark ${s.name} as done`,
      onChange: async () => {
        check.disabled = true;
        try {
          await ctx.api.updateSub(s.id, { done: check.checked });
          s.done = check.checked;
        } catch (e) {
          check.checked = !!s.done;
          toast((e as Error).message, 'error');
        } finally {
          check.disabled = false;
        }
      },
    });
    return h('li', null, check,
      h('div', { class: 'merchant' },
        h('strong', null, `${s.decision === 'cancel' ? 'Cancel' : 'Downgrade'} ${shortName(s)}`),
        h('span', null, s.decision === 'downgrade' && s.downgradeTo !== undefined ? `New price: ${formatMoney(s.downgradeTo, s.currency)} / ${cadenceUnit(s.cadence)}` : amount(s) + ' / ' + cadenceUnit(s.cadence)),
      ),
      h('div', { class: 'row wrap' },
        h('button', { class: 'text-btn', 'data-item': s.id, onClick: () => review(s) }, 'Edit'),
        h('button', { class: 'btn btn-small', onClick: () => openKit(ctx, s) }, s.decision === 'cancel' ? 'How to cancel' : 'Plan options'),
      ),
    );
  });
  return h('section', { class: 'plan' },
    h('h2', null, 'Estimated savings: ', h('span', null, `${formatMoney(savings, chosen[0].currency)}/year`)),
    h('p', { class: 'muted' }, 'Check off each change after you make it with the provider.'),
    h('ul', { class: 'charges-list' }, ...rows),
    h('button', { class: 'text-btn', onClick: () => copyText(cancelChecklist({ ...report, subscriptions: chosen, bills: [] }), 'Checklist copied') }, 'Copy checklist'),
  );
}

function reportTools(report: Report, cur: string) {
  const t = report.totals.find((total) => total.currency === cur);
  return h('details', { class: 'more' },
    h('summary', null, 'Report details and exports'),
    h('p', { class: 'muted' }, `${report.transactionCount} transactions${report.period ? ` from ${report.period.from} to ${report.period.to}` : ''}.`),
    t ? h('p', null, `Estimated subscription spending: ${formatMoney(t.yearly, cur)}/year. Flagged subscriptions account for ${formatMoney(t.potentialYearly, cur)}/year.`) : null,
    h('div', { class: 'row wrap' },
      h('button', { class: 'btn btn-small', onClick: () => download('saynomore-report.csv', reportToCsv(report), 'text/csv') }, 'Download CSV'),
      h('button', { class: 'btn btn-small', onClick: () => download('saynomore-report.md', reportToMarkdown(report), 'text/markdown') }, 'Download Markdown'),
      h('button', { class: 'text-btn', onClick: () => modal('Report preview', h('pre', { class: 'pre' }, reportToMarkdown(report)), { wide: true }) }, 'Preview report'),
    ),
  );
}
