# Backups and recovery

Say No More uses SQLite in write-ahead log mode. Stop the server and copy the **whole data directory**, not just `saynomore.db`. Include any `-wal` and `-shm` files. Encrypt the backup: it may contain transactions, session records, profile details and AI keys.

## Locate the data

| Installation | Default location |
| --- | --- |
| Docker | `/data` in the container, backed by the mounted volume |
| Mac | `~/Library/Application Support/Say No More/` |
| CLI | `~/.saynomore/` |
| Direct server | `./data` relative to the server process unless `DATA_DIR` is set |

## Compose backup

From your original project, choose a **new** backup directory each time:

```sh
docker compose stop saynomore
docker compose cp saynomore:/data ./saynomore-backup
docker compose start saynomore
```

Check that `saynomore-backup/saynomore.db` exists. Move the copy into protected storage outside the checkout. For standalone Docker, use `docker stop`, `docker cp saynomore-app:/data ./saynomore-backup` and `docker start` with the correct container name.

## Restore safely

1. Stop the target instance. Preserve its current directory separately. Don't combine files from two different database snapshots.
2. Copy the backup contents into the target's empty data directory. The database must sit directly inside it. Ensure the server user can write there.
3. Start the instance and sign in using the password from the backup. Check **Import** history and **My plan**. If you see first-run setup, stop and verify the path before continuing.

For a non-destructive check, copy the backup to a separate writable folder and run `DATA_DIR="$PWD/restore-test" saynomore start --port 8091` against that copy. [Report exports](../exports/) don't contain enough data to restore a database.
