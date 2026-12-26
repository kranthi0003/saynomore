import { applyMapping, formatMoney, type ColumnMapping, type DateFormat } from '@saynomore/core';
import { h, modal, toast } from '../dom';
import type { ImportResult } from '../api';
import type { Ctx } from '../main';

export async function renderImport(main: HTMLElement, ctx: Ctx): Promise<void> {
  if (ctx.api.demo) {
    main.replaceChildren(h('section', { class: 'card empty' },
      h('h1', null, 'This public demo is read-only'),
      h('p', null, 'Use sample data here, or install Say No More to import your own statements privately.'),
      h('a', { class: 'btn btn-primary', href: '#/report' }, 'Explore sample data'),
      h('a', { href: '../#install' }, 'Installation guide'),
    ));
    return;
  }
  const results = h('ul', { class: 'results', 'aria-live': 'polite' });
  const list = h('div', { class: 'imports' });
  const history = h('section', { class: 'card' }, h('h2', null, 'Imported files'), list);
  const viewReport = h('button', { class: 'btn btn-primary', onClick: () => ctx.go('#/report') }, 'Review subscriptions →');
  const pdfPassword = h('input', { class: 'input', type: 'password', autocomplete: 'off', placeholder: 'Only for password-protected PDFs', 'aria-label': 'PDF password' });
  const input = h('input', { type: 'file', multiple: true, accept: '.csv,.txt,.tsv,.pdf,text/csv,application/pdf', class: 'sr-only', id: 'file-input' });
  const drop = h(
    'label',
    { class: 'drop', for: 'file-input' },
    input,
    h('strong', null, 'Choose files or drop them here'),
    h('span', { class: 'muted' }, 'CSV or PDF (beta). Duplicate transactions are skipped.'),
  );

  const handle = async (files: File[]) => {
    if (!files.length) return;
    drop.classList.add('busy');
    try {
      const res = await ctx.api.upload(files, pdfPassword.value || undefined);
      for (const r of res.results) {
        results.appendChild(resultItem(r));
        if (r.status === 'needs-mapping') await mapColumns(ctx, r, results);
      }
      await refreshList();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      drop.classList.remove('busy');
      input.value = '';
    }
  };
  input.addEventListener('change', () => handle([...(input.files ?? [])]));
  drop.addEventListener('dragover', (e) => {
    e.preventDefault();
    drop.classList.add('over');
  });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('over');
    handle([...(e.dataTransfer?.files ?? [])]);
  });

  const refreshList = async () => {
    const { imports } = await ctx.api.imports();
    viewReport.hidden = history.hidden = !imports.length;
    list.replaceChildren(
      imports.length
        ? h(
            'table',
            { class: 'table' },
            h('thead', null, h('tr', null, h('th', null, 'File'), h('th', null, 'Format'), h('th', null, 'Period'), h('th', null, 'Rows'), h('th', null, h('span', { class: 'sr-only' }, 'Actions')))),
            h(
              'tbody',
              null,
              ...imports.map((i) =>
                h(
                  'tr',
                  null,
                  h('td', null, i.filename),
                  h('td', null, i.preset ?? i.kind.toUpperCase()),
                  h('td', null, i.periodFrom ? `${i.periodFrom} → ${i.periodTo}` : '—'),
                  h('td', null, `${i.added}${i.duplicates ? ` (+${i.duplicates} dupes skipped)` : ''}`),
                  h(
                    'td',
                    null,
                    h(
                      'button',
                      {
                        class: 'btn btn-small btn-ghost',
                        'aria-label': `Delete ${i.filename}`,
                        onClick: async () => {
                          if (!confirm(`Delete ${i.filename} and its ${i.added} transactions?`)) return;
                          try {
                            await ctx.api.deleteImport(i.id);
                            await refreshList();
                          } catch (e) {
                            toast((e as Error).message, 'error');
                          }
                        },
                      },
                      'Delete',
                    ),
                  ),
                ),
              ),
            ),
          )
        : h('p', { class: 'muted' }, 'Nothing imported yet.'),
    );
  };

  main.replaceChildren(
    h(
      'section',
      { class: 'card import' },
      h('h1', null, 'Import statements'),
      h('p', { class: 'muted' }, 'Start with a few months of bank or credit card statements. CSV works best.'),
      drop,
      h('details', null, h('summary', null, 'Password-protected PDF?'), h('label', { class: 'field narrow' }, 'Enter the password before choosing the file', pdfPassword)),
      results,
      viewReport,
    ),
    history,
    h(
      'details',
      { class: 'more' },
      h('summary', null, 'Supported banks and formats'),
      h('p', null, 'Auto-detected: HDFC, ICICI, SBI, Axis, Kotak, Chase, American Express, Bank of America, Revolut, and most other CSVs with a date, description and amount (or debit/credit) column. Indian (1,23,456.78), US and European (1.234,56) number formats, DD/MM and MM/DD dates, and ₹, $, €, £ are all handled. If a file can\'t be read automatically, you\'ll be asked to pick the columns.'),
    ),
  );
  await refreshList();
}

function resultItem(r: ImportResult): HTMLElement {
  if (r.status === 'imported') {
    return h(
      'li',
      { class: 'result ok' },
      h('strong', null, r.filename),
      ` ${r.added} transactions added${r.duplicates ? `, ${r.duplicates} duplicates skipped` : ''}${r.preset ? ` (${r.preset})` : ''}.`,
      ...(r.warnings ?? []).map((w) => h('div', { class: 'muted small' }, w)),
    );
  }
  if (r.status === 'needs-mapping') return h('li', { class: 'result warn' }, h('strong', null, r.filename), ' needs a quick column check.');
  return h('li', { class: 'result error' }, h('strong', null, r.filename), ` ${r.error ?? 'Could not import.'}`);
}

async function mapColumns(ctx: Ctx, r: ImportResult, results: HTMLElement): Promise<void> {
  const rows = r.rows ?? [];
  const width = Math.max(1, ...rows.map((x) => x.length));
  const m: ColumnMapping = { ...r.mapping! };
  const mode = { value: m.debit !== undefined ? 'split' : 'single' };
  const label = (i: number) => {
    const head = m.headerRow >= 0 ? rows[m.headerRow]?.[i] : '';
    const sample = rows[m.headerRow + 1]?.[i] ?? '';
    return `${i + 1}: ${head || 'Column'}${sample ? ` (e.g. ${sample.slice(0, 24)})` : ''}`;
  };
  const colSelect = (key: 'date' | 'description' | 'amount' | 'debit' | 'credit', title: string, optional = false) => {
    const sel = h(
      'select',
      { class: 'input', onChange: () => { const v = sel.value; m[key] = v === '' ? undefined! : Number(v); update(); } },
      optional ? h('option', { value: '' }, '—') : null,
      ...Array.from({ length: width }, (_, i) => h('option', { value: String(i), selected: m[key] === i }, label(i))),
    );
    return h('label', { class: 'field' }, h('span', null, title), sel);
  };
  const preview = h('div', { class: 'preview' });
  const fields = h('div', { class: 'mapping-grid' });
  const update = () => {
    const amountMode = mode.value;
    const mm: ColumnMapping = { ...m, amount: amountMode === 'single' ? m.amount : undefined, debit: amountMode === 'split' ? m.debit : undefined, credit: amountMode === 'split' ? m.credit : undefined };
    let txns: ReturnType<typeof applyMapping>['transactions'] = [];
    try {
      txns = applyMapping(rows, mm).transactions;
    } catch {
      /* invalid combination while editing */
    }
    preview.replaceChildren(
      h('p', { class: 'muted small' }, `Preview: ${txns.length} of the first ${rows.length} rows read. Money out is shown in red.`),
      h(
        'table',
        { class: 'table' },
        h('tbody', null, ...txns.slice(0, 8).map((t) => h('tr', null, h('td', null, t.date), h('td', { class: 'small' }, t.description), h('td', { class: t.amount > 0 ? 'neg' : 'pos' }, formatMoney(t.amount, t.currency))))),
      ),
    );
  };
  const renderFields = () => {
    fields.replaceChildren(
      h(
        'label',
        { class: 'field' },
        h('span', null, 'Header row'),
        h('select', { class: 'input', onChange: (e: Event) => { m.headerRow = Number((e.target as HTMLSelectElement).value); renderFields(); update(); } },
          h('option', { value: '-1', selected: m.headerRow === -1 }, 'No header row'),
          ...rows.slice(0, 25).map((row, i) => h('option', { value: String(i), selected: m.headerRow === i }, `Row ${i + 1}: ${row.join(' | ').slice(0, 60)}`)),
        ),
      ),
      colSelect('date', 'Date column'),
      colSelect('description', 'Description column'),
      h(
        'label',
        { class: 'field' },
        h('span', null, 'Amounts are in'),
        h('select', { class: 'input', onChange: (e: Event) => { mode.value = (e.target as HTMLSelectElement).value; if (mode.value === 'split') { m.debit ??= 0; m.credit ??= 0; } else m.amount ??= 0; renderFields(); update(); } },
          h('option', { value: 'single', selected: mode.value === 'single' }, 'One amount column'),
          h('option', { value: 'split', selected: mode.value === 'split' }, 'Separate debit and credit columns'),
        ),
      ),
      ...(mode.value === 'single'
        ? [
            colSelect('amount', 'Amount column'),
            h('label', { class: 'field' }, h('span', null, 'Money out is shown as'),
              h('select', { class: 'input', onChange: (e: Event) => { m.sign = (e.target as HTMLSelectElement).value as ColumnMapping['sign']; update(); } },
                h('option', { value: 'negative-is-debit', selected: m.sign === 'negative-is-debit' }, 'Negative numbers (-12.99)'),
                h('option', { value: 'positive-is-debit', selected: m.sign === 'positive-is-debit' }, 'Positive numbers (card statements)'),
              )),
          ]
        : [colSelect('debit', 'Debit / withdrawal column', true), colSelect('credit', 'Credit / deposit column', true)]),
      h('label', { class: 'field' }, h('span', null, 'Date format'),
        h('select', { class: 'input', onChange: (e: Event) => { m.dateFormat = (e.target as HTMLSelectElement).value as DateFormat; update(); } },
          ...(['DMY', 'MDY', 'YMD'] as DateFormat[]).map((f) => h('option', { value: f, selected: m.dateFormat === f }, { DMY: 'Day/Month/Year (31/01/2025)', MDY: 'Month/Day/Year (01/31/2025)', YMD: 'Year-Month-Day (2025-01-31)' }[f])),
        )),
      h('label', { class: 'field' }, h('span', null, 'Number format'),
        h('select', { class: 'input', onChange: (e: Event) => { m.decimal = (e.target as HTMLSelectElement).value as ColumnMapping['decimal']; update(); } },
          h('option', { value: 'dot', selected: m.decimal === 'dot' }, '1,234.56'),
          h('option', { value: 'comma', selected: m.decimal === 'comma' }, '1.234,56'),
        )),
      h('label', { class: 'field' }, h('span', null, 'Currency'),
        h('select', { class: 'input', onChange: (e: Event) => { m.defaultCurrency = (e.target as HTMLSelectElement).value; update(); } },
          ...['INR', 'USD', 'EUR', 'GBP', 'AUD', 'CAD', 'SGD', 'AED'].map((c) => h('option', { value: c, selected: m.defaultCurrency === c }, c)),
        )),
    );
  };
  renderFields();
  update();
  await new Promise<void>((resolve) => {
    const dlg = modal(
      `Match columns in ${r.filename}`,
      h(
        'form',
        {
          class: 'stack',
          onSubmit: async (e: Event) => {
            e.preventDefault();
            const final: ColumnMapping = { ...m, amount: mode.value === 'single' ? m.amount : undefined, debit: mode.value === 'split' ? m.debit : undefined, credit: mode.value === 'split' ? m.credit : undefined };
            try {
              const res = await ctx.api.applyPending(r.token!, final);
              results.appendChild(resultItem({ ...res, filename: r.filename, status: 'imported' }));
              dlg.close();
            } catch (err) {
              toast((err as Error).message, 'error');
            }
          },
        },
        (r.warnings ?? []).length ? h('p', { class: 'callout' }, ...(r.warnings ?? []).map((w) => h('div', null, w))) : null,
        fields,
        preview,
        h('div', { class: 'row end' }, h('button', { type: 'button', class: 'btn btn-ghost', onClick: () => dlg.close() }, 'Skip this file'), h('button', { class: 'btn btn-primary', type: 'submit' }, 'Import')),
      ),
      { wide: true, onClose: resolve },
    );
  });
}
