# Roundnote on Windows

Open only the Roundnote project in PyCharm. Keep the licensed checkout beside it, outside Git for this project and outside cloud sync. Run the commands in a regular PowerShell terminal. Stop if any command fails.

## Check the project

Use [Python 3.12](https://www.python.org/downloads/), [Node.js 24](https://nodejs.org/), [Git](https://git-scm.com/downloads), [GitHub CLI](https://cli.github.com/) and [PyCharm](https://www.jetbrains.com/pycharm/). This guide assumes an existing clone of the private application. Adjust the first path to match your computer.

```powershell
Set-Location 'D:\Hackathon2026\roundnote'
$root = (Get-Location).Path
if ((git rev-parse --show-prefix) -or $LASTEXITCODE) { throw 'Open the repository root.' }
git status --short --branch
gh repo view Kanechiii/roundnote --json nameWithOwner,visibility
py -3.12 --version
```

Confirm the intended repository is private. If GitHub CLI needs authentication, use `gh auth login --hostname github.com --web` and repeat the check. If Python is missing, run `winget install --exact --id Python.Python.3.12 --scope user`, then restart PyCharm. Run the following on each new clone. Repeat the interpreter and hook setup after replacing the virtual environment.

```powershell
if (!(Test-Path '.\.venv\Scripts\python.exe')) { py -3.12 -m venv .venv }
$py = '.\.venv\Scripts\python.exe'
& $py -m pip install -r requirements-dev.txt
& $py -I tools/git_guard.py install
& $py -I tools/git_guard.py hooks
npm.cmd --prefix web ci
npm.cmd --prefix web exec -- playwright install chromium
& $py tools/verify.py
```

The verifier builds the app and runs fictional tests on port 4261. It checks the index, full Git history and active hooks. Five symlink tests can skip on Windows accounts lacking that permission. Set `$root` and `$py` again in each new terminal.

Select the [existing interpreter](https://www.jetbrains.com/help/pycharm/configuring-python-interpreter.html) at `.venv\Scripts\python.exe`. In the run selector, **Roundnote Verify** runs the same fictional checks (module `tools.verify`, no parameters). Then run **Roundnote Demo**. Confirm **Fictional data** and try **Pair examples**. After editing the frontend, run `npm.cmd --prefix web run build`.

## Use JetBrains AI on source only

1. Open a clean application clone in PyCharm, with no licensed checkout, local logs or private environment variables available to the agent. Sign in with the JetBrains account that holds AI Ultimate.
2. Under **Settings → Tools → AI Assistant → Project Settings**, select **Enable .aiignore**. Keep the supplied file. Turn off cloud code completion, next edit suggestions and third-party agents. These can ignore [file exclusions](https://www.jetbrains.com/help/ai-assistant/disable-ai-assistant.html). Keep [detailed code sharing](https://www.jetbrains.com/help/ai-assistant/how-we-handle-your-code-and-data.html) off.
3. Use [Junie](https://junie.jetbrains.com/docs/junie-ide-plugin.html) in **Ask** mode on application source and fictional tests only. Leave Brave Mode off. Decline requests for commands, network access or external files. Reproduce any finding with a fictional test. Record only work you actually ran.
4. Before using licensed inputs, close agent sessions. From the JetBrains AI widget choose **Disable AI Assistant → Disable for This Project**. Keep other agents and AI plugins off during the private review.

## Get the authorized inputs

Only eligible registered team members with current access should continue. Read the [organizer instructions](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/AGENTS.md) and [license](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/LICENSE.md). Each member obtains their own checkout. Keep it out of OneDrive and agent context.

```powershell
$starter = Join-Path (Split-Path -Parent $root) 'stl-hackathon-2026-grid-starter'
```

For the example path, this resolves to `D:\Hackathon2026\stl-hackathon-2026-grid-starter`. If you already have the official checkout, set `$starter` to its absolute path and skip the next block. Never replace an existing folder.

```powershell
if (Test-Path -LiteralPath $starter) { throw 'Destination exists. Check the existing checkout.' }
git clone --depth 1 --filter=blob:none --sparse https://github.com/cloud9esports/stl-hackathon-2026-grid-starter.git $starter
if ($LASTEXITCODE) { throw 'Starter clone failed.' }
git -C $starter sparse-checkout set meta val val-ability-supplements
```

This downloads metadata and compressed VALORANT files. Leave them compressed. Roundnote reads the two indexes first and streams selected matches in memory.

## Verify and open the local review

```powershell
$env:STL_DATA_DIR = (Resolve-Path -LiteralPath $starter).Path
& $py -m scout.preflight
if ($LASTEXITCODE) { throw 'Resolve the local input warning before continuing.' }
& $py -m scout.serve
```

The preflight checks both indexes and the compressed headers for four reference pairs. It cannot verify account eligibility or every record. The launcher opens [the local picker](http://127.0.0.1:8765/). Confirm **Local data**, choose **Reference sample**, then **Load 4 matches**. Inspect **Team**, **Utility**, **Operator**, **Compare** and **Review brief**. Close the tab and stop the server with **Ctrl+C**.

**Roundnote Local** in PyCharm finds the default sibling automatically. Terminal environment variables apply only to that terminal and its child processes. For another path, use the terminal launcher above. If the presets are missing, create a [Python run configuration](https://www.jetbrains.com/help/pycharm/run-debug-configuration-python.html) targeting module `scout.serve`, working directory `$PROJECT_DIR$`, with `--demo` for the demo or no arguments for the local picker.

For the complete private reference check, run `& $py tools/verify.py --reference` in the same terminal. Use a local temporary folder outside both checkouts. The verifier runs the fictional suite first and enables the private tests after preflight. A data path alone leaves those tests disabled. The launcher and verifier require an absolute external path for local inputs. Clear the variable afterward with `Remove-Item Env:STL_DATA_DIR`. Do not send logs, screenshots or printed reports from local matches to GitHub, chat or CI. Stop licensed use when permission ends, including any earlier revocation.

## Before each commit or PR

1. Run `& $py tools/prompt_check.py` with a short task description. Keep records and secrets out of prompts. Check intent manually.
2. Stage individual reviewed paths with `& $py -I tools/git_guard.py stage README.md`, replacing the example path. When paths change, update and stage `SOURCE_FILES.txt` too. Review `git diff --cached --name-only`, `git diff --cached --check` and `git diff --cached`. Run `& $py -I tools/git_guard.py staged --check-manifest`.
3. Before pushing or opening a PR, run `& $py -I tools/git_guard.py hooks` and `& $py -I tools/git_guard.py history --all`. Check the destination, outgoing changes, messages and PR attachments. Use fictional evidence only.
4. If organizer files, records, extracts or caches appear in history, **stop and alert the team before pushing**. A deletion commit leaves historical copies. Do not bypass a failed check.

Keep this development repository private. Follow the [release review](VERIFICATION.md#before-public-release) before preparing a separate public repository under the [submission rules](https://cloud9.devpost.com/rules).
