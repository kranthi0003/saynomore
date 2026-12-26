import { homepage } from '../package.json';

export function publicMetadata(page: 'home' | 'demo') {
  const demo = page === 'demo';
  const url = new URL(demo ? '/demo/' : '/', homepage).href;
  const og = (property: string, content: string) => ({
    tag: 'meta', attrs: { property: `og:${property}`, content },
  });
  return {
    name: 'public-metadata',
    transformIndexHtml() {
      return [
        { tag: 'link', attrs: { rel: 'canonical', href: url } },
        og('url', url),
        og('type', 'website'),
        og('title', demo ? 'Say No More · Interactive demo' : 'Say No More · A private subscription tracker'),
        og('description', demo
          ? 'Review sample charges and build a cancellation plan without uploading a statement.'
          : 'See what you still pay for. Review subscriptions on your own server.'),
        og('image', new URL('/screenshot.png', homepage).href),
      ];
    },
  };
}
