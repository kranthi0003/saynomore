import { defineConfig } from 'vitepress';
import { homepage } from '../../package.json';

const siteBase = (process.env.SITE_BASE || '/').replace(/\/?$/, '/');
const repo = 'https://github.com/kranthi0003/saynomore';

export default defineConfig({
  title: 'Say No More Docs',
  description: 'Install Say No More, understand recurring charges and plan cancellations.',
  base: `${siteBase}docs/`,
  outDir: '../packages/site/dist/docs',
  appearance: 'force-dark',
  head: [['link', { rel: 'icon', href: `${siteBase}favicon.svg` }]],
  transformPageData(pageData) {
    if (pageData.isNotFound) return;
    const path = pageData.relativePath.replace(/index\.md$/, '');
    const url = `${homepage}/docs/${path}`;
    pageData.frontmatter.head = [
      ...(pageData.frontmatter.head ?? []),
      ['link', { rel: 'canonical', href: url }],
      ['meta', { property: 'og:url', content: url }],
      ['meta', { property: 'og:title', content: `${pageData.title} · Say No More Docs` }],
      ['meta', { property: 'og:image', content: `${homepage}/screenshot.png` }],
    ];
  },
  themeConfig: {
    nav: [
      { text: 'Website', link: `${homepage}/` },
      { text: 'Try the demo', link: `${homepage}/demo/` },
      { text: 'Download', link: `${homepage}/#install` },
    ],
    socialLinks: [{ icon: 'github', link: repo }],
    search: { provider: 'local' },
    outline: { level: [2, 3], label: 'On this page' },
    editLink: { pattern: `${repo}/edit/main/docs/:path`, text: 'Edit this page on GitHub' },
    sidebar: [
      { text: 'Start here', items: [
        { text: 'Introduction', link: '/' },
        { text: 'Quick start', link: '/quick-start/' },
        { text: 'Try the demo', link: '/demo/' },
      ] },
      { text: 'Install and manage', items: [
        { text: 'Mac app', link: '/mac/' },
        { text: 'Docker and Compose', link: '/docker/' },
        { text: 'Command line', link: '/install-cli/' },
        { text: 'From source', link: '/source/' },
        { text: 'Upgrades and removal', link: '/upgrading/' },
        { text: 'Backups and recovery', link: '/backups/' },
      ] },
      { text: 'Review subscriptions', items: [
        { text: 'Import CSV and PDF', link: '/import/' },
        { text: 'Detection', link: '/detection/' },
        { text: 'All eight flags', link: '/flags/' },
        { text: 'Money Leak Report', link: '/report/' },
        { text: 'Keep, cancel or downgrade', link: '/decisions/' },
        { text: 'Cancel kit', link: '/cancel-kit/' },
        { text: 'Exports', link: '/exports/' },
        { text: 'Optional AI', link: '/ai/' },
      ] },
      { text: 'Reference', items: [
        { text: 'Configuration', link: '/configuration/' },
        { text: 'CLI reference', link: '/cli/' },
        { text: 'HTTP API', link: '/api/' },
        { text: 'Privacy and security', link: '/security/' },
        { text: 'Troubleshooting', link: '/troubleshooting/' },
      ] },
      { text: 'Project', items: [
        { text: 'Contributing', link: '/contributing/' },
        { text: 'Architecture', link: '/architecture/' },
        { text: 'Changelog', link: '/changelog/' },
      ] },
    ],
  },
});
