# Troubleshooting and FAQ

## I cloned the repo but see the old dashboard

The old Compose project could reuse `saynomore:local` after a Git pull. In the **same project directory** follow the [upgrade instructions](../upgrading/). Verify the running image, not just the source:

```sh
docker compose images
docker compose ps
curl -fsS http://127.0.0.1:8080/health
```

The published `0.2.0` image reports `{"ok":true,"version":"0.2.0"}`. Check the footer too. If they differ, verify the port or proxy target and reload without cached assets. Don't delete the volume to fix a UI issue.

## The page won't open

For a local server, check that the process is running, the port matches and you used `http://127.0.0.1:8080` rather than the public site. On a port conflict use `--port 8090` with the CLI or `SAYNOMORE_PORT=8090` with Compose. If login doesn't stick, check HTTPS and `COOKIE_SECURE`.

For the public site, compare `nslookup saynomore.app` with another network or trusted resolver. If only your device fails after a DNS change, restart the browser and allow cached records to expire. If needed, restart the device to clear its local DNS cache.

DNS caching doesn't explain a stale Docker image at `127.0.0.1`. Don't hard-code a CDN IP in your hosts file.

## macOS says unidentified developer

Confirm macOS 14+, the correct processor and the release checksum. Only for a verified download, use right-click → **Open** or the app-specific **Open Anyway** option in **Privacy & Security**. See the [Mac guide](../mac/).

## Why are transactions missing or totals wrong?

Check the [import](../import/) warnings, date order, sign and currency. For a scanned PDF, use CSV. Review skipped duplicates and statement coverage. A single month often doesn't establish a pattern. The [chart](../report/) shows actual payments, not the monthly equivalent.

## I see setup instead of my previous data

Check the project directory, volume and `DATA_DIR`. Docker, CLI and Mac use different locations. Don't create a fresh database over an old one. Stop and check your [backups](../backups/). There is no central account or password reset.

## AI is unavailable

Check the selected provider, base URL and model. For Compose, run `docker compose --profile ai ps` and `docker compose exec ollama ollama list`. The app container's `localhost` is not the host. Check [AI setup](../ai/) before trying a cloud key.

## I checked off a cancellation. Why was I billed?

The checklist records your decision, not a provider action. Look for confirmation in the provider's billing portal and check any separate app-store subscription. Use the [cancel kit](../cancel-kit/) to prepare a request.
