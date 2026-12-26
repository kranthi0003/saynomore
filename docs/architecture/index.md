# Architecture

The same report UI runs against two implementations. The private app uses a local API. The public build uses an in-memory demo with generated data.

```text
Public site                  Your installation
  Landing + docs               Browser or Mac WebKit
  Demo UI ── DemoApi           Web UI ── HttpApi
      │                                     │
      │                               Fastify ── SQLite
      │                                  │  └─ Optional AI
      └───────── Shared core ────────────┘
```

## Packages

| Location | Responsibility |
| --- | --- |
| `packages/core` | Pure TypeScript: CSV and PDF text parsing, merchant matching, recurrence, flags, exports, email templates, calendar events and prompt construction |
| `packages/server` | Fastify, sessions, multipart uploads, PDF text extraction, SQLite, provider calls and serving the built web UI |
| `packages/web` | Vite and TypeScript DOM views, hash navigation and the HTTP/demo API adapters |
| `packages/site` | Landing page, download links and the static output directory |
| `docs` | VitePress Markdown pages, theme, navigation and local search |

## Private builds

`npm run build` compiles the UI and bundles the server. The CLI, Docker image and Swift desktop shell use these outputs. On Mac the launcher starts a bundled Node process, reads its loopback address and opens WebKit. No cloud service is needed to compute a report.

## Public builds

`npm run build:pages` builds the landing page first, then the `demo/` UI and `docs/` site under `packages/site/dist`. VitePress renders HTML at build time and builds an index for browser-side search. No search provider receives your queries.

Cloudflare Workers Builds runs `npx wrangler deploy` on `main`. Wrangler's custom build sets `SITE_BASE=/`. The GitHub Pages workflow uses `/saynomore/`. Neither publishes the private [HTTP API](../api/).
