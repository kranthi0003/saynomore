import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/dm-sans';
import './style.css';
import type { Report } from '@saynomore/core';
import { AuthError, DemoApi, HttpApi, type Api, type Profile } from './api';
import { h, toast } from './dom';
import { renderAuth } from './views/auth';
import { renderReport } from './views/report';
import { renderImport } from './views/import';
import { renderSettings } from './views/settings';

declare const __DEMO__: boolean;

export interface Ctx {
  api: Api;
  report?: Report;
  profile?: Profile;
  go(hash: string): void;
  refresh(): void;
}

const root = document.getElementById('app')!;
const api: Api = __DEMO__ ? new DemoApi() : new HttpApi();
let main: HTMLElement;

const ctx: Ctx = {
  api,
  go(hash) {
    if (location.hash === hash) route();
    else location.hash = hash;
  },
  refresh() {
    route();
  },
};

const ROUTES: Record<string, { title: string; render: (m: HTMLElement, c: Ctx) => Promise<void> }> = {
  '#/report': { title: 'Leak report', render: renderReport },
  '#/import': { title: 'Import', render: renderImport },
  '#/settings': { title: 'Settings', render: renderSettings },
};

function shell(): void {
  const nav = h(
    'nav',
    { class: 'nav', 'aria-label': 'Main' },
    ...Object.entries(ROUTES).map(([hash, r]) => h('a', { href: hash, class: 'nav-link', 'data-hash': hash }, r.title)),
    api.demo
      ? null
      : h(
          'button',
          {
            class: 'nav-link as-button',
            onClick: async () => {
              await api.logout();
              boot();
            },
          },
          'Sign out',
        ),
  );
  const demoBar = api.demo
    ? h(
        'div',
        { class: 'demo-bar', role: 'note' },
        h('span', null, '🧪 Live demo with ', h('strong', null, 'fake'), ' data. Nothing is uploaded or saved.'),
        h(
          'span',
          { class: 'demo-switch' },
          'Sample: ',
          ...(['IN', 'US'] as const).map((k) =>
            h(
              'button',
              {
                class: 'chip chip-small',
                'aria-pressed': String((api as DemoApi).sample === k),
                onClick: (e: Event) => {
                  (api as DemoApi).load(k);
                  document.querySelectorAll('.demo-switch .chip').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
                  ctx.report = undefined;
                  route();
                },
              },
              k === 'IN' ? '🇮🇳 India (₹)' : '🇺🇸 US ($)',
            ),
          ),
        ),
        h('a', { href: '../#install', class: 'demo-cta' }, 'Self-host it →'),
      )
    : null;
  main = h('main', { id: 'main', tabindex: '-1' });
  root.replaceChildren(
    demoBar ?? '',
    h('header', { class: 'top' }, h('a', { class: 'logo', href: '#/report', 'aria-label': 'Say No More home' }, h('span', { class: 'logo-hand', 'aria-hidden': 'true' }, '✋'), 'say no more.'), nav),
    main,
    h(
      'footer',
      { class: 'foot' },
      h('span', null, '🔒 ', api.demo ? 'Demo runs entirely in your browser with fake data.' : 'Self-hosted. Your statements never leave this server.'),
      h('a', { href: 'https://github.com/kranthi0003/saynomore', target: '_blank', rel: 'noopener noreferrer' }, 'Open source (MIT)'),
    ),
  );
}

async function route(): Promise<void> {
  const hash = ROUTES[location.hash] ? location.hash : '#/report';
  document.querySelectorAll('.nav-link[data-hash]').forEach((a) => a.toggleAttribute('aria-current', a.getAttribute('data-hash') === hash));
  document.title = `${ROUTES[hash].title} · Say No More`;
  try {
    if (!ctx.profile) ctx.profile = (await api.settings()).profile;
    await ROUTES[hash].render(main, ctx);
  } catch (e) {
    if (e instanceof AuthError) return boot();
    main.replaceChildren(h('div', { class: 'card error-card' }, h('h2', null, 'Something went wrong'), h('p', null, (e as Error).message)));
    toast((e as Error).message, 'error');
  }
}

async function boot(): Promise<void> {
  ctx.report = undefined;
  ctx.profile = undefined;
  try {
    const a = await api.auth();
    if (!a.authed) {
      renderAuth(root, api, a.needsSetup, boot);
      return;
    }
  } catch (e) {
    root.replaceChildren(h('main', { class: 'auth' }, h('div', { class: 'card' }, h('h1', null, 'Server unreachable'), h('p', null, (e as Error).message))));
    return;
  }
  shell();
  route();
}

window.addEventListener('hashchange', () => route());
boot();
