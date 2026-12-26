import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/dm-sans';
import './style.css';
import { version } from '../../../package.json';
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
  '#/report': { title: 'Subscriptions', render: renderReport },
  '#/import': { title: 'Import', render: renderImport },
  '#/settings': { title: 'Settings', render: renderSettings },
};

function sampleMenu(demo: DemoApi) {
  const menu = h('select', { class: 'select', 'aria-label': 'Demo sample' },
    h('option', { value: 'IN', selected: demo.sample === 'IN' }, 'Demo: India (₹)'),
    h('option', { value: 'US', selected: demo.sample === 'US' }, 'Demo: US ($)'),
  );
  menu.addEventListener('change', () => {
    demo.load(menu.value === 'US' ? 'US' : 'IN');
    ctx.report = undefined;
    ctx.go('#/report');
  });
  return menu;
}

function shell(): void {
  const nav = h(
    'nav',
    { class: 'nav', 'aria-label': 'Main' },
    api instanceof DemoApi
      ? [
          sampleMenu(api),
          h('a', { href: '../docs/' }, 'Docs'),
          h('a', { class: 'demo-cta', href: '../#install' }, 'Self-host →'),
        ]
      : [
          ...Object.entries(ROUTES).map(([hash, r]) => h('a', { href: hash, class: 'nav-link', 'data-hash': hash }, r.title)),
          h('button', {
            class: 'nav-link',
            onClick: async () => {
              await api.logout();
              boot();
            },
          }, 'Sign out'),
        ],
  );
  main = h('main', { id: 'main', tabindex: '-1' });
  root.replaceChildren(
    h('header', { class: api.demo ? 'top demo' : 'top' },
      h('a', { class: 'logo', href: '#/report', 'aria-label': 'Say No More home' }, h('img', { src: './favicon.svg', alt: '' }), 'Say No More'),
      nav,
    ),
    main,
    h(
      'footer',
      { class: 'foot' },
      h('span', null, api.demo ? 'Sample data only. Changes reset on reload.' : 'Self-hosted. Your statements stay on this server.'),
      api.demo ? h('a', { href: '#/settings' }, 'Demo settings') : null,
      api.demo ? h('a', { class: 'mobile-install', href: '../#install' }, 'Self-host →') : null,
      h('a', { href: 'https://github.com/kranthi0003/saynomore', target: '_blank', rel: 'noopener noreferrer' }, `Say No More v${version} · MIT`),
    ),
  );
}

async function route(): Promise<void> {
  const hash = ROUTES[location.hash] ? location.hash : '#/report';
  document.querySelectorAll('.nav-link[data-hash]').forEach((a) => {
    if (a.getAttribute('data-hash') === hash) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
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
