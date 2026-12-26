# Say No More 🙅

**Find the subscriptions quietly draining your bank account, then cancel them. On your own server.**

Say No More reads your bank and credit card statements, finds every recurring charge, flags the leaks
(price hikes, trials that turned paid, double billing, overlapping services, renewals coming up, forgotten
"quiet drips") and gives you a ready-to-use cancel kit for each one.

It is self-hosted. Your statements never leave the machine you run it on.

**[Try the live demo with fake data →](https://kranthi0003.github.io/saynomore/demo/)** · [Download for Mac](#macos) · [Docker](#docker) · [CLI](#command-line) · [Update an older clone](#updating-an-existing-clone)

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

## Download / Self-host

Choose one install. All three run the same **Your subscriptions** interface as the demo,
but start with an empty, password-protected database. Data is separate per install.
[Latest release](https://github.com/kranthi0003/saynomore/releases/latest) · [SHA256 checksums](https://github.com/kranthi0003/saynomore/releases/latest/download/SHA256SUMS)

### macOS

**[Download for Apple Silicon](https://github.com/kranthi0003/saynomore/releases/latest/download/SayNoMore-arm64.dmg)** · **[Download for Intel](https://github.com/kranthi0003/saynomore/releases/latest/download/SayNoMore-x64.dmg)**

Requires macOS 14 or newer. Check **Apple menu → About This Mac** for your chip.
Open the DMG, drag **Say No More** to Applications and launch it. The app includes Node.js
and runs a local server on an automatically chosen loopback port. No Docker needed.
Quitting the app stops the server. Data stays in `~/Library/Application Support/Say No More/`.

This community build is ad-hoc signed, **not Apple notarized**. Check the downloaded file
with `shasum -a 256 ~/Downloads/SayNoMore-arm64.dmg` (substitute `x64` for Intel) against
the release checksums. If you trust the download and Gatekeeper blocks it, right-click
the app and choose **Open**. On newer macOS versions, after the first launch attempt,
use **System Settings → Privacy & Security → Open Anyway** for Say No More.

### Docker

For a fresh install, run this in an **empty directory** with Docker Compose:

```sh
curl -fsSLO https://github.com/kranthi0003/saynomore/releases/latest/download/docker-compose.yml && docker compose up -d
```

Or clone the repository:

```sh
git clone https://github.com/kranthi0003/saynomore.git
cd saynomore
docker compose up -d
```

For plain Docker without Compose (Linux amd64 or arm64):

```sh
docker run -d --name saynomore-app --restart unless-stopped -p 127.0.0.1:8080:8080 -v saynomore-data:/data ghcr.io/kranthi0003/saynomore:0.2.0
```

Open <http://127.0.0.1:8080>. If the port is busy, use `SAYNOMORE_PORT=8081 docker compose up -d`
or change the **first** port in `docker run`.

### Updating an existing clone

Run these commands **inside your original clone** so Compose keeps using the same project and database:

```sh
git pull --ff-only
docker compose pull saynomore
docker compose up -d --wait
curl -fsS http://127.0.0.1:8080/health
```

Reload the browser. The footer and `/health` should show `0.2.0` for this release.
Old Compose files reused `saynomore:local` even after pulling new source. The new default
uses the published version instead. No need to delete the old image or database.
**Do not run `docker compose down -v` when upgrading**: it removes the data.
For a standalone Compose download, replace the YAML in the same directory instead of using `git pull`.

To build your checked-out source instead of using the published image:

```sh
docker compose -f docker-compose.yml -f compose.build.yml up -d --build
```

### Command line

Requires Node.js 22.13+ and npm (Node 24 LTS recommended). This is a **GitHub Release**
package, not an npm registry listing. Start it directly:

```sh
npx --yes https://github.com/kranthi0003/saynomore/releases/latest/download/saynomore.tgz start --port 8080
```

Or [review the installer](https://github.com/kranthi0003/saynomore/releases/latest/download/install.sh)
and install the `saynomore` command on macOS or Linux:

```sh
curl -fsSL https://github.com/kranthi0003/saynomore/releases/latest/download/install.sh | sh
```

The installer starts the server immediately. Open <http://127.0.0.1:8080>.
Stop with Ctrl+C. Add `~/.local/bin` to `PATH` and use `saynomore start --port 8080` next time.
The CLI only listens on loopback and stores its database in `~/.saynomore` unless `DATA_DIR` is set.

## Review your subscriptions

Set a password and import a few months of statements.

**Your subscriptions** estimates monthly spending from active subscriptions. Select a bar
to see charges found in that month of your statements, including annual payments when they
were billed. The chart shows up to 12 months and excludes other recurring bills.
Select **Start review** to go through flagged charges, or open any row to see its history.
**All** includes subscriptions you've already reviewed, filters and other recurring payments.
**My plan** shows estimated savings, cancellation instructions and a checklist. Nothing is
cancelled automatically. Check off a change only after you make it with the provider.

### Optional local AI

For Docker Compose:

```sh
docker compose --profile ai up -d
docker compose exec ollama ollama pull llama3.1:8b
```

Mac and CLI installs can use Ollama at `http://localhost:11434`. Already running Ollama on the Docker host? Skip the profile and set `OLLAMA_URL=http://host.docker.internal:11434` in `.env`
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

For Compose, data lives in the project's `saynomore-data` volume (`/data/saynomore.db`).
In the original Compose directory, stop the app and copy the entire data folder, including any SQLite sidecar files:

```sh
docker compose stop saynomore
docker compose cp saynomore:/data ./saynomore-backup
docker compose start saynomore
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
npm run pack:cli       # builds dist/saynomore.tgz
# On macOS with Xcode tools and standalone Node from nodejs.org, after npm run build:
bash desktop/build.sh
```

Layout:

```
packages/core     parsing, detection, cancel kit, AI prompts (pure TypeScript, no I/O)
packages/server   Fastify API + SQLite + auth, serves the web UI
packages/web      the app UI (vanilla TS + Vite); also builds the read-only demo
packages/site     the static landing page for Cloudflare Workers and GitHub Pages
desktop           native macOS WebKit wrapper for the same server and web build
```

The public demo is the same web app built with `--mode demo`. It runs the real detection engine in your browser
on generated fake statements and has no server at all.

## Cloudflare Workers (saynomore.app)

The existing `saynomore-site` Worker serves **only** the landing page and fake-data demo
from `packages/site/dist`. [wrangler.jsonc](wrangler.jsonc) declares both existing custom domains.
No DNS or GitHub Pages custom-domain changes are needed.

1. In Cloudflare, open **Workers & Pages → saynomore-site → Settings → Builds**. If
   `kranthi0003/meeteor` is still connected, disconnect it from **this Worker only**.
   Leave the separate `meeteor` Worker alone.
2. Confirm `kranthi0003/saynomore` is connected. If it isn't listed, go to GitHub **Settings → Applications →
   Installed GitHub Apps**, configure the Cloudflare GitHub App to allow access to `saynomore`,
   then refresh the repository picker.
3. Use production branch `main`, root `/`, watch paths `*` and the default dependency installation.
   Leave **Build command** empty and set **Deploy command** to `npx wrangler deploy`.
   Wrangler runs `SITE_BASE=/ npm run build:pages` before uploading assets. Setting the same
   command in the dashboard would build twice.
4. Save and trigger a production build of `main`. Check [the landing page](https://saynomore.app/),
   [demo](https://saynomore.app/demo/) and [downloads](https://saynomore.app/#install).

Both hosts serve the same files by default. Optionally, in the `saynomore.app` zone, create a
[Single Redirect](https://developers.cloudflare.com/rules/url-forwarding/examples/redirect-www-to-root/)
under **Rules → Redirect Rules**: wildcard `https://www.saynomore.app/*` to
`https://saynomore.app/${1}`, status `301`, **Preserve query string** enabled.

To check locally without deploying, run `npm ci && npx wrangler deploy --dry-run`.
Without `SITE_BASE`, `npm run build:pages` uses relative paths
for the existing [GitHub Pages site](https://kranthi0003.github.io/saynomore/).

## Contributing

The easiest and most useful contributions are adding services to the cancel database and adding bank CSV formats.
See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). Not financial advice. Always double-check before you cancel something.
