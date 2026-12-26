# Install the CLI

Use Node.js 22.13 or later with npm. Node 24 LTS is recommended. The CLI runs the web app on loopback; it isn't a terminal statement parser. The package comes from GitHub Releases, not a package named `saynomore` on the npm registry.

## Run without a permanent command

```sh
npx --yes https://github.com/kranthi0003/saynomore/releases/latest/download/saynomore.tgz start --port 8080
```

Open `http://127.0.0.1:8080`. Stop with **Ctrl+C**. The default database stays in `~/.saynomore` across launches.

## Install for repeated use

On macOS or Linux, [review the installer](https://github.com/kranthi0003/saynomore/releases/latest/download/install.sh) first. It installs under `~/.local` by default and immediately starts the server.

```sh
curl -fsSL https://github.com/kranthi0003/saynomore/releases/latest/download/install.sh | sh
```

After stopping the first run, put the bin directory on your path. Add the export to your shell profile to persist it.

```sh
export PATH="$HOME/.local/bin:$PATH"
saynomore --version
saynomore start --port 8080
```

To choose a different prefix or port, download and inspect the script, then run, for example:

```sh
SAYNOMORE_PREFIX="$HOME/tools" sh install.sh --port 8090
```

The prefix changes the command location, **not** your database. See [CLI reference](../cli/) and [upgrades and removal](../upgrading/).
