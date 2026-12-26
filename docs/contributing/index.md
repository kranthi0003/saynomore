# Contributing

Work in a branch and use generated data. Never commit real statements, API keys, screenshots of customer data or a local SQLite database. Start with the [source setup](../source/) and the repository's [contribution guide](https://github.com/kranthi0003/saynomore/blob/main/CONTRIBUTING.md).

## Develop and test

```sh
npm ci
npm run samples -- /tmp/saynomore-samples
npm run typecheck
npm test
npx playwright install chromium
npm run e2e
```

`npm run dev` starts the API and Vite frontend. Vitest covers the core and server. Playwright builds the static site and checks the browser flows. To test self-hosting, point `APP_URL` at a **fresh disposable** instance; the test creates a password, imports transactions and changes decisions.

## Add a service

In `packages/core/src/data/services.json`, add a unique lowercase ID, name, emoji, category, regions, regex aliases, HTTPS `cancelUrl` and ordered `steps`. Use `darkPatterns` for concrete pitfalls and `refundNote` when appropriate. Test aliases against realistic but fake descriptors. More specific matches belong before generic patterns. Keep existing IDs stable because saved mappings refer to them.

Run `npm test` and check `packages/core/test/services.test.ts`. Confirm the link points to the right billing channel; don't promise that a refund will be granted.

## Add a bank preset

Add an entry to `BANK_PRESETS` in `packages/core/src/ingest/formats/index.ts`. Choose a unique ID and descriptive name. Normalize required headers to lowercase letters and digits in `match`. Map the actual header labels in `columns`. Specify the date order, currency and amount sign if known.

Add an invented fixture in `packages/core/test/fixtures/` and a test in `packages/core/test/csv.test.ts`. Check both a debit and a credit, ambiguous dates and decimal formatting. Keep the generic fallback working.

## Improve the docs

Use `npm run docs:dev` for local preview. Add pages as `docs/<slug>/index.md` and update `docs/.vitepress/config.ts`. Use relative directory links and run `npm run build:pages`. Check both desktop and mobile before submitting.

## Release checklist

Maintainers align the root version, lockfile and Compose image tag, update the [changelog](../changelog/) and verify CI. A `v*` tag triggers [release.yml](https://github.com/kranthi0003/saynomore/blob/main/.github/workflows/release.yml), which checks version consistency, tests the CLI, builds and launches both Mac variants, publishes Linux amd64/arm64 to GHCR and smoke-tests Compose.

The release attaches the DMGs, CLI tarball, installer, Compose YAML and checksums. Check public downloads and the registry image before announcing. The website deploys separately from `main`.
