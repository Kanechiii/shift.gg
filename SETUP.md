# Roundnote · Windows setup

**Start with the fictional preview.** Unzip the source package into a local folder outside OneDrive, Dropbox and existing Git repositories. Open the inner `Roundnote` folder in PyCharm. It contains `README.md`, `scout` and `web`. Keep the parent folder closed in the IDE.

## 1. Run the preview in PyCharm

For a quick look, open `web\dist\index.html` in your browser. For development install [Python 3.12](https://www.python.org/downloads/), [Node.js 24](https://nodejs.org/), [Git](https://git-scm.com/downloads), [GitHub CLI](https://cli.github.com/) and [PyCharm](https://www.jetbrains.com/pycharm/). Use the PyCharm PowerShell terminal in the project root. Run one command at a time and stop on errors.

```powershell
git init -b main
py -3.12 -m venv .venv
$py = ".\.venv\Scripts\python.exe"
& $py -m pip install -r requirements-dev.txt
& $py -I tools/git_guard.py install
npm.cmd --prefix web ci
npm.cmd --prefix web run build
& $py -m scout.serve --demo
```

In **Settings → Python Interpreter**, choose the existing interpreter `.venv\Scripts\python.exe`. Select **Roundnote Demo** and click **Run**. Expect **Fictional data**, Meridian defense and **Pair examples**. Rebuild after editing the web source. Set `$py` again in each fresh terminal.

If the preset is missing, add a [Python run configuration](https://www.jetbrains.com/help/pycharm/run-debug-configuration-python.html) in **Run → Edit Configurations**. Choose **Module name**, enter `scout.serve`, use the project root as working directory and enter `--demo` as the parameter. Leave parameters empty for **Roundnote Local**. Keep paths and secrets out of shared presets.

## 2. Check the project and make the first local commit

Run these checks using fictional inputs. No GRID access is needed. Install Chromium once. The checks use port 4261. On Windows, five symlink tests may skip if the account lacks permission to create links. This leaves those checks unverified on that machine.

```powershell
npm.cmd --prefix web exec -- playwright install chromium
& $py tools/verify.py
Get-Content SOURCE_FILES.txt
& $py -I tools/git_guard.py stage --dry-run --manifest SOURCE_FILES.txt
```

Read every proposed path. Only for the unchanged, reviewed source package, stage the manifest. Inspect the actual list and diff before committing. Press **Q** to close the Git pager.

```powershell
& $py -I tools/git_guard.py stage --manifest SOURCE_FILES.txt
git diff --cached --name-only
git diff --cached --check
git diff --cached
& $py -I tools/git_guard.py staged
```

Stop if you see data, credentials, personal settings, unknown media or unexpected changes. Set your Git name and verified email locally if Git has no identity configured. When the review is clean, run the following.

```powershell
git commit -m "Initialize Roundnote historical review"
& $py -I tools/git_guard.py history --all
```

## 3. Create a private GitHub repository

Use your own signed-in account. Confirm that `Kanechiii` is the intended owner. These commands create an empty **private** repository and set the remote. Skip creation if the repository already exists. For an existing remote, verify the owner, contents and visibility before proceeding.

```powershell
gh auth login --hostname github.com --git-protocol https --web
gh auth setup-git --hostname github.com
gh auth status --hostname github.com
gh repo create Kanechiii/roundnote --private --source=. --remote=origin
gh repo view Kanechiii/roundnote --json nameWithOwner,visibility
git remote get-url --push origin
```

Only proceed if the owner and remote match, GitHub returns **PRIVATE** and the history check passed. The first push is a separate decision. Run `git push -u origin main` when ready. Leave the repository private during development. The [submission rules](https://cloud9.devpost.com/rules) require public open-source access at submission. Schedule a separate release review before any visibility change.

## 4. Open the permitted local sample

Only eligible registered participants with current access may use the [starter](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter). Read its [instructions](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/AGENTS.md) and [license](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/LICENSE.md) first. Each authorized teammate obtains their own copy. Keep it beside the project. Skip cloning if you already have it. These commands download compressed VALORANT inputs and metadata, which can take significant disk space.

```powershell
$starter = "..\stl-hackathon-2026-grid-starter"
git clone --filter=blob:none --sparse https://github.com/cloud9esports/stl-hackathon-2026-grid-starter.git $starter
git -C $starter sparse-checkout set meta val val-ability-supplements
```

Run **Roundnote Local** in PyCharm. For a different disk location, set `STL_DATA_DIR` to the absolute checkout path in a local terminal only. The default assumes the sibling folder above.

```powershell
$env:STL_DATA_DIR = (Resolve-Path $starter).Path
& $py -m scout.serve
```

Choose the event, team, patch and matches. Review at `http://127.0.0.1:8765/`. Keep the service on this computer. Stop with **Ctrl+C** and close the tab. To verify the four-series reference, use `& $py tools/verify.py --reference` with the same variable set. Then use `Remove-Item Env:STL_DATA_DIR` to clear the terminal variable. If the indexes are missing or access has ended, use **Demo**. Stop licensed use at the end of judging or earlier if your permission ends.

## 5. Protect each change

- Describe the task briefly to `& $py tools/prompt_check.py`. Never enter records or tokens. A warning needs review. The checker cannot monitor other chats.
- Stage individual reviewed paths with `& $py -I tools/git_guard.py stage README.md`, replacing the example path as needed. Repeat the staged list, diff and checks in step 2 before **every** commit. Reinstall hooks on each new clone or after recreating the environment.
- Before pushing or opening a PR, check the destination and run `& $py -I tools/git_guard.py history --all`. Read outgoing changes, commit messages, the PR body and attachments. Use only fictional evidence. The hook blocks pushes when private visibility cannot be confirmed. Git clients and web edits can bypass local hooks.
- Keep all organizer files, indexes, extracts, caches, logs, reports and screenshots of real data out of Git, chat, CI and PRs. If data appears in history, **stop and alert the team before pushing**. Removing it in a later commit leaves earlier copies.

[GitHub CLI repository creation](https://cli.github.com/manual/gh_repo_create) · [Git hooks](https://git-scm.com/docs/githooks) · [PyCharm interpreters](https://www.jetbrains.com/help/pycharm/configuring-python-interpreter.html)
