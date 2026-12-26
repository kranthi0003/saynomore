# Docker and Compose

Use Docker with Compose v2 or later for the easiest upgrades. The published Linux image supports `amd64` and `arm64`. Keep the same directory and Compose project name between runs.

## Install with Compose

Run in a new folder. Downloading a Compose file into an existing project can overwrite local changes.

```sh
mkdir saynomore-local && cd saynomore-local
curl -fsSLO https://github.com/kranthi0003/saynomore/releases/latest/download/docker-compose.yml
docker compose up -d --wait
curl -fsS http://127.0.0.1:8080/health
```

Open `http://127.0.0.1:8080` and set your password. Compose maps the named `saynomore-data` volume to `/data`. The container runs as a non-root user with a read-only root filesystem and writable temporary storage.

For port conflicts, put `SAYNOMORE_PORT=8090` in `.env` beside the YAML, rerun `docker compose up -d --wait` and use port 8090. See [configuration](../configuration/) for other settings.

## Run without Compose

Use this **instead** of the Compose commands, not in addition:

```sh
docker run -d --name saynomore-app --restart unless-stopped \
  -p 127.0.0.1:8080:8080 -v saynomore-data:/data \
  ghcr.io/kranthi0003/saynomore:0.2.0
```

This volume is named literally `saynomore-data`. Compose normally prefixes the volume with the project name. Switching commands doesn't move your database.

## Stop or restart

For Compose use `docker compose stop` and `docker compose start`. For the standalone container use `docker stop saynomore-app` and `docker start saynomore-app`. Neither removes your data.

Next: [add local AI](../ai/), [back up the database](../backups/) or [upgrade](../upgrading/).
