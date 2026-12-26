# Configuration

Compose reads `.env` beside your YAML. If you cloned the project, copy `.env.example` to `.env`. Rerun `docker compose up -d` after editing it. Direct Node and CLI launches read the process environment, not that Compose file.

## Server settings

| Variable | Server default | Meaning and overrides |
| --- | --- | --- |
| `HOST` | `0.0.0.0` | Bind address. Use `127.0.0.1` for a direct local start. CLI and desktop force loopback. |
| `PORT` | `8080` | Server port. CLI `--port` takes precedence. Desktop uses `0` for an available port. |
| `DATA_DIR` | `./data` | Resolved from the working directory. Docker uses `/data`, CLI uses `~/.saynomore`, Mac uses `~/Library/Application Support/Say No More/`. |
| `WEB_DIR` | `../../web/dist` relative to the server module | Compiled UI. The image uses `/app/web`; CLI and Mac set the bundled web folder. |
| `COOKIE_SECURE` | `false` | Set `true` for HTTPS to enable Secure cookies and HSTS. |
| `TRUST_PROXY` | `false` | Trust proxy forwarding information. Enable only behind a trusted proxy with direct access restricted. |
| `OLLAMA_URL` | `http://localhost:11434` | Default base for Ollama. Compose sets `http://ollama:11434`. A saved base URL takes precedence. |
| `MAX_UPLOAD_MB` | `15` | Per-file limit in MiB. A reverse proxy may impose a lower request limit. |
| `SESSION_DAYS` | `30` | Lifetime of newly created sessions and cookies in days. |

Boolean settings recognize `1`, `true`, `yes` and `on` without regard to case. Other supplied values are false. Use positive numeric sizes and durations. The server doesn't convert a malformed value back to the default.

## Installation settings

| Variable | Default | Scope |
| --- | --- | --- |
| `SAYNOMORE_PORT` | `8080` | Compose host port, bound to `127.0.0.1`. Does not change the port inside the container. |
| `SAYNOMORE_PREFIX` | `$HOME/.local` | Shell installer prefix. The executable goes in `bin/` under this path. |
| `SNM_DESKTOP` | Unset | The native launcher sets `1` to use its startup protocol and stop on parent disconnect. Leave unset for a normal server. |

The supplied Compose file passes `OLLAMA_URL`, `COOKIE_SECURE`, `TRUST_PROXY` and `MAX_UPLOAD_MB` into the app. Other server settings such as `SESSION_DAYS` require an explicit `environment` entry. Don't change the internal port or data path without adjusting the health check, mapping or volume.

```dotenv
SAYNOMORE_PORT=8090
MAX_UPLOAD_MB=20
```

## Build and test settings

| Variable | Default and purpose |
| --- | --- |
| `SITE_BASE` | Unset: relative site/demo assets and docs at `/docs/`. Wrangler sets `/`; Pages sets `/saynomore/`. |
| `DEMO_OUT_DIR` | `../site/dist/demo` relative to `packages/web` in demo mode. |
| `DEMO_URL` | Unset: Playwright builds a local preview at `http://localhost:4319/`. Override with the **site root**, not the demo subdirectory. |
| `APP_URL` | Unset: skip the self-hosted browser test. Use only a fresh disposable instance. |
| `SNM_DEV` | Set to `1` by the server development script; not a runtime configuration switch. |
| `MACOSX_DEPLOYMENT_TARGET` | Set to `14.0` by the desktop build script. |

Profile, reminder lead time, AI provider, model and key are saved through **Settings**, not environment variables.
