import {
  SERVICES,
  UPI_MANDATE_TIP,
  buildIcs,
  cadenceUnit,
  draftEmails,
  formatMoney,
  getService,
  type Alternative,
  type EmailKind,
  type IdentifyResult,
  type Subscription,
} from '@saynomore/core';
import { h, modal, toast, copyText, download, svg } from '../dom';
import type { AiRequest, AiResponse } from '../api';
import type { Ctx } from '../main';

/**
 * Shows exactly what would be sent to the AI provider and where, and only sends after the
 * person clicks Send. Returns null if they cancel.
 */
export async function aiWithConsent(ctx: Ctx, task: 'identify' | 'email' | 'alternatives', body: AiRequest): Promise<AiResponse | null> {
  let preview: AiResponse;
  try {
    preview = await ctx.api.ai(task, { ...body, dryRun: true });
  } catch (e) {
    toast((e as Error).message, 'error');
    return null;
  }
  const { info, prompt } = preview;
  if (info.provider === 'none') {
    toast('AI is off. Turn it on in Settings (local Ollama recommended).', 'error');
    return null;
  }
  return new Promise((resolve) => {
    let settled = false;
    const send = h('button', { class: 'btn btn-primary' }, 'Send');
    const where = ctx.api.demo
      ? h('p', { class: 'callout' }, 'Preview only. The demo never sends requests to AI providers.')
      : h('p', { class: info.leavesServer ? 'callout callout-warn' : 'callout' },
          `Destination: ${info.endpoint} (${info.provider}, model ${info.model}).${info.leavesServer ? ' This leaves your server.' : ''}`);
    const m = modal(
      ctx.api.demo ? 'AI request preview' : 'Send to AI?',
      h(
        'div',
        { class: 'stack' },
        where,
        h('p', { class: 'muted small' }, 'Subscription details for this request:'),
        h('pre', { class: 'pre pre-small' }, prompt!.user),
        ctx.api.demo ? null : h('div', { class: 'row end' }, h('button', { class: 'btn btn-ghost', onClick: () => m.close() }, 'Cancel'), send),
      ),
      { wide: true, onClose: () => !settled && resolve(null) },
    );
    send.addEventListener('click', async () => {
      send.disabled = true;
      send.textContent = 'Thinking…';
      try {
        const res = await ctx.api.ai(task, body);
        settled = true;
        m.close();
        resolve(res);
      } catch (e) {
        toast((e as Error).message, 'error');
        send.disabled = false;
        send.textContent = 'Send';
      }
    });
  });
}

export function chargeHistory(s: Subscription) {
  const recent = s.charges.slice(-14);
  const amounts = recent.map((c) => c.amount);
  const min = Math.min(...amounts);
  const range = Math.max(...amounts) - min;
  const points = amounts.map((a, i) => `${4 + 112 * i / Math.max(1, amounts.length - 1)},${range ? 26 - 20 * (a - min) / range : 16}`);
  return h('details', { class: 'charges' },
    h('summary', null, `Charge history (${s.charges.length})`),
    h('div', { class: 'row wrap muted small' },
      `First charged ${s.firstSeen}`,
      recent.length > 1 ? svg('svg', { viewBox: '0 0 120 32', width: 120, height: 32, class: 'spark', 'aria-hidden': 'true' },
        svg('polyline', { points: points.join(' '), fill: 'none', stroke: 'currentColor', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }),
      ) : null,
    ),
    h('table', { class: 'table' },
      h('thead', null, h('tr', null, h('th', null, 'Date'), h('th', null, 'Amount'), h('th', null, 'Statement text'))),
      h('tbody', null, ...[...s.charges].reverse().map((c) => h('tr', null, h('td', null, c.date), h('td', null, formatMoney(c.amount, s.currency)), h('td', { class: 'small' }, c.description)))),
    ),
  );
}

export function openKit(ctx: Ctx, s: Subscription): void {
  const service = getService(s.serviceId);
  const drafts = draftEmails(s, { yourName: ctx.profile?.name, accountEmail: ctx.profile?.email });
  let active: EmailKind = s.active ? 'cancel' : 'refund';
  const subject = h('input', { class: 'input', 'aria-label': 'Email subject' });
  const body = h('textarea', { class: 'input email-body', rows: 14, 'aria-label': 'Email body' });
  const tabs = h('div', { class: 'tabs', role: 'tablist' });
  const show = () => {
    const d = drafts.find((x) => x.kind === active)!;
    subject.value = d.subject;
    body.value = d.body;
    tabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.k === active)));
  };
  for (const d of drafts) {
    tabs.appendChild(h('button', { role: 'tab', class: 'tab', 'data-k': d.kind, onClick: () => { active = d.kind; show(); } }, d.title));
  }
  const lead = ctx.profile?.reminderLeadDays ?? 3;
  const alternatives = h('div', { class: 'alts' });

  modal(
    s.name,
    h(
      'div',
      { class: 'kit' },
      h(
        'p',
        { class: 'kit-summary' },
        `${formatMoney(s.amount, s.currency)} per ${cadenceUnit(s.cadence)}, about ${formatMoney(s.yearly, s.currency, { compact: true })} a year. `,
        s.active && s.nextCharge ? `Next charge expected around ${s.nextCharge}.` : `Last charge on ${s.lastSeen}.`,
      ),
      service
        ? h(
            'section',
            null,
            h('h3', null, 'How to cancel'),
            h('ol', { class: 'steps' }, ...service.steps.map((st) => h('li', null, st))),
            h('a', { class: 'btn btn-primary', href: service.cancelUrl, target: '_blank', rel: 'noopener noreferrer' }, 'Open the cancel page ↗'),
            service.darkPatterns?.length
              ? h('div', { class: 'callout callout-warn' }, h('strong', null, 'Watch out for'), h('ul', null, ...service.darkPatterns.map((d) => h('li', null, d))))
              : null,
            service.refundNote ? h('p', { class: 'muted small' }, service.refundNote) : null,
          )
        : h(
            'section',
            null,
            h('h3', null, 'How to cancel'),
            h('p', null, `This merchant isn't in the cancel database yet. Look up "${s.sampleDescriptor}" in your email for the original sign-up receipt, then cancel from the account page. Use the email below if there's no self-serve option.`),
          ),
      s.currency === 'INR' ? h('details', { class: 'callout' },
        h('summary', null, 'Check UPI AutoPay or card mandates separately'), h('p', null, UPI_MANDATE_TIP)) : null,
      h(
        'details',
        { class: 'kit-emails', open: !s.active },
        h('summary', null, 'Cancellation and refund emails'),
        tabs,
        h('label', { class: 'field' }, h('span', null, 'Subject'), subject),
        body,
        h(
          'div',
          { class: 'row wrap' },
          h('button', { class: 'btn', onClick: () => copyText(`Subject: ${subject.value}\n\n${body.value}`, 'Email copied') }, 'Copy email'),
          h(
            'button',
            {
              class: 'btn btn-ghost',
              onClick: async () => {
                const res = await aiWithConsent(ctx, 'email', { id: s.id, kind: active });
                if (!res?.text) return;
                const m = res.text.match(/^Subject:\s*(.+)\n+/i);
                if (m) {
                  subject.value = m[1].trim();
                  body.value = res.text.slice(m[0].length).trim();
                } else body.value = res.text;
                toast('Email tailored by AI. Please read it before sending.');
              },
            },
            ctx.api.demo ? 'Preview AI request' : 'Tailor with AI',
          ),
        ),
      ),
      h(
        'section',
        null,
        h('h3', null, 'Reminders and ideas'),
        h(
          'div',
          { class: 'row wrap' },
          s.nextCharge
            ? h(
                'button',
                {
                  class: 'btn',
                  onClick: () =>
                    download(
                      `remind-${s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`,
                      buildIcs({
                        uid: `${s.id}-${s.nextCharge}`,
                        date: s.nextCharge!,
                        leadDays: lead,
                        title: `Decide on ${s.name} before it charges ${formatMoney(s.amount, s.currency)}`,
                        description: `${s.name} is expected to charge ${formatMoney(s.amount, s.currency)} on ${s.nextCharge}.${service ? ` Cancel: ${service.cancelUrl}` : ''}`,
                        url: service?.cancelUrl,
                      }),
                      'text/calendar',
                    ),
                },
                `Remind me ${lead} days before ${s.nextCharge}`,
              )
            : null,
          h(
            'button',
            {
              class: 'btn btn-ghost',
              onClick: async () => {
                const res = await aiWithConsent(ctx, 'alternatives', { id: s.id });
                const list = (res?.results ?? []) as Alternative[];
                alternatives.replaceChildren(
                  list.length
                    ? h('ul', { class: 'alt-list' }, ...list.map((a) => h('li', null, h('strong', null, `${a.name} · ${a.approxPrice}`), h('span', null, a.why), a.caveat ? h('em', { class: 'muted small' }, a.caveat) : null)))
                    : res ? h('p', { class: 'muted' }, 'No suggestions came back.') : '',
                  list.length ? h('p', { class: 'muted small' }, 'AI suggestions. Prices change often, so please verify before switching.') : '',
                );
              },
            },
            ctx.api.demo ? 'Preview AI alternatives request' : 'Cheaper alternatives (AI)',
          ),
        ),
        alternatives,
      ),
      chargeHistory(s),
    ),
    { wide: true },
  );
  show();
}

export function openRename(ctx: Ctx, s: Subscription): void {
  const name = h('input', { class: 'input', value: s.name, 'aria-label': 'Merchant name' });
  const select = h(
    'select',
    { class: 'input', 'aria-label': 'Known service' },
    h('option', { value: '' }, 'Not in the list'),
    ...SERVICES.map((svc) => h('option', { value: svc.id, selected: svc.id === s.serviceId }, `${svc.emoji} ${svc.name}`)),
  );
  const m = modal(
    'Identify this merchant',
    h(
      'form',
      {
        class: 'stack',
        onSubmit: async (e: Event) => {
          e.preventDefault();
          await ctx.api.renameMerchant(s.merchantKey, name.value.trim() || undefined, select.value || null);
          m.close();
          toast('Saved. All charges from this merchant use the new name.');
          ctx.refresh();
        },
      },
      h('p', null, 'Statement text: ', h('code', null, s.sampleDescriptor)),
      h('label', { class: 'field' }, h('span', null, 'Name'), name),
      h('label', { class: 'field' }, h('span', null, 'Match to a known service (unlocks its cancel steps)'), select),
      h(
        'div',
        { class: 'row end' },
        h(
          'button',
          {
            type: 'button',
            class: 'btn btn-ghost',
            onClick: async () => {
              m.close();
              await identifyWithAi(ctx, [s]);
            },
          },
          ctx.api.demo ? 'Preview AI request' : 'Ask AI',
        ),
        h('button', { class: 'btn btn-primary', type: 'submit' }, 'Save'),
      ),
    ),
  );
}

export async function identifyWithAi(ctx: Ctx, items: Subscription[]): Promise<void> {
  const res = await aiWithConsent(ctx, 'identify', { ids: items.map((s) => s.id) });
  if (!res) return;
  const results = (res.results ?? []) as IdentifyResult[];
  if (!results.length) {
    toast('The model did not return anything usable. Try a bigger model.', 'error');
    return;
  }
  const rows = items.map((s) => {
    const r = results.find((x) => x.descriptor === s.sampleDescriptor) ?? results[items.indexOf(s)];
    const check = h('input', { type: 'checkbox', checked: !!r && r.confidence !== 'low' });
    return { s, r, check };
  });
  const m = modal(
    'Suggested merchants',
    h(
      'div',
      { class: 'stack' },
      h('table', { class: 'table' },
        h('thead', null, h('tr', null, h('th', null, 'Apply'), h('th', null, 'Statement text'), h('th', null, 'Merchant'), h('th', null, 'Confidence'))),
        h('tbody', null, ...rows.map(({ s, r, check }) =>
          h('tr', null, h('td', null, r ? check : ''), h('td', { class: 'small' }, s.sampleDescriptor), h('td', null, r ? `${r.merchant}${r.reason ? ` (${r.reason})` : ''}` : '?'), h('td', null, r?.confidence ?? '')),
        )),
      ),
      h('p', { class: 'muted small' }, 'AI can be wrong. Only tick the ones that look right.'),
      h(
        'div',
        { class: 'row end' },
        h(
          'button',
          {
            class: 'btn btn-primary',
            onClick: async () => {
              for (const { s, r, check } of rows) {
                if (!r || !check.checked) continue;
                const svc = r.serviceId && getService(r.serviceId) ? r.serviceId : null;
                await ctx.api.renameMerchant(s.merchantKey, r.merchant, svc);
              }
              m.close();
              ctx.refresh();
            },
          },
          'Apply selected',
        ),
      ),
    ),
    { wide: true },
  );
}
