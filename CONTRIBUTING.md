# Contributing to Say No More

Try the [sample report](https://saynomore.app/demo/) or [run Say No More locally](https://saynomore.app/#install).
The two most valuable contributions don't need
any deep knowledge of the codebase:

1. **Adding a service to the cancel database** (`packages/core/src/data/services.json`)
2. **Adding a bank CSV format** (`packages/core/src/ingest/formats/index.ts`)

Bug reports with an *anonymized* sample of the statement lines that went wrong are also very welcome.
**Never paste real account numbers, names or full statements into an issue.**

## Setup

```sh
npm install
npm test           # vitest: core + server
npm run typecheck
npm run e2e        # optional: Playwright tests against a local build of the public demo
npm run dev        # API on :8080 + UI on :5173
```

Node.js 22.13 or later is required.

## Editing the documentation

The [docs](https://saynomore.app/docs/) are Markdown in `docs/`. Use `npm run docs:dev` to preview
changes and `npm run build:docs` to check links and generate the static search index. For a new
page, add `docs/<slug>/index.md` and an entry in `docs/.vitepress/config.ts`. Use directory links
like `../report/` so the same content works on the main site and the GitHub Pages fallback.

## Adding a service to the cancel database

Each entry in `services.json` looks like this:

```json
{
  "id": "netflix",
  "name": "Netflix",
  "emoji": "🎬",
  "category": "video",
  "region": ["global"],
  "aliases": ["NETFLIX"],
  "cancelUrl": "https://www.netflix.com/cancelplan",
  "steps": [
    "Sign in on the web and open Account.",
    "Choose Cancel Membership and confirm with Finish Cancellation.",
    "You keep access until the end of the current billing period."
  ],
  "darkPatterns": ["Optional: retention traps to warn people about."],
  "refundNote": "Optional: what to expect about refunds."
}
```

| Field | Notes |
|---|---|
| `id` | Lowercase kebab-case, unique. Used to store user overrides, so don't rename existing ids. |
| `category` | One of `ai`, `apps`, `audiobooks`, `cloud-storage`, `creators`, `dating`, `delivery`, `education`, `fitness`, `gaming`, `music`, `news`, `productivity`, `shopping`, `software`, `video`, `vpn`, `wellness`. The category drives the "overlapping services" flag. |
| `region` | Country codes such as `IN`, `US`, or `global`. |
| `aliases` | Case-insensitive regular expressions matched against the cleaned statement descriptor (bank prefixes like `POS`, `NACH`, `PAYPAL *` are stripped first). Use what actually shows up on statements, e.g. `"SPOTIFY"`, `"APPLE\\.COM/BILL"`. |
| `cancelUrl` | The page closest to the cancel button. It must be `https://`. Account pages behind a login are fine. |
| `steps` | Short, current instructions. Mention where people usually get stuck (app store billing, retention offers). |

**Order matters:** the first service whose alias matches wins. Put specific services before generic ones (for example
`youtube` and `google-one` come before `google-play`).

`packages/core/test/services.test.ts` checks every entry for required fields, valid regexes, and that plain aliases
identify their own service. Run `npm test` before opening a PR.

## Adding a bank CSV format

Most CSVs work without a preset: the parser scores header rows, matches column names in several languages, and works
out date format, decimal style, debit/credit sign and currency from the data. A preset is useful when a bank's export is
ambiguous or uses unusual column names.

1. Add an entry to `BANK_PRESETS` in `packages/core/src/ingest/formats/index.ts`:

   ```ts
   {
     id: 'mybank-savings',
     name: 'My Bank (savings)',
     country: 'IN',
     // Header names normalized to lowercase letters and digits. ALL must be present.
     match: ['valuedate', 'particulars', 'withdrawals', 'deposits'],
     columns: { date: 'Value Date', description: 'Particulars', debit: 'Withdrawals', credit: 'Deposits' },
     dateFormat: 'DMY',
     currency: 'INR',
   },
   ```

   Use `amount` plus `sign` (`'negative-is-debit'` or `'positive-is-debit'`) for single-amount exports, or `debit` and
   `credit` for split columns, or `drcr` for a separate Dr/Cr column.

2. Add an **anonymized** fixture to `packages/core/test/fixtures/` that keeps the bank's exact header row and preamble
   but uses made-up transactions.
3. Add a test in `packages/core/test/csv.test.ts` that parses the fixture and checks the preset, dates, amounts and
   signs.

## Improving detection

Detection lives in `packages/core/src/detect.ts` and is fully deterministic. If you change thresholds, add a test in
`packages/core/test/detect.test.ts` that reproduces the case, and make sure the demo data
(`packages/core/src/demo.ts`) still produces every planted leak.

## Pull requests

- Keep PRs focused, with tests for behavior changes.
- No new runtime network calls, analytics or third-party assets. Privacy is the product.
- By contributing you agree your work is released under the [MIT license](LICENSE).
