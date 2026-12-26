# Privacy and security

Say No More is a **single-user** app, not a multi-tenant service. The [public demo](../demo/) only uses generated data. There is no bank connection or background sync.

## Protect your records

Files are read in memory on your server. The database stores filenames, import counts, dates, transaction descriptions, amounts, currencies, decisions and settings. CSV rows waiting for column mapping remain temporarily in server memory. The PDF password is used for parsing, not saved as a setting.

SQLite is **not encrypted** by the app. Protect the host account, disk, [backups](../backups/) and exports. A saved AI key is part of the database. [Optional AI](../ai/) can send selected details to another server after confirmation in the UI. Opening a provider link or importing a reminder into a synced calendar also shares information outside the app.

## Authentication

Complete first-run setup privately before enabling network access. The password must be at least ten characters. The server stores a salted scrypt hash, not a recoverable password. Changing it requires the current password and revokes previous sessions.

Session tokens live in an HTTP-only, SameSite Strict cookie. Only token hashes are stored in SQLite. Setup, login and password change have a ten-request-per-minute rate limit per route and client IP. Writes require a [CSRF header](../api/). The app restricts browser resources to its own origin and does not enable cross-origin API access.

## Use HTTPS on a network

For one computer, keep the default loopback binding. To use a private server from another device:

1. Keep port 8080 reachable only from the trusted proxy. Compose binds it to loopback by default. For a direct server set `HOST=127.0.0.1`.
2. Put an HTTPS reverse proxy on that host. For example, with Caddy and a hostname you control:

   ```text
   money.example.com {
       reverse_proxy 127.0.0.1:8080
   }
   ```

3. Set `COOKIE_SECURE=true` and `TRUST_PROXY=true` behind the proxy. Restart the app and sign in using the HTTPS address. Don't trust forwarded headers from arbitrary clients.
4. Limit access to your own devices, for example with a private network. Match proxy upload limits to your statement sizes.

Prefer private access over an open internet endpoint. Secure cookies won't work as intended over ordinary HTTP. To report a security problem, use [private reporting on GitHub](https://github.com/kranthi0003/saynomore/security/advisories/new). Don't include real financial records.
