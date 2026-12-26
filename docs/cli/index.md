# CLI reference

The [installed command](../install-cli/) launches one local web server. It stays in the foreground. Open the printed address in a browser and use **Ctrl+C** to stop.

## Commands

```sh
saynomore
saynomore start
saynomore start --port 8090
saynomore --help
saynomore --version
```

`start` is the only subcommand and is optional. There are no `import`, `report` or `stop` commands. Use the web interface or [HTTP API](../api/) for data operations.

## Options

| Flag | Behavior |
| --- | --- |
| `--port <number>` | Decimal integer from 1 to 65535. Overrides `PORT`, otherwise 8080. No short form. |
| `-h`, `--help` | Print usage and the data directory hint, then exit. |
| `-v`, `--version` | Print the installed release version and exit. |

Unknown arguments, invalid ports and a port already in use cause a nonzero exit. The CLI always binds `127.0.0.1` and serves its bundled UI. It doesn't expose a `--host` or `--data-dir` flag.

## Keep two databases separate

```sh
DATA_DIR="$HOME/.saynomore-test" saynomore start --port 8091
```

This creates or opens a separate database. A different port **alone** does not give you a different database. Don't run multiple servers against the same data folder. See [configuration](../configuration/) for session and upload settings.
