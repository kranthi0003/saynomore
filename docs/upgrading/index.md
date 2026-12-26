# Upgrades and removal

[Back up the database](../backups/) first. Check the app footer or `/health` before and after the change. Upgrading replaces code, not a subscription at the original provider.

## Docker Compose

In the **original clone**, keeping the same project name and `.env`:

```sh
git pull --ff-only
docker compose pull saynomore
docker compose up -d --wait
curl -fsS http://127.0.0.1:8080/health
```

For a downloaded Compose file, replace the YAML with the [current release file](https://github.com/kranthi0003/saynomore/releases/latest/download/docker-compose.yml) after reviewing any customizations, then run the last three commands. Pulling the image alone doesn't change a pinned version in an old YAML file.

For a [source build](../source/), pull the changes and rerun the command with `compose.build.yml` and `--build`. Never add `-v` to `docker compose down` during an upgrade.

## Other installations

- **Standalone Docker:** note the exact volume, port and environment. Pull the new tag, stop and remove only the old container, then repeat [docker run](../docker/) with the new tag and the same volume.
- **Mac:** quit the app. Replace the application in Applications with the [new build](../mac/). Keep the Application Support folder.
- **CLI:** stop the running server. Rerun the [installer](../install-cli/) with the original prefix, or use the release tarball with `npx`. Use the same `DATA_DIR`. For a particular release, replace `latest/download` in the asset URL with `download/v0.2.0`, substituting the desired tag.
- **Node from source:** stop the process, pull, run `npm ci` and `npm run build`, then restart with your original settings.

## Uninstall without deleting records

| Installation | Remove the program |
| --- | --- |
| Compose | `docker compose down` in its project directory, without `-v` |
| Docker run | `docker stop saynomore-app` then `docker rm saynomore-app` |
| Mac | Quit and move the app to Trash |
| Installed CLI | `npm uninstall -g --prefix "$HOME/.local" saynomore` or substitute your prefix |
| npx or source | Stop the process. Keep any data stored inside a checkout before removing that checkout. |

**Settings → Delete all data** clears imports, transactions, decisions and merchant overrides, but keeps settings, saved provider keys and login. To remove those too, stop the app and remove only its verified [data directory or volume](../backups/). This is irreversible. Backups and downloaded exports are separate.
