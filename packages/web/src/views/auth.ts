import { h, toast } from '../dom';
import type { Api } from '../api';

export function renderAuth(root: HTMLElement, api: Api, needsSetup: boolean, done: () => void): void {
  const pw = h('input', { class: 'input', type: 'password', required: true, minlength: needsSetup ? '10' : undefined, autocomplete: needsSetup ? 'new-password' : 'current-password', id: 'password' });
  const pw2 = needsSetup ? h('input', { class: 'input', type: 'password', required: true, autocomplete: 'new-password', id: 'password2' }) : null;
  const btn = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, needsSetup ? 'Create password' : 'Sign in');
  root.replaceChildren(
    h(
      'main',
      { class: 'auth', id: 'main' },
      h(
        'form',
        {
          class: 'card auth-card stack',
          onSubmit: async (e: Event) => {
            e.preventDefault();
            if (pw2 && pw.value !== pw2.value) return toast('The passwords do not match.', 'error');
            btn.disabled = true;
            try {
              if (needsSetup) await api.setup(pw.value);
              else await api.login(pw.value);
              done();
            } catch (err) {
              toast((err as Error).message, 'error');
              btn.disabled = false;
            }
          },
        },
        h('div', { class: 'logo' }, h('img', { src: './favicon.svg', alt: '' }), 'Say No More'),
        h('h1', null, needsSetup ? 'Create a password' : 'Welcome back'),
        h('p', { class: 'muted' }, needsSetup ? 'Use at least 10 characters to protect your statements on this server.' : 'Sign in to review your subscriptions.'),
        h('label', { class: 'field', for: 'password' }, h('span', null, 'Password'), pw),
        pw2 ? h('label', { class: 'field', for: 'password2' }, h('span', null, 'Repeat password'), pw2) : null,
        btn,
      ),
    ),
  );
  pw.focus();
}
