import { h, toast, append } from '../dom';
import type { Ctx } from '../main';

export async function renderSettings(main: HTMLElement, ctx: Ctx): Promise<void> {
  const s = await ctx.api.settings();
  const report = ctx.report ?? (await ctx.api.report());
  ctx.profile = s.profile;
  const demo = ctx.api.demo;

  const name = h('input', { class: 'input', value: s.profile.name ?? '', autocomplete: 'name' });
  const email = h('input', { class: 'input', type: 'email', value: s.profile.email ?? '', autocomplete: 'email' });
  const region = h('input', { class: 'input', value: s.profile.region ?? '', placeholder: 'India, United States, Germany…' });
  const lead = h('input', { class: 'input', type: 'number', min: '0', max: '30', value: String(s.profile.reminderLeadDays ?? 3) });

  const provider = h(
    'select',
    { class: 'input' },
    ...[
      ['none', 'Off (detection works without AI)'],
      ['ollama', 'Ollama on my server (recommended, private)'],
      ['openai', 'OpenAI-compatible API (OpenAI, OpenRouter, Groq, LM Studio…)'],
      ['anthropic', 'Anthropic API'],
    ].map(([v, l]) => h('option', { value: v, selected: s.ai.provider === v }, l)),
  );
  const baseUrl = h('input', { class: 'input', value: s.ai.baseUrl, placeholder: s.defaultOllamaUrl });
  const model = h('input', { class: 'input', value: s.ai.model, placeholder: 'llama3.1:8b' });
  const key = h('input', { class: 'input', type: 'password', autocomplete: 'off', placeholder: s.ai.hasKey ? '•••••••• saved (leave empty to keep)' : 'Paste API key' });
  const keyField = h('label', { class: 'field' }, h('span', null, 'API key (stored on your server only, never sent to the browser)'), key);
  const hint = h('p', { class: 'muted small' });
  const syncProvider = () => {
    const p = provider.value;
    keyField.hidden = p === 'none' || p === 'ollama';
    baseUrl.placeholder = p === 'ollama' ? s.defaultOllamaUrl : p === 'openai' ? 'https://api.openai.com/v1' : p === 'anthropic' ? 'https://api.anthropic.com' : '';
    model.placeholder = { none: '', ollama: 'llama3.1:8b', openai: 'gpt-4o-mini', anthropic: 'claude-3-5-haiku-latest' }[p] ?? '';
    hint.textContent =
      p === 'ollama'
        ? 'Use an Ollama server on your own network. Start the bundled one with: docker compose --profile ai up -d'
        : p === 'none'
          ? 'Say No More finds and flags subscriptions without any AI. AI only helps name cryptic merchants and polish emails.'
          : 'Cloud AI sends subscription details to your selected provider. Review each request before sending it.';
  };
  provider.addEventListener('change', syncProvider);
  syncProvider();

  const save = (fn: () => Promise<void>, msg: string) => async (e: Event) => {
    e.preventDefault();
    try {
      await fn();
      toast(msg);
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };

  const cur = h('input', { class: 'input', type: 'password', autocomplete: 'current-password' });
  const next = h('input', { class: 'input', type: 'password', autocomplete: 'new-password', minlength: '10' });

  main.replaceChildren();
  append(main, [
    h('h1', null, 'Settings'),
    demo ? h('p', { class: 'callout' }, 'Sample data only. Settings are not saved and AI is disabled. ', h('a', { href: '#/report' }, 'Back to subscriptions')) : null,
    h(
      'form',
      {
        class: 'card stack',
        onSubmit: save(async () => {
          const profile = { name: name.value, email: email.value, region: region.value, reminderLeadDays: Number(lead.value) };
          await ctx.api.saveSettings({ profile });
          ctx.profile = profile;
        }, 'Profile saved'),
      },
      h('h2', null, 'Your details'),
      h('p', { class: 'muted small' }, 'Used to fill in cancellation and refund emails. Stored on your server.'),
      h('div', { class: 'mapping-grid' },
        h('label', { class: 'field' }, h('span', null, 'Your name'), name),
        h('label', { class: 'field' }, h('span', null, 'Email on your accounts'), email),
        h('label', { class: 'field' }, h('span', null, 'Region (for cheaper alternatives)'), region),
        h('label', { class: 'field' }, h('span', null, 'Remind me this many days before a charge'), lead),
      ),
      h('div', { class: 'row end' }, h('button', { class: 'btn btn-primary', type: 'submit', disabled: demo }, 'Save')),
    ),
    h(
      'form',
      {
        class: 'card stack',
        onSubmit: save(async () => {
          await ctx.api.saveSettings({ ai: { provider: provider.value, baseUrl: baseUrl.value.trim(), model: model.value.trim(), ...(key.value ? { apiKey: key.value } : {}) } });
          key.value = '';
        }, 'AI settings saved'),
      },
      h('h2', null, 'Optional AI'),
      h('label', { class: 'field' }, h('span', null, 'Provider'), provider),
      hint,
      h('div', { class: 'mapping-grid' },
        h('label', { class: 'field' }, h('span', null, 'Base URL (optional)'), baseUrl),
        h('label', { class: 'field' }, h('span', null, 'Model'), model),
      ),
      keyField,
      h('div', { class: 'row end' },
        s.ai.hasKey ? h('button', { type: 'button', class: 'btn btn-ghost', onClick: save(async () => { await ctx.api.saveSettings({ ai: { clearKey: true } }); }, 'API key removed') }, 'Remove saved key') : null,
        h('button', { class: 'btn btn-primary', type: 'submit', disabled: demo }, 'Save'),
      ),
    ),
    report.hidden.length
      ? h(
          'section',
          { class: 'card stack' },
          h('h2', null, 'Hidden items'),
          h('ul', { class: 'plain' }, ...report.hidden.map((x) =>
            h('li', { class: 'row' }, h('span', null, x.name), h('button', { class: 'btn btn-small btn-ghost', onClick: async () => { await ctx.api.updateSub(x.id, { dismissed: false }); toast(`${x.name} is back`); ctx.report = undefined; renderSettings(main, ctx); } }, 'Restore')),
          )),
        )
      : null,
    demo
      ? null
      : h(
          'form',
          {
            class: 'card stack',
            onSubmit: save(async () => {
              await ctx.api.changePassword(cur.value, next.value);
              cur.value = next.value = '';
            }, 'Password changed. Other sessions were signed out.'),
          },
          h('h2', null, 'Password'),
          h('div', { class: 'mapping-grid' },
            h('label', { class: 'field' }, h('span', null, 'Current password'), cur),
            h('label', { class: 'field' }, h('span', null, 'New password (10+ characters)'), next),
          ),
          h('div', { class: 'row end' }, h('button', { class: 'btn', type: 'submit' }, 'Change password')),
        ),
    h(
      'section',
      { class: 'card stack danger' },
      h('h2', null, 'Delete all data'),
      h('p', null, 'Removes every imported statement, transaction and decision from this server. Your login and settings stay.'),
      h('div', { class: 'row end' },
        h('button', {
          class: 'btn btn-danger',
          disabled: demo,
          onClick: async () => {
            if (!confirm('Delete all imported data from this server? This cannot be undone.')) return;
            await ctx.api.wipe();
            ctx.report = undefined;
            toast('All financial data deleted.');
            ctx.go('#/import');
          },
        }, 'Delete everything'),
      ),
    ),
  ]);
}
