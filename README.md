# Say No More 🙅

**Find the subscriptions quietly draining your bank account, then cancel them. On your own server.**

Say No More reads your bank and credit card statements, finds every recurring charge, flags the leaks
(price hikes, trials that turned paid, double billing, overlapping services, renewals coming up, forgotten
"quiet drips") and gives you a ready-to-use cancel kit for each one.

It is self-hosted. Your statements never leave the machine you run it on.

**[Try the live demo with fake data →](https://kranthi0003.github.io/saynomore/demo/)** · [Landing page](https://kranthi0003.github.io/saynomore/)

![Say No More leak report](docs/screenshot.png)

## What it does

| | |
|---|---|
| 📥 **Imports statements** | CSV from most banks (auto-detects columns, dates, decimal style, debit/credit sign, currency, preambles). Presets for HDFC, ICICI, SBI, Axis, Kotak, Chase, Amex, Bank of America and Revolut. Text PDFs (beta), including password-protected ones. A column-mapping dialog for anything it can't figure out. |
| 🔎 **Finds recurring charges** | Deterministic detection: groups by merchant, clusters amounts, infers cadence (weekly → yearly), tolerates skipped months and price changes. No AI needed. |
| 🚩 **Flags leaks** | Price went up · Trial turned paid · Billed twice · Overlapping services (e.g. two music apps) · Annual renewal coming · Quiet drip · Unknown merchant · Stopped. |
| ✅ **Builds a plan** | Review one charge at a time. Choose Keep, Plan to cancel or Downgrade and see estimated annual savings. Bills (rent, EMIs, SIPs, utilities) are listed separately. |
| ✉️ **Cancel kit** | Direct cancel link, step-by-step instructions, dark-pattern warnings, cancellation and refund-request emails, and a calendar reminder (.ics) before the next charge. |
| 📤 **Exports** | Open **Report details and exports** for CSV, Markdown and a preview. |
| 🤖 **Optional AI** | Identify cryptic merchants, write tailored emails and suggest cheaper alternatives. Uses local [Ollama](https://ollama.com) by default. You can bring your own OpenAI-compatible or Anthropic key, but you see exactly what is sent and approve it first. Only the details of that one subscription (merchant, amount, recent charge dates) are sent, never your statement. |

## Quick start (Docker)

```sh
git clone https://github.com/kranthi0003/saynomore.git
cd saynomore
docker compose up -d
```

Open <http://localhost:8080>, set a password, and drop in your statements.

**Your subscriptions** estimates monthly spending from active subscriptions. Select a bar
to see charges found in that month of your statements, including annual payments when they
were billed. The chart shows up to 12 months and excludes other recurring bills.
Select **Start review** to go through flagged charges, or open any row to see its history.
**All** includes subscriptions you've already reviewed, filters and other recurring payments.
**My plan** shows estimated savings, cancellation instructions and a checklist. Nothing is
cancelled automatically. Check off a change only after you make it with the provider.

To also run a local AI model:

```sh
docker compose --profile ai up -d
docker exec saynomore-ollama ollama pull llama3.1:8b
```

Already running Ollama on the host? Skip the profile and set `OLLAMA_URL=http://host.docker.internal:11434` in `.env`
(on Linux, also add `extra_hosts: ["host.docker.internal:host-gateway"]` to the service).

### Getting your statements

Download CSV (or Excel saved as CSV) from your bank's net banking: usually *Accounts → Statement → Download → CSV*.
Import 3 to 12 months for the best results: cadence detection needs at least two or three charges per subscription.
Re-importing overlapping statements is safe, since duplicate transactions are skipped.

## Configuration

Copy `.env.example` to `.env`. Everything is optional.

| Variable | Default | What it does |
|---|---|---|
| `SAYNOMORE_PORT` | `8080` | Host port (compose only). |
| `COOKIE_SECURE` | `false` | Set `true` when serving over HTTPS. Marks the session cookie Secure and enables HSTS. |
| `TRUST_PROXY` | `false` | Set `true` behind a reverse proxy so client IPs (used for login rate limiting) are correct. |
| `OLLAMA_URL` | `http://ollama:11434` | Where Ollama lives. |
| `MAX_UPLOAD_MB` | `15` | Max size per uploaded file. |
| `SESSION_DAYS` | `30` | How long a login lasts. |
| `DATA_DIR` | `/data` | Where the SQLite database is stored (inside the container). |

### Exposing it on your network

By default compose binds to `127.0.0.1`, so only the host can reach it. To use it from other devices, put it behind
HTTPS rather than opening the port:

- **Tailscale:** `tailscale serve --bg 8080`, then set `COOKIE_SECURE=true`.
- **Caddy:** `money.example.com { reverse_proxy localhost:8080 }`, then set `COOKIE_SECURE=true` and `TRUST_PROXY=true`.

If you really want plain HTTP on your LAN, change the port to `"8080:8080"` in `docker-compose.yml`.

### Backups

All data lives in the `saynomore-data` volume (`/data/saynomore.db`). Back it up with:

```sh
docker run --rm -v saynomore_saynomore-data:/data -v "$PWD":/backup alpine cp /data/saynomore.db /backup/
```

Or use **Settings → Delete all data** to wipe it.

## Privacy model

- Statements are parsed in memory. Raw files are never written to disk; only the parsed transactions are stored in SQLite on your server.
- No telemetry, analytics, CDNs or third-party requests. The web UI is served by the app with a strict Content-Security-Policy.
- A single password protects the app (scrypt hashed, httpOnly SameSite=strict session cookie, CSRF header check, rate-limited login).
- AI is off unless you configure it. With Ollama nothing leaves your server. With a cloud provider you get a preview of the exact payload (only the subscription in question: merchant, amounts, charge dates) and must approve each request. API keys are stored on your server and never sent back to the browser.

See [SECURITY.md](SECURITY.md) for how to report a vulnerability.

## Development

Requires Node.js 22.13 or later (it uses the built-in `node:sqlite`).

```sh
npm install
npm run dev            # API on :8080, web UI with hot reload on :5173
npm test               # unit and server tests (vitest)
npm run typecheck
npm run e2e            # Playwright: builds the Pages site and tests the demo
APP_URL=http://127.0.0.1:8080 npx playwright test e2e/app.spec.ts   # full self-hosted flow (needs a fresh instance)
npm run samples -- /tmp/samples   # write fake HDFC and Chase statements to try imports
```

Layout:

```
packages/core     parsing, detection, cancel kit, AI prompts (pure TypeScript, no I/O)
packages/server   Fastify API + SQLite + auth, serves the web UI
packages/web      the app UI (vanilla TS + Vite); also builds the read-only demo
packages/site     the landing page published to GitHub Pages
```

The GitHub Pages demo is the same web app built with `--mode demo`. It runs the real detection engine in your browser
on generated fake statements and has no server at all.

## Custom domain (saynomore.app)

The Pages site uses relative paths, so it works unchanged on a custom domain. To point `saynomore.app` at it:

1. Add a file `packages/site/public/CNAME` containing `saynomore.app` and push.
2. At the DNS provider, for the apex domain add:
   - `A` records: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - `AAAA` records: `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153`
   - Optionally `CNAME www → kranthi0003.github.io`
3. In the repo go to **Settings → Pages → Custom domain**, enter `saynomore.app`, wait for the DNS check, then tick **Enforce HTTPS**.

> No DNS changes have been made yet. The domain currently redirects elsewhere.

## Contributing

The easiest and most useful contributions are adding services to the cancel database and adding bank CSV formats.
See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). Not financial advice. Always double-check before you cancel something.
