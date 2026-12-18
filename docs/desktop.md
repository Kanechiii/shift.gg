# Desktop previews

This is a private, fictional snapshot for testing while the frontend changes. No setup server, database, Python or Node.js is required to run it. The native window uses a local loopback port. Other processes on the same computer can read the example. Keep notes fictional. Reloading or closing clears the draft.

Extract the entire archive before opening the app. Keep `resources.neu` with the executable. These are unsigned previews. Respect operating system warnings and use the portable ZIP if blocked.

| Package | How to open | Requirements |
| --- | --- | --- |
| Windows x64 ZIP | Double-click `Roundnote.exe` | [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) |
| macOS universal ZIP | Open `Roundnote.app` | Apple silicon or Intel Mac with current system WebKit |
| Linux x64 or ARM64 tar.gz | Extract with `tar -xzf`, then run `./Roundnote` in the extracted folder | Matching CPU, graphical desktop, GTK 3 and WebKitGTK 4.1 |
| Portable ZIP | Open `index.html` | Modern desktop browser. Use this version for printing. |

Open **Utility** and confirm the fictional label and seven exceptions. Check **Team**, **Operator** and **Compare**, then return to Utility. Resize the window, use the keyboard, mark a pair, add a fictional note and reopen the app. The draft should be gone. Native printing, OS security prompts and launching from each desktop need hands-on review.

## Rebuild from a clean source checkout

Use Python 3.12 and Node.js 24. Follow [Setup](../SETUP.md) for dependencies and hooks. Use an environment with no data checkout or credentials. From the project root run the following with the virtual environment active.

```sh
npm --prefix web ci --no-audit --no-fund
python tools/verify.py
python -I tools/desktop.py ../roundnote-previews
python -m tools.desktop_smoke
```

Choose a new output directory outside Git each time. The builder downloads the [Neutralinojs 6.11.0 runtime](https://github.com/neutralinojs/neutralinojs/releases/tag/v6.11.0) and license texts from pinned locations. It verifies SHA-256 before opening the runtime archive. The shipped binary stays unchanged. The resource bundle contains only the reviewed page and window configuration. Native APIs, extensions, inspector and application logging are off. The browser policy blocks outgoing connections and allows only the reviewed script. No Python service, importer, folder scan, source checkout or extra build files are packaged.

Keep the project license, web notices and full runtime notices together. The latter include the separate hwinfo and clip license texts. Compare each archive to the corresponding line in `SHA256SUMS.txt` using PowerShell `Get-FileHash`, macOS `shasum -a 256` or Linux `sha256sum`. Checksums detect changes. They do not authenticate a publisher.

## Before a release

- Keep frontend development independent. Each new standalone page requires a fresh review. A digest mismatch stops packaging. Inspect the fictional fixture, imported assets, generated page, versions, notices and network behavior. After review, update the version, page SHA-256 (hex, LF line endings) and inline module SHA-256 (Base64, exact text between the script tags) in [the builder](../tools/desktop.py). Review runtime pins separately on upgrades.
- The native check builds a fresh preview, extracts the host archive and runs its executable in a temporary directory. A test-only loopback page checks the app response and policy, then adds a script in memory that clicks through all four views in the native webview. Nothing is added to the downloads. Use a graphical session on Linux or run `xvfb-run -a python -m tools.desktop_smoke`.
- The **Source guard** workflow runs the five desktop jobs for the packaging branch push or a manual run. It publishes no artifacts. Run it against the exact candidate commit and verify every architecture. A skipped job is not a pass. Check the final signed archives separately on clean machines, including launches by double-click, offline use, printing and shutdown.
- Finish [the release review](../VERIFICATION.md#before-public-release), ownership checks, Windows signing and [Mac signing and notarization](https://developer.apple.com/developer-id/). Recompute checksums after signing. Get human release approval before distributing anything. Keep the authorized local workflow separate.
