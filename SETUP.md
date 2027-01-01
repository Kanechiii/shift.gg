# shift.gg on Windows

Open only the shift.gg project in PyCharm. Keep the licensed checkout beside it, outside Git for this project and outside cloud sync. Run the commands in a regular PowerShell terminal. Stop if any command fails.

## Check the project

Use [Python 3.12](https://www.python.org/downloads/), [Node.js 24](https://nodejs.org/), [Git](https://git-scm.com/downloads), [GitHub CLI](https://cli.github.com/) and [PyCharm](https://www.jetbrains.com/pycharm/). This guide assumes an existing clone of the application. Adjust the first path to match your computer.

```powershell
Set-Location 'D:\Hackathon2026\shift.gg'
$root = (Get-Location).Path
if ((git rev-parse --show-prefix) -or $LASTEXITCODE) { throw 'Open the repository root.' }
git status --short --branch
gh repo view --json nameWithOwner,visibility
py -3.12 --version
```

Confirm the repository is `Kanechiii/shift.gg`. The push check accepts it whether it is private or public, and every other destination must be private. If GitHub CLI needs authentication, use `gh auth login --hostname github.com --web` and repeat the check. If Python is missing, run `winget install --exact --id Python.Python.3.12 --scope user`, then restart PyCharm. Run the following on each new clone. Repeat the interpreter and hook setup after replacing the virtual environment.

**Existing clones upgrading to shift.gg** can keep their current folder and Git remote. Run the hook install and check commands below before committing or pushing from this branch. The hooks now read `shiftgg.python` from local Git configuration. Rebuild the offline page before opening a local review. The full verifier does this automatically. Never mix an older HTML build with a newer server. If the IDE uses a different module name, choose your project module and interpreter in a personal copy of the run configuration. Keep the shared presets unchanged.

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

Select the [existing interpreter](https://www.jetbrains.com/help/pycharm/configuring-python-interpreter.html) at `.venv\Scripts\python.exe`. In the run selector, **shift.gg Verify** runs the same fictional checks (module `tools.verify`, no parameters). Then run **shift.gg Demo**. Choose **Pair examples** and confirm **Fictional data** in the brief. After editing the frontend, run `npm.cmd --prefix web run build`.

The demo launcher compares the built page with the offline fixtures and artwork before opening it. A stale page needs a rebuild. The synthetic supplement in `web/src/duel.json` comes from `python -m scout.demo`. Regeneration is for changes to the synthetic scenario only. Review the complete diff and the exact file digest before updating a pin. This workflow accepts no match files or input paths.

## Share the fictional case across JetBrains IDEs

Open the **repository root** in each development IDE so it can discover the shared run configurations. Use a clean, source-only checkout. Keep data sources, credentials, local paths, IDE settings and query history outside Git. There is no production database connection.

| IDE | Run configuration | Result |
| --- | --- | --- |
| PyCharm | shift.gg Verify | Full fictional workflow, including the Python importer and browser checks |
| PyCharm | shift.gg Review Lab | Checks the fictional comparison and creates an untracked Jupyter notebook |
| PyCharm | shift.gg Qodana | Optional local inspection of a temporary Python source copy |
| PyCharm | shift.gg DataGrip | Validates the pinned fictional example and prints one read-only SQLite query |
| WebStorm | shift.gg Web Tests | Runs Vitest once and excludes the private reference file |
| WebStorm | shift.gg Web Build | Type-checks the app and builds the offline page |
| WebStorm | shift.gg Review Checks | Builds the page and runs seven focused Chromium checks on the fictional example |

### Reproduce the coaching check in PyCharm

Use a source-only checkout and select the project interpreter. Keep the licensed checkout closed and out of the project. Clear private input variables in the terminal and in your personal run settings. Do not edit the shared XML to add an interpreter path.

1. Run **shift.gg Review Lab**. It accepts no arguments. The console shows four radii and a missing-position check. It uses Python's standard library and the pinned fictional example. The terminal equivalent is `python -m tools.review_lab`.
2. Open the newly generated `shift.gg-Review.ipynb` at the project root. Review the cells. Choose a [local, IDE-managed Python kernel](https://www.jetbrains.com/help/pycharm/configuring-jupyter-notebook.html) and run all cells. If prompted, install the kernel only in a local development environment. The console check works without Jupyter.
3. Change the second code cell from 3 to 4 or 6 metres. Compare the counts with the dashboard's five-metre area. The centre stays fixed. At three metres, four earlier and two latest placements move outside. At four or six metres, none change sides.
4. In the last code cell, the SQLite check hides all latest positions. The share must be unavailable. The lab counts ten casts. The brief measures coverage over eleven eligible rounds, including one without a cast. The Operator count stays at 4 of 11 rounds. If the Python and SQL baselines disagree, the lab stops.
5. Run **shift.gg DataGrip** to inspect the original query. In **shift.gg Demo**, choose **Pair examples** and compare the two rounds in the [workflow story](AI_SHOWCASE.md). Run **shift.gg Verify** before handoff.

The lab never replaces a notebook. If you see the existing-file message, review your copy or move it aside and regenerate. Keep notebooks, checkpoints, IDE settings and output local. Never paste match data into a notebook. If PyCharm does not detect a shared configuration, check the project root and interpreter. You can also use a personal Python configuration with the module above and the project root as the working directory.

### Qodana on pull requests

Open a pull request, including a draft, and select **Checks → Qodana Community for Python** under [Source guard](.github/workflows/guard.yml). GitHub provides Docker on its Ubuntu runner. You can skip the local Docker setup below. The job runs again when you push to the PR branch.

The runner checks the Git history, pulls a pinned JetBrains image and runs [the launcher](tools/qodana.py). It copies the approved Python modules in `scout/` and `tools/` and the [inspection profile](tools/shift.gg.xml) into a disposable project. Before the container starts, the runner stages the runtime packages from `requirements.txt` and the fictional helper in `tests/test_importer.py` for import resolution. It uses Python 3.12 wheels in a fresh environment. The project's own virtual environment stays outside the container.

The image’s default CLI contacts Qodana Cloud for API versions at startup. To keep the scanner offline, the launcher invokes the bundled PyCharm executable with its Qodana plugin and the `qodana --air-gapped` command. The job prints a finding count and at most 20 source locations with rule IDs. It discards the report and uses no Qodana Cloud token. A missing report, failed analysis or reported finding fails the check. A skipped job on a push alone does not count as a scan.

### Optional local Qodana scan

Use **Code → Inspect Code** in PyCharm for an immediate inspection on a clean source copy. For the separate [Qodana Community for Python](https://www.jetbrains.com/help/qodana/python.html) scan, use a local Docker engine running Linux containers. Confirm the [Docker Desktop terms](https://docs.docker.com/desktop/setup/install/windows-install/) apply to your setup. No Qodana Cloud connection or token is required.

With the local engine running, fetch the official image once. This step downloads a tool and does not mount the repository.

```powershell
docker --host npipe:////./pipe/docker_engine pull jetbrains/qodana-python-community:2026.3@sha256:e6c1ac219b96d7a845d8ea0633eed620946cb6bb759d635f33d1c5dcc9be128f
```

Run **shift.gg Qodana** or `python -m tools.qodana`. The launcher uses the Windows default Docker pipe or the local Unix socket. It checks and copies only the listed Python files and the inspection profile into temporary storage. It runs with container networking disabled, reads the local SARIF report and discards the temporary copy. The original tree, notebook, Git metadata, environment credentials and data sources stay outside the mounts. Use a nonsynced temporary directory outside your checkouts.

A missing engine, unavailable image, failed run or invalid report is an incomplete check. Findings also exit with an error. Inspect the listed locations in PyCharm. The optional local preset skips dependency installation, so it can report unresolved imports. Use the PR check for the scan with dependencies.

### WebStorm

Select Node.js 24 and npm for this project. Run `npm.cmd --prefix web ci` once in PowerShell, or use `npm` on macOS and Linux. Use **shift.gg Web Tests** after an edit, then **shift.gg Web Build**. Open `web/dist/index.html` and confirm the fictional label. The standalone test run skips the Python integration check without an interpreter. **shift.gg Verify** supplies it.

For **shift.gg Review Checks**, install Chromium once with `npm --prefix web exec -- playwright install chromium`. Run the preset or `npm --prefix web run review`. Playwright runs the seven cases tagged `@review` covering the marked pair, missing positions, tied timing bands, selection color, label size at two widths and the fixed-centre radius comparison. These cases also run in the full suite.

If WebStorm does not discover the [npm configurations](https://www.jetbrains.com/help/webstorm/run-debug-configuration-npm.html), run `npm --prefix web run test -- --run --exclude src/reference.test.ts` and `npm --prefix web run build` from the project root. Keep personal configuration changes local. The source guard checks the exact contents of the three WebStorm presets and the Review Lab, DataGrip and Qodana presets.

### PyCharm and DataGrip

1. Run **shift.gg DataGrip** in PyCharm or run `python -m tools.datagrip` from the project root with the virtual environment active. It accepts no arguments. It checks the fictional fixture before parsing, tests the query in memory and prints SQL only when the results match.
2. In [DataGrip](https://www.jetbrains.com/help/datagrip/sqlite.html), add a SQLite data source, choose **URL only**, enter `jdbc:sqlite::memory:` and test the connection. Download the SQLite driver if prompted. The URL needs no credentials.
3. Open a query console for this source. Copy the SQL from the first shift.gg comment through the end of the SELECT statement. Run the whole statement once. It uses the fictional Meridian defense rounds and creates no tables.
4. In **shift.gg Demo**, use Utility with Meridian, Defense, Vesper and Tripwire selected. Compare the automatic area with the results below. The latest game never chooses the centre. Switch to Operator to compare inventory coverage.

| Games | Inside area / located | Inside | Operator / known | Unknown inventory |
| --- | ---: | ---: | ---: | ---: |
| Earlier | 21 / 30 | 70% | 10 / 31 | 2 |
| Latest | 3 / 10 | 30% | 4 / 11 | 0 |

Four of the 44 rounds have no matching cast. Keep those rounds in the inventory count. Never substitute a local match, copy private review output into the console or attach a licensed database. If the numbers differ, check the fictional label, filters and automatic area before changing the calculation.

## Use JetBrains AI on source only

1. Open a clean application clone in PyCharm, with no licensed checkout, local logs or private environment variables available to the agent. Sign in with the JetBrains account that holds AI Ultimate.
2. Under **Settings → Tools → AI Assistant → Project Settings**, select **Enable .aiignore**. Keep the supplied file. Turn off cloud code completion, next edit suggestions and third-party agents. These can ignore [file exclusions](https://www.jetbrains.com/help/ai-assistant/disable-ai-assistant.html). Keep [detailed code sharing](https://www.jetbrains.com/help/ai-assistant/how-we-handle-your-code-and-data.html) off.
3. Use [Junie](https://junie.jetbrains.com/docs/junie-ide-plugin.html) in **Ask** mode on application source and fictional tests only. Leave Brave Mode off. Decline requests for commands, network access or external files. Reproduce any finding with a fictional test. Record only work you actually ran.
4. For a second review, use the [project instructions](AGENTS.md#review-the-fictional-example-in-junie-or-jetbrains-air) with [Junie](https://junie.jetbrains.com/docs/guidelines-and-memory.html#agents-md) or an agent in [JetBrains Air](https://www.jetbrains.com/help/air/project-instructions.html) that reads the root `AGENTS.md`. Confirm which instructions the agent loaded. Keep it read-only and restrict it to the named fictional cases. Run **shift.gg Review Checks** yourself in [WebStorm](#webstorm) to check the results. The command works independently of either agent.
5. Before using licensed inputs, close agent sessions. From the JetBrains AI widget choose **Disable AI Assistant → Disable for This Project**. Keep other agents and AI plugins off during the private review.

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

This downloads metadata and compressed VALORANT files. Leave them compressed. shift.gg reads the two indexes first and streams selected matches in memory.

## Verify and open the local review

```powershell
$env:STL_DATA_DIR = (Resolve-Path -LiteralPath $starter).Path
& $py -m scout.preflight
if ($LASTEXITCODE) { throw 'Resolve the local input warning before continuing.' }
& $py -m scout.serve
```

The preflight checks both indexes and the compressed headers for four reference pairs. It cannot verify account eligibility or every record. The launcher opens [the local picker](http://127.0.0.1:8765/). Confirm **Local data**, choose **Reference sample**, then **Load 4 matches**. Inspect **Team**, **Utility**, **Operator**, **Compare** and **Review brief**. Close the tab and stop the server with **Ctrl+C**.

**shift.gg Local** in PyCharm finds the default sibling automatically. Terminal environment variables apply only to that terminal and its child processes. For another path, use the terminal launcher above. If the presets are missing, create a [Python run configuration](https://www.jetbrains.com/help/pycharm/run-debug-configuration-python.html) targeting module `scout.serve`, working directory `$PROJECT_DIR$`, with `--demo` for the demo or no arguments for the local picker.

For the complete private reference check, run `& $py tools/verify.py --reference` in the same terminal. Use a local temporary folder outside both checkouts. The verifier runs the fictional suite first and enables the private tests after preflight. A data path alone leaves those tests disabled. The launcher and verifier require an absolute external path for local inputs. Clear the variable afterward with `Remove-Item Env:STL_DATA_DIR`. Do not send logs, screenshots or printed reports from local matches to GitHub, chat or CI. Stop licensed use when permission ends, including any earlier revocation.

## Before each commit or PR

1. Check the task against [the project rules](AGENTS.md). Keep records and secrets out of prompts.
2. Stage individual reviewed paths with `& $py -I tools/git_guard.py stage README.md`, replacing the example path. When paths change, update and stage `SOURCE_FILES.txt` too. Review `git diff --cached --name-only`, `git diff --cached --check` and `git diff --cached`. Run `& $py -I tools/git_guard.py staged --check-manifest`.
3. Before pushing or opening a PR, run `& $py -I tools/git_guard.py hooks` and `& $py -I tools/git_guard.py history --all`. Check the destination, outgoing changes, messages and PR attachments. Use fictional evidence only.
4. If organizer files, records, extracts or caches appear in history, **stop and alert the team before pushing**. A deletion commit leaves historical copies. Do not bypass a failed check.

This repository is the public entry under the [submission rules](https://cloud9.devpost.com/rules). Finish the [release review](#before-public-release) before making it public or publishing a release.

## Desktop app

shift.gg installs like any other app. It opens on the fictional example, needs no Python, Node.js or browser and makes no internet requests.

| System | Package | How to open |
| --- | --- | --- |
| Windows 10 or later, x64 | `shift.gg-1.1.0-win-x64.exe` | Run the installer. It needs no administrator account. The ZIP runs without installing. |
| macOS 13 or later, Apple silicon | `shift.gg-1.1.0-mac-arm64.dmg` | Open it and drag shift.gg to Applications |
| macOS 13 or later, Intel | `shift.gg-1.1.0-mac-x64.dmg` | Same |
| Ubuntu or Debian, x64 | `shift.gg-1.1.0-linux-amd64.deb` | `sudo apt install ./shift.gg-1.1.0-linux-amd64.deb` |
| Other Linux, x64 | `shift.gg-linux-x64.zip` | Extract `shift.gg-1.1.0-linux-x86_64.AppImage`, make it executable and run it. Some systems need FUSE 2. |

### The first time you open it

The packages have no publisher signature, so Windows and macOS warn about them. Continue only if the file came from the team.

- **Windows** may show **Windows protected your PC**. Choose **More info**, then **Run anyway**. If [Smart App Control](https://support.microsoft.com/windows/smart-app-control-faq-285ea03d-fa88-4d56-882e-6698afdb7003) is on, Windows can block the app with no way to allow just this one. School and company computers can block it too. Use another computer or the source build.
- **macOS** says Apple could not verify the app. Choose **Done**. Open **System Settings → Privacy & Security**, scroll down, choose **Open Anyway** and confirm. [Apple's steps](https://support.apple.com/en-au/102445) apply. This happens once.
- **Linux** shows no warning.

### Open match data

Only registered team members with their own copy of the organizer's data can use this. Judges and other coaches use the fictional example. The packages contain no match data.

Choose **File → Open match data…** and select the folder that contains `val` and `meta`. Pick the matches as usual. **File → Fictional example** goes back. The app asks before it discards marks or a note, and it forgets the folder when it closes.

The optional outline uses observations from both teams in the selected games. It estimates coverage only. Orientation is unverified and gaps can reflect missing observations. No game artwork is included.

Choose **Name this spot** to label an area for this review. The closest label within 8 m can describe a location. The 5 m evidence circle still uses its own centre. Names stay in browser memory and disappear when you reload, close the review or load another sample. Keep all local output private.

This access ends on February 3, 2027 at 23:00 UTC, the cutoff in [period.py](scout/period.py). After that the app explains that match data is closed. The fictional example keeps working.

While match data is open, a local service answers on `127.0.0.1`. Other programs on the same computer can reach it. It stops when you return to the example or close the window.

### Build the packages

Each system builds its own packages. Use Python 3.12 and Node.js 24 from a clean source checkout.

```sh
python -m pip install -r requirements-desktop.txt -r requirements-dev.txt
npm --prefix web ci
npm --prefix web run build
npm --prefix desktop ci
python -m tools.desktop
```

The packages appear in `build/desktop/packages`, outside Git. Pass the path of an installed or unpacked executable to `python -m tools.desktop_smoke` to check it. The check opens the main views, tries a wrong folder, imports generated matches and returns to the example. On Linux without a display, put `xvfb-run -a` in front.

The **Desktop packages** workflow does the same on Windows, both Mac types and Linux when the packaging changes. Run it by hand for any other release candidate, because ordinary page edits do not start it. Its downloads last 14 days and need a GitHub sign-in. Judges use the assets of a release. It publishes nothing.

### Before sharing the packages

1. Run the workflow on the exact commit and check that all four jobs passed.
2. Open each package on a real computer. Automated checks do not cover security warnings or printing to paper.
3. Decide on signing. Windows needs a code signing certificate. macOS needs an Apple Developer account for [signing and notarization](https://developer.apple.com/developer-id/).
4. Finish [the release review](#before-public-release) and get approval before sharing a download.

## Browser demo

The [published browser demo](https://kanechiii.github.io/shift.gg/) uses a separately prepared fictional build. Merging to `main` leaves that deployment unchanged. Nobody has to install anything. It has no import, holds no match data and cannot send or request anything. Marks, notes, discussion cues and review progress clear when the page reloads or the tab closes.

To check it first, build the page and prepare the hosted copy. This publishes nothing.

```sh
npm --prefix web run build
python -m tools.web_demo
```

Open `build/site/index.html` in a browser. Confirm **Fictional data**, then follow the [Category 1 walkthrough](README.md#category-1-walkthrough). Compare the radius table with **shift.gg Review Lab**. Ensure that the six changed rounds open at 3 m. In the brief, confirm a discussion cue stays off the printout and the coach note appears. The [hosted page checks](web/tests/web-demo.spec.ts) also exercise the offline page at two widths.

After [the release review](#before-public-release) and explicit publication approval, update GitHub Pages as follows.

1. In the repository on GitHub, open **Settings → Pages**. Under **Build and deployment**, set **Source** to **GitHub Actions**. This is needed once.
2. Open **Actions → Browser demo → Run workflow** on `main`. It runs every fictional check, then publishes. It never starts by itself.
3. Open the address shown on the finished run in a private window. Confirm **Fictional data** and try **Pair examples**. Check **Self-scout** and **Open playlist** to distinguish the new build from an earlier deployment.

Run the workflow again to update the page. To take it down, open **Settings → Pages** and choose **Unpublish site**. Keep it online until judging ends, on February 3, 2027 at 3:00 pm Pacific.

## Before public release

1. Have a second team member inspect a fresh source-only copy of the reviewed commit against `SOURCE_FILES.txt`. Check the artwork, fictional fixture, licenses, history and generated HTML. Record the commit and reviewer privately. Keep reports, local data, credentials and IDE state out of the repository. The development history becomes public with it.
2. Confirm ownership and permissions for the [generated cover and workflow evidence](AI_SHOWCASE.md). The pinned cover was unchanged and had no visible official marks. The hash verifies the file identity only. Confirm JetBrains entitlement, actual tool use and [AI data settings](https://www.jetbrains.com/help/ai-assistant/how-we-handle-your-code-and-data.html) separately.
3. Confirm team eligibility, registration and the authorized representative. Resolve [Riot registration and audit](https://developer.riotgames.com/policies/general) and [VALORANT policy](https://developer.riotgames.com/docs/valorant) questions before distribution. Retain completed team review only. Recheck the [organizer license](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/LICENSE.md) before any private use.
4. Obtain explicit release approval. Use the [current submission rules](https://cloud9.devpost.com/rules) to check the public repository, visible open-source license, free judge access, working demo or build, English description and methodology, JetBrains evidence and public YouTube demonstration. Include a direct link to the workflow story for the bonus prize. Keep the public demo fictional.

## JetBrains tool record

For the [shared JetBrains workflow](#share-the-fictional-case-across-jetbrains-ides), the generated SQLite query returned the same two rows in Python and Xerial SQLite JDBC 3.55.0.0 with writes disabled. Neither session created tables. The earlier area contained 21 of 30 casts and the latest contained 3 of 10. Two unknown inventories stayed out of the known inventory count.

### Checking the coaching example

The [Review Lab](tools/review_lab.py) reproduced 21/30 and 3/10 at four, five and six metres. At three metres it found 17/30 and 1/10 with the same centre. After all ten latest locations were withheld, both SQLite and the JDBC driver returned a null latest percentage and four Operator rounds out of eleven. A separate offline Chromium check with the same ten positions masked showed a dash, 0/11 reliable rounds and no pairing shortcut. The eleventh round had no recorded cast. All inputs were fictional.

The generated notebook passed format validation and ran at all four radii with an in-process Jupyter kernel. The sandbox blocked a separate kernel connection. Five fresh offline Chromium sessions reproduced the manual brief in one action with no HTTP requests. No timing claim is based on those action counts.

PyCharm Community 2022.3.3 inspected an isolated source copy. Its unbound-variable warning led to a failing input-error test. After the file-exists handler moved to the notebook writer, the regression passed and reinspection cleared that warning. Spelling, an existing XML alias and a redundant regular-expression escape remain. The IDE also warned about its package index and optional Zstandard skeleton.

The [Qodana tests](tests/test_qodana.py) simulate Docker to check isolation, report validation, restricted output and cleanup. For a live result, open the Qodana job on the specific PR revision. The WebStorm commands and the SQLite driver checks can run without the IDEs. They verify the workflow independently of any interactive session.

### Other development checks

The commands read from the WebStorm presets built the page and passed 104 tests with the Python interpreter configured. The private reference file was excluded. A fresh checkout using Windows line endings reproduced the same Git tree and worksheet. These checks ran on Linux.

The Linux run used Python 3.12, Node.js 24 and Chromium 158. An earlier PyCharm inspection also cleared the verifier control-flow warning after a separate fix for abbreviated private-check arguments. Dependency installation and compressed-stream tests succeeded separately.

```sh
"$PYCHARM_HOME/bin/format.sh" -allowDefaults -r -m '*.py' "$PWD/scout" "$PWD/tests" "$PWD/tools"
"$PYCHARM_HOME/bin/inspect.sh" "$PWD" "$PWD/tools/shift.gg.xml" "$PWD/../inspection-results" -d "$PWD/scout" -v2
```

We tested the exclusion patterns with Git and the verification preset through its Python module. We reproduced Junie’s follow-up findings with fictional tests before fixing them. They covered per-game warnings, distance labels, incomplete evidence links and draft recovery after multiple filter changes. Subscription activation and IDE plugin enforcement remain unverified.

Additional offline Chromium checks at 320 and 390 px verified keyboard navigation, zoom counts and the accessibility tree. The A4 consistency brief kept the practice examples, two marks, a short note and the disclaimer on one page.

## Still to check

- Operator carriers, elimination positions and weapons are tested on generated files only. An authorized teammate must run `tools/verify.py --reference` once. Separate private checks cover those events and map outlines. Each reports only pass or fail.
- Partial snapshots leave inventory unknown in the fictional test. Coverage on licensed feeds remains unverified for this revision.
- Interactive PyCharm startup on Windows, physical phones, screen readers, Firefox and Safari still need hands-on checks.
- Give a teammate the standalone fictional build and ask them to find a change in Meridian defense without guidance. Have them explain the counterexample, unknown inventory and small sample, then print a brief with two marked rounds and a note. Record the build, device, browser and any step that required help.
