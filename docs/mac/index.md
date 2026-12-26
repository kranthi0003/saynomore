# Install on macOS

Requires macOS 14 or later. The native app includes a WebKit window and its own Node.js server. You don't need to install Docker, Node.js or a browser extension.

## Choose the right download

Open **Apple menu → About This Mac**. Choose [Apple Silicon](https://github.com/kranthi0003/saynomore/releases/latest/download/SayNoMore-arm64.dmg) for an Apple M-series chip or [Intel](https://github.com/kranthi0003/saynomore/releases/latest/download/SayNoMore-x64.dmg) for an Intel processor.

Verify the file against the matching entry in [SHA256SUMS](https://github.com/kranthi0003/saynomore/releases/latest/download/SHA256SUMS). For example:

```sh
shasum -a 256 ~/Downloads/SayNoMore-arm64.dmg
```

## First launch

Open the disk image, drag **Say No More** into **Applications**, eject the image and open the app there.

::: warning Unidentified developer
The build is ad-hoc signed, not signed with an Apple Developer ID or notarized. If you trust the verified download, try right-click → **Open**. On newer macOS versions, attempt to launch it first, then use **System Settings → Privacy & Security → Open Anyway** for this app. Don't turn off Gatekeeper.
:::

## Storage and shutdown

The app picks an available loopback port. It does not need port 8080. Closing the window stops the bundled server. Data stays in `~/Library/Application Support/Say No More/`. Use **Finder → Go → Go to Folder** to open it. Quit before [backing up](../backups/) or [replacing the app](../upgrading/).
