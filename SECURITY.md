# Security policy

Say No More handles bank statements, so security reports are taken seriously.
The [public site](https://saynomore.app/) and [read-only demo](https://saynomore.app/demo/)
use sample data only. Import real statements only into [your own installation](https://saynomore.app/#install).

## Reporting a vulnerability

Please **do not open a public issue**. Report it privately through
[GitHub private vulnerability reporting](https://github.com/kranthi0003/saynomore/security/advisories/new).
Include steps to reproduce and the version or commit you tested. You should get a response within a week.

## Design notes

- **Self-hosted, single user.** One password (scrypt) protects the instance. Sessions are random tokens stored hashed, in an
  `httpOnly`, `SameSite=Strict` cookie (`Secure` when `COOKIE_SECURE=true`).
- **CSRF:** every state-changing API request must carry the `x-snm-csrf` header, which browsers won't send cross-site
  without a CORS preflight. The server never enables CORS.
- **Brute force:** auth endpoints are rate limited (10 requests per minute per IP). Set `TRUST_PROXY=true` behind a
  reverse proxy so the limit applies to the real client IP.
- **Data at rest:** parsed transactions live in SQLite in the data volume. Uploaded files are processed in memory and
  never written to disk. Encrypt the host disk if that matters to you. The database is not encrypted.
- **Network:** compose binds to `127.0.0.1` by default. Use HTTPS (Tailscale Serve, Caddy, etc.) to reach it from other
  devices.
- **Headers:** strict Content-Security-Policy (no third-party origins), `frame-ancestors 'none'`, no-referrer, HSTS when
  `COOKIE_SECURE=true`.
- **Container:** runs as the unprivileged `node` user, with a read-only root filesystem and `no-new-privileges`.
- **AI:** disabled unless configured. The UI asks before sending a [task-specific prompt](https://saynomore.app/docs/ai/).
  Direct API clients must request a dry run for a preview. Keys are stored server-side and never returned to the browser.

## Supported versions

Only the latest release receives fixes.
