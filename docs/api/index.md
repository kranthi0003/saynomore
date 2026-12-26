# HTTP API

The API runs on **your instance**, not on `saynomore.app` or the public demo. This reference covers the 18 explicit [Fastify routes](https://github.com/kranthi0003/saynomore/blob/main/packages/server/src/app.ts). The same server serves the web app.

## Make a request

Use the same base URL as the browser. Start with a public health check:

```sh
curl -fsS http://127.0.0.1:8080/health
```

```json
{"ok":true,"version":"0.2.0"}
```

**Session** means send the `snm_session` cookie issued by setup or login. There are no personal access tokens. The cookie is HTTP-only, SameSite Strict and expires after 30 days by default. Use HTTPS when connecting over a network.

**Every POST, PUT and DELETE** under `/api/` requires `X-SNM-CSRF: 1`, even setup and login. Send JSON with `Content-Type: application/json` unless uploading files. All successful examples return `200`. GET and DELETE requests have no body. Replace example IDs and tokens with values from your instance.

### Example session

For an **existing** installation, put `{"password":"your actual password"}` in a private `login.json` outside your checkout. In a private working directory:

```sh
umask 077
base=http://127.0.0.1:8080
curl -fsS -c cookies.txt -H 'X-SNM-CSRF: 1' \
  -H 'Content-Type: application/json' --data-binary @login.json "$base/api/auth/login"
curl -fsS -b cookies.txt "$base/api/report"
```

Treat both files as secrets. Delete `login.json` after login and sign out when finished. Avoid printing real reports in shared logs.

### Common errors

| Code | Check |
| --- | --- |
| `400` | Invalid request or missing fields. Check the endpoint below. |
| `401` | Missing/expired session, or a wrong password. Sign in again. |
| `403` | Missing or incorrect CSRF header. Checked before authentication. |
| `404` | Unknown API path, expired upload, missing item or unknown task. |
| `409` | First-run setup already completed. |
| `413` | Request or multipart limits exceeded. JSON bodies are limited to 1 MiB. |
| `429` | Too many auth attempts. Wait before retrying. |
| `502` | AI call failed. Check endpoint, model and key. |

Application errors look like `{"error":"Please sign in."}`. Fastify and plugin errors may include `statusCode`, `code` and `message`. File-level errors can appear inside a successful multipart response.

## Health and authentication

### GET /health

**Public.** No body. `GET /health` returns `{"ok":true,"version":"0.2.0"}`. Use this for a container or local process check.

### GET /api/health

**Public.** No body. `GET /api/health` returns the same `{"ok":true,"version":"0.2.0"}` under the API prefix. Responses under `/api/` use `Cache-Control: no-store`.

### GET /api/auth

**Public; optional cookie.** `GET /api/auth` on an empty installation returns `{"needsSetup":true,"authed":false}`. After setup with a valid session the response is `{"needsSetup":false,"authed":true}`.

### POST /api/auth/setup

**Public, first run only.** Set a unique password on a private connection. Replace the illustrative string before use.

```json
{"password":"replace-this-first"}
```

Returns `{"ok":true}` and sets the session cookie. `400` for fewer than ten characters, `409` if initialized. Setup, login and password change each allow ten requests per minute per IP (`429`).

### POST /api/auth/login

**Public.** Send `{"password":"your-current-password"}`. Returns `{"ok":true}` and a new cookie. `401` for invalid credentials or no configured password. See [example session](#example-session).

### POST /api/auth/password

**Session.** Send both fields:

```json
{"current":"your-current-password","next":"your-new-unique-password"}
```

Returns `{"ok":true}`, revokes all existing sessions and sets a fresh cookie. `401` for an invalid session or current password, `400` for a short replacement.

### POST /api/auth/logout

**Optional cookie.** Send `{}`. Returns `{"ok":true}` and clears the browser cookie. A supplied session is revoked. Without one, the operation still succeeds.

```sh
curl -fsS -b cookies.txt -c cookies.txt -H 'X-SNM-CSRF: 1' \
  -H 'Content-Type: application/json' -d '{}' "$base/api/auth/logout"
```

## Imports

### POST /api/imports

**Session.** Send `multipart/form-data`. Repeat `files` for each statement. If required, put a `pdfPassword` field **before** the file it applies to. The default limit is 15 MiB per file, 24 files and 10 fields. Don't set a multipart boundary manually.

Save the [sample CSV](../import/) as `test.csv` and use a signed-in cookie:

```sh
curl -fsS -b cookies.txt -H 'X-SNM-CSRF: 1' \
  -F 'files=@test.csv' "$base/api/imports"
```

```json
{
  "results": [{
    "filename": "test.csv", "status": "imported", "kind": "csv",
    "preset": "Chase credit card", "id": 1, "added": 3, "duplicates": 0,
    "mapping": {
      "date": 0, "description": 2, "amount": 5, "headerRow": 0,
      "dateFormat": "MDY", "sign": "negative-is-debit",
      "decimal": "dot", "defaultCurrency": "USD"
    },
    "warnings": []
  }]
}
```

Inspect every entry, not just the HTTP status:

- `imported`: stored counts and warnings. PDF results don't include CSV mappings.
- `needs-mapping`: use the returned `token`, suggested `mapping`, `headers`, `rows` (up to 40) and `warnings` to confirm columns.
- `error`: read `error` and optional `warnings`. If `needsPassword` is true, resubmit the PDF with its password.

An empty multipart submission returns `400`. A file exceeding the size limit can produce a per-file error. Treat tokens and preview rows as private.

### POST /api/imports/pending/:token

**Session.** Replace `:token` with the pending upload token. Column indexes are zero-based; `headerRow: -1` means no header. For a file with `when;what;how much` and two positive purchases:

```json
{
  "mapping": {
    "date": 0, "description": 1, "amount": 2, "headerRow": 0,
    "dateFormat": "MDY", "sign": "positive-is-debit",
    "decimal": "dot", "defaultCurrency": "USD"
  }
}
```

Use `debit` and `credit` instead of `amount` for split columns. Optional `drcr` and `currency` are column indexes. Other formats: `DMY`, `YMD`, `negative-is-debit` and `comma`.

```json
{"filename":"odd.csv","status":"imported","id":2,"added":2,"duplicates":0,"warnings":[]}
```

`400` for invalid mapping or no readable rows. `404` for an unknown, cleared or consumed token. Pending rows live in memory with a 30-minute expiry, cleaned up on subsequent uploads. Re-upload after a restart.

### GET /api/imports

**Session.** `GET /api/imports` lists newest first. Empty result: `{"imports":[]}`.

```json
{"imports":[{"id":1,"filename":"test.csv","kind":"csv","preset":"Chase credit card","added":3,"duplicates":0,"periodFrom":"2026-01-15","periodTo":"2026-03-15","created":"2026-12-26T06:37:10.186Z"}]}
```

### DELETE /api/imports/:id

**Session.** `DELETE /api/imports/1` returns `{"ok":true}` or `404` if absent. Removes the import and its stored transactions. It doesn't reprocess duplicates from other files.

## Report and decisions

### GET /api/report

**Session.** `GET /api/report` recomputes the report using stored transactions and overrides. Example after importing `test.csv`, with the first subscription abbreviated:

```json
{
  "asOf": "2026-03-15", "generatedAt": "2026-12-26T06:37:10.210Z",
  "period": {"from":"2026-01-15","to":"2026-03-15"}, "transactionCount": 3,
  "subscriptions": [{
    "id": "1e3bagr", "merchantKey": "svc:netflix", "name": "Netflix",
    "currency": "USD", "cadence": "monthly", "amount": 15.99,
    "active": true, "decision": "undecided",
    "flags": [{"type":"price-increase","title":"Price went up","detail":"$12.99 → $15.99 (+23%) since 2026-03-15."}]
  }],
  "bills": [], "hidden": [],
  "totals": [{"currency":"USD","activeCount":1,"monthly":15.99,"yearly":191.88,"savingsYearly":0,"potentialYearly":191.88}]
}
```

`period` is `null` with no transactions. Each series also includes charge history, dates, category, confidence and cost equivalents. Use the returned `id` for decisions and `merchantKey` for merchant corrections. See the [report types](https://github.com/kranthi0003/saynomore/blob/main/packages/core/src/types.ts).

### PUT /api/subscriptions/:id

**Session.** `PUT /api/subscriptions/1e3bagr` merges fields into the saved override. For a first change, the body below is also the response:

```json
{"decision":"downgrade","downgradeTo":9.99,"done":false}
```

Use `keep`, `cancel`, `downgrade` or `undecided` (`400` for an invalid decision). `downgradeTo` is the replacement price per cycle. Use `null` to clear it. Set `dismissed` to hide or restore a series and `done` to update checklist progress. No provider action occurs.

### PUT /api/merchants

**Session.** Replace the merchant override for a key from the report:

```json
{"merchantKey":"svc:netflix","name":"Family streaming","serviceId":"netflix"}
```

Returns `{"ok":true}`. The name is limited to 80 characters. Use `serviceId: null` to remove a manual association. Missing `merchantKey` or an unknown service ID returns `400`.

### DELETE /api/data

**Session.** `DELETE /api/data` takes no body and returns `{"ok":true}`.

::: danger Irreversible
Clears all imports, transactions, decisions, merchant overrides and pending uploads without an API confirmation step. Login, sessions, profile and provider settings remain. [Back up first](../backups/).
:::

## Settings and AI

### GET /api/settings

**Session.** `GET /api/settings` returns configuration and the resolved provider. Example for a fresh direct server:

```json
{
  "ai": {"provider":"none","baseUrl":"","model":"","hasKey":false},
  "aiInfo": {"provider":"none","endpoint":"","model":"","leavesServer":false},
  "defaultOllamaUrl": "http://localhost:11434",
  "profile": {}
}
```

The key itself is never returned. Treat `leavesServer` as a hint; verify the actual endpoint.

### PUT /api/settings

**Session.** Supply `profile`, `ai`, or both. Example:

```json
{
  "profile": {"name":"Alex","email":"alex@example.org","region":"India","reminderLeadDays":3},
  "ai": {"provider":"ollama","model":"llama3.1:8b","baseUrl":"","clearKey":true}
}
```

Returns `{"ok":true}`. A supplied profile replaces the previous one. Limits are 80/120/40 characters for name/email/region; reminder days default to 3 and clamp to 0–30. AI settings merge. `apiKey` saves a nonempty key and `clearKey: true` removes it. `400` for an unknown provider or a nonempty base not starting with HTTP(S). Valid providers: `none`, `ollama`, `openai`, `anthropic`.

### POST /api/ai/:task

**Session.** Preview first. Use a current subscription or bill ID:

```json
{"id":"1e3bagr","dryRun":true}
```

For `POST /api/ai/alternatives`, this returns a destination and prompt without calling the provider. Example with the system instructions shortened:

```json
{
  "info": {"provider":"ollama","endpoint":"http://localhost:11434","model":"llama3.1:8b","leavesServer":false},
  "prompt": {"system":"You help people find and cut unwanted recurring charges…","user":"I pay $15.99 per month for Netflix (category: video). Region: India."}
}
```

`dryRun: true` works even with AI disabled. **Omitting it or setting it to false initiates a provider call** when configured. Get consent first. The app rebuilds the prompt from current data for each request.

| Task | Example preview body | Live response in addition to `info` |
| --- | --- | --- |
| `identify` | `{"ids":["1e3bagr"],"dryRun":true}` | `{"results":[],"raw":"[]"}`; suggestions include descriptor, merchant, serviceId, category, confidence and reason |
| `email` | `{"id":"1e3bagr","kind":"cancel","extra":"Keep it short","dryRun":true}` | `{"text":"Subject: Cancel my plan\n\nPlease cancel my plan."}` |
| `alternatives` | `{"id":"1e3bagr","dryRun":true}` | `{"results":[],"raw":"[]"}`; suggestions include name, approxPrice, why and caveat |

Email `kind` is `cancel` (default), `refund` or `dispute`. Extra context is limited to 500 characters. `400` for no matching identification items or AI disabled on send, `404` for an unknown task or missing individual item, `502` for provider errors. A malformed model reply can yield an empty `results` array. See [AI privacy and setup](../ai/).
