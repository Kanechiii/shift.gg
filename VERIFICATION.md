# shift.gg verification

## Review workspace

The fictional suite checks the shift.gg package name, all eight JetBrains presets and the profile manifest. It rejects an incompatible page before serving a local review. In Chromium it checks sidebar and keyboard navigation, game and date charts, animated and reduced motion, text opacity at the start of a transition and map visibility at 390 × 844. It also checks that Jump to preserves marked rounds and filters when moving to evidence, stays closed over the sample picker and works on a short touch screen.

Rebuild the page and reinstall the Git hooks when switching to this branch. See [Setup](SETUP.md#check-the-project).

### Offline lineups

The demo pairs 220 synthetic rounds across ten games. Each team sees 220 rounds. In Utility, switch from Lumi to Roan. The view changes from Aster GC on defense to Phoenix GC on attack. Both selections cover the same 44 Meridian rounds. Choose a different map, return to Meridian, then select Lumi again. The original 3/10 latest result should return. Check that the local review shows only the lineup from the chosen game and uses the metric grid without fictional landmarks.

The Python fixture test checks both rosters and regenerates the supplement in memory. The browser suite switches through ten assignments, checks period counts and exercises hover, keyboard focus, zoom, panning, exact coordinates and responsive reflow. The launcher checks a stamp covering the fictional rosters, portraits, terrain, skill guide and event examples.

In Meridian defense, open the map name for the Observatory view and the agent portrait for four skills. Changing the skill description should leave coverage unchanged. With Lumi selected, focus the first cast. Its preview shows Vesper eliminating Ember at 42.8 seconds in round 1. Arrow Right moves to a round without a shot. Verify that the rifle and elimination disappear. Expand both lineups, choose Roan and check that the banner now highlights Phoenix GC. Local review must omit the scripted events, fictional guide, team crests and terrain.

### Motion and layout checks

With a fresh fictional build, run the Playwright checks from the project root.

```powershell
npm.cmd --prefix web run build
npm.cmd --prefix web run e2e -- tests/rendering.spec.ts tests/tactical.spec.ts
npm.cmd --prefix web run e2e -- tests/rendering.spec.ts -g "frame cadence" --repeat-each=3
```

Each timing run samples the first 500 ms after each of 14 view and period changes at 390 × 844 and 1440 × 940. The report includes the average rate, 95th percentile frame interval and count over 25 ms. Compare runs on the same idle machine. Browser frame callbacks approximate cadence. They cannot confirm that every frame reached a physical display.

The suite checks that timed animations settle, selection stays consistent, dialogs hold the reading position and map controls never cover a visible point at the tested zoom levels. Frame timing is diagnostic because runner load and refresh rates vary. For a device check, try switching views and periods repeatedly, then use the keyboard to inspect a zoomed point, open the brief and return to the same place.

### Design audit checks

`web/tests/design.spec.ts` holds twelve checks from an audit of the redesigned dashboard. They failed on `a0bf418` before the fixes. They cover the disclaimer in every view, reduced motion including scripted effects, all twelve questions within three decks at five widths, named round lists, focus after a zoom limit, phone target heights, folded phone sections, the finding above the map, the meaning of coral, the reload warning and the marked count in forced colors.

```powershell
npm.cmd --prefix web run e2e -- tests/design.spec.ts
```

These checks ran in Chromium only. Try a real phone, a screen reader, Firefox and Safari before release.

### Round and question card checks

`web/tests/rounds.spec.ts` checks that game cards follow the other filters, sorting keeps marks, the round preview matches the main map and flashcards turn with a keyboard. One check delays every animation frame and confirms that focus stays on the evidence button. It also covers the phone sheet and sideways swipes in emulated Chromium. `web/src/rounds.test.ts` checks ordering, whole-game pages and the question decks.

```powershell
npm.cmd --prefix web run e2e -- tests/rounds.spec.ts
```

## Previous baseline

**655 fictional checks passed on Linux at `b721e0b`.** The same revision passed 457 Python checks on Windows. The two optional private checks were skipped.

| Scope | Passed | What the checks cover |
| --- | ---: | --- |
| Python | 457 | 250 importer, catalog and server checks, 90 Git checks, 48 prompt checks, 12 input checks, 19 setup checks, 5 benchmark checks and 33 JetBrains workflow checks. |
| TypeScript | 94 | Catalog and review validation, round identities, team totals, stable game labels, the five-metre radius, rounded ranges, one-cast sensitivity, timing, counterexamples, coverage gaps, ranked pairs and loadout groups. |
| Chromium | 104 | Four views at 12 widths from 320 to 1440 px. Offline art, keyboard navigation, chart labels, picker recovery, evidence links and all twelve questions on A4 with two marked rounds and a short note. |
| Local reference | Skipped | Reconcile results, timing, possession and coverage for completed games. Check the picker, grid, both periods, review questions, marked rounds, private print view and loopback requests. |

## Repeat locally

Follow [Setup](SETUP.md), then run `python tools/verify.py` with the virtual environment active. This excludes local inputs even if the terminal has a data path. It runs the Python, TypeScript, build, launcher and browser checks. Git checks run when the project has its own repository. For the authorized reference only, set an absolute external `STL_DATA_DIR` and run `python tools/verify.py --reference`. Private test output is suppressed. Never upload local diagnostics.

In temporary repositories, clean commits passed and forced data additions failed. The tests also caught disguised records, deleted files in history, embedded settings and destinations that are neither private nor the published project. Privacy tests use simulated GitHub responses. The hosted workflow checks full history and hook permissions, installs dependencies, builds and runs fictional tests. Review every diff before sending changes. Hosted checks run after a push.

## Browser integration

The fictional verifier starts the Python picker on a fresh loopback port. It generates eight matches in a temporary directory and deliberately removes one input. At 390 px, the browser marks a round, saves a note and tries to add the missing match. The service returns 422. Escape restores the draft and keyboard focus to **Change sample**. After the test restores the input, selecting all eight matches clears the old draft and shows 104 wins in 192 rounds. The test selects one of eight lineups and checks the opposing agent’s profile and coordinates for the same 12 rounds. Selecting an agent with no recorded utility clears the markers. Returning to the sample restores 96 attack rounds. The test filters to the latest 12, marks one and checks the private label in print view.

The test allows only the page, catalog and selection requests. It checks for browser errors, cookies and web storage. The test server accepts no arguments and stops when its input pipe closes. The browser test skips without the verifier's Python interpreter or after the local service cutoff.

On Linux, Playwright also passed 98 tests each in Firefox and WebKit. The six tests that generate PDF files ran in Chromium only. A separate axe-core 4.14.1 scan found no violations in the four offline views and the brief dialog at 390 and 1440 px using WCAG A and AA rules through 2.2. Hands-on checks remain open below.

### Reading the dashboard

Open the demo with a dark system preference and check that the dashboard still starts in light mode. Hover or focus a team total, then press Escape. Open a round result and confirm that its checkbox stays unchanged. On a phone, tap a portrait once to inspect the cast and again to place a manual area. Restore the automatic area before comparing periods.

## Coaching checks

The fictional Meridian case links nine earlier exceptions and three latest repeats. The 320 px browser test opens those rounds after changing filters. A separate test checks the order of six suggested rounds and clears the suggestions after manual placement.

In additional local checks, the time ranking agreed with an exhaustive search across 1,500 generated cases. Reversing the input order preserved the answers and evidence for 516 filter combinations. With eight generated games on loopback, Chromium at 390 and 1440 px opened 31 counterexamples and three ranked pairs. Removing one reliable origin withheld practice and linked to the affected round. No external requests were observed.

## Backend checks

Run `python -m pytest -q tests/test_server.py` to repeat the fictional server checks. They cover conflicting observations, 100 rejected requests followed by a valid selection, late and incomplete bodies, idle connections, interrupted responses, concurrent selections and three starts on the same loopback port. A second launch on a busy port must stop with a message naming the port. Two checks pause the server after an import error reaches the client. An immediate retry succeeds for both invalid inputs and unexpected failures. The picker accepts up to 4096 bytes per selection. For early rejections it sends the status first, then discards at most 64 KiB of incoming socket data for up to half a second.

The full verifier supplies its Python interpreter to the TypeScript suite. One test generates eight fictional 13–11 games in a temporary directory, imports them and validates the encoded review against the shared schema. The dashboard calculations recover 104 wins in 192 rounds, 96 attacking casts and 12 latest-game hits. Moving one cast would change the comparison, so the automatic review shortcut stays unavailable. Standalone web tests skip this check without `SCOUT_PYTHON`.

In a separate Linux check, Codex started the command-line server with eight generated matches, reproduced a failed import in Chromium by truncating a fictional file, restored the file and retried successfully. Canceling a change returned to the review. The browser made no external requests. The server stopped cleanly on each of three interrupts. Check the Windows backend job for results on that platform.

Codex reproduced incomplete responses, conflicting game identities and truncated compressed files using fictional inputs. A separate Chromium run at 390 and 1440 px exercised the Python picker, a failed import, a successful retry and draft recovery after canceling a failed change. All requests stayed on loopback.

The importer allows up to 16 MiB per decompressed event envelope when its opening brace falls within the first MiB. Ability supplements retain their 1 MiB limit. These are internal byte limits. The private reference check must confirm that the selected inputs fit. Generated tests compare both teams before and after expanding full snapshots, split a multibyte character across compressed frames at the limit and check rejection before JSON decoding one byte over the limit. Fictional regressions cover malformed games, missing freeze snapshots, oversized lines and a one-line benchmark exit at the access cutoff.

## Fictional performance checks

Run `python -m tools.profile_backend` with development dependencies installed. It generates eight temporary matches, ignores local data settings and accepts no arguments. The Windows backend job runs it during the access period. It reports medians over nine warm runs. The two schema timings compare standard Draft 7 with the prepared validators on the same payload, outside the timed response. The response includes schema and consistency checks plus JSON encoding.

In a separate Linux comparison against `72a85c3`, both versions processed the same fictional inputs in alternating order. Each batch had four warmups and 41 timed runs per version. Times below are medians in milliseconds. The total runs from the start of the import through the encoded response.

| Matches | Rounds | Response before | Response after | Total before | Total after |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 24 | 3.16 | 1.49 | 5.03 | 3.39 |
| 4 | 96 | 12.46 | 5.76 | 18.97 | 12.24 |
| 8 | 192 | 24.98 | 11.65 | 37.95 | 24.46 |

For eight matches, the 95th percentile total fell from 41.53 to 26.29 ms. All 255 nonempty selections produced byte-identical responses. In another check, the prepared and standard validators agreed on 4,500 generated inputs across eight threads, including 2,885 rejections. Only the schema rules are reused. Each review is validated again.

Separate runs measured peak traced Python allocations of 0.180 MiB during decompression and 0.477 MiB for the full eight-match operation. After 100 additional imports and garbage collection, live allocations rose by about 11 KiB. Weak references confirmed the release of every review. The command reports a shorter ten-import delta that can vary with interpreter allocations. These measurements exclude native memory, fixture generation and browser rendering. Performance with licensed inputs remains unknown.

## Privacy and release review

This repository is meant to be public for judging. The following checks use synthetic fixtures or application source. They do not establish eligibility or grant publication rights.

| Check | Evidence |
| --- | --- |
| Source | The verifier compares the staged manifest with every indexed path and scans reachable history, including deleted files. Separate tests reject duplicate and missing entries, extra source, disguised exports and changed hook permissions. |
| Browser | At 390 and 1440 px, an eight-match fictional review used only the loopback page, catalog and selection endpoints. Chromium recorded no cookies, web storage, IndexedDB databases or Cache Storage entries. A direct browser visit to the catalog returned an empty 403. Other local processes can still reach the service. |
| Test isolation | A data path alone left both private tests skipped. A simulated local launcher failure started no separate preview server and left no Playwright diagnostic files. Private test output is discarded. The verifier keeps temporary browser output outside both checkouts. |
| Offline build | A temporary build ignored a fictional file in the public folder and a marker in a local environment file. The standalone build contains one HTML file. Chromium checked the full Riot disclaimer on screen and on paper. |
| Licenses | The standalone build includes the project license and the notices for React, React DOM, Scheduler, Lucide and Inter. The browser suite checks locked runtime versions and installed license text. The original code and fictional fixtures use MIT. The organizer materials remain separate. |

On 18 December 2026, `npm audit` covered 112 packages and `pip-audit` checked 13 installed Python distributions, including pip. Neither reported a known advisory. Repeat both checks against the versions used for release. Repository alert panels were unavailable during this review.

### Desktop packages

On 25 December 2026 the Linux packages were built and checked on Ubuntu 24.04 with a virtual display. The installed `.deb` and the unpacked AppImage each opened four views, explained a wrong folder, kept marks when a switch was canceled, imported generated matches and stopped the local service afterwards. With the clock moved past the cutoff, the packaged service refused match data. See [Desktop packages](docs/desktop.md) for the other systems and what still needs a real computer.

### Before public release

1. Have a second team member inspect a fresh source-only copy of the reviewed commit against `SOURCE_FILES.txt`. Check the artwork, fictional fixture, licenses, history and generated HTML. Record the commit and reviewer privately. Keep reports, local data, credentials and IDE state out of the repository. The development history becomes public with it.
2. Confirm ownership and permissions for the [generated cover and workflow evidence](AI_SHOWCASE.md). The pinned cover was unchanged and had no visible official marks. The hash verifies the file identity only. Confirm JetBrains entitlement, actual tool use and [AI data settings](https://www.jetbrains.com/help/ai-assistant/how-we-handle-your-code-and-data.html) separately.
3. Confirm team eligibility, registration and the authorized representative. Resolve [Riot registration and audit](https://developer.riotgames.com/policies/general) and [VALORANT policy](https://developer.riotgames.com/docs/valorant) questions before distribution. Retain completed team review only. Recheck the [organizer license](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/LICENSE.md) before any private use.
4. Obtain explicit release approval. Use the [current submission rules](https://cloud9.devpost.com/rules) to check the public repository, visible open-source license, free judge access, working demo or build, English description and methodology, JetBrains evidence and public YouTube demonstration. Include a direct link to the workflow story for the bonus prize. Keep the public demo fictional.

## Tool record

For the [shared JetBrains workflow](SETUP.md#share-the-fictional-case-across-jetbrains-ides), the generated SQLite query returned the same two rows in Python and Xerial SQLite JDBC 3.55.0.0 with writes disabled. Neither session created tables. The earlier area contained 21 of 30 casts and the latest contained 3 of 10. Two unknown inventories stayed out of the known inventory count.

### Checking the coaching example

The [Review Lab](tools/review_lab.py) reproduced 21/30 and 3/10 at four, five and six metres. At three metres it found 17/30 and 1/10 with the same centre. After all ten latest locations were withheld, both SQLite and the JDBC driver returned a null latest percentage and four Operator rounds out of eleven. A separate offline Chromium check with the same ten positions masked showed a dash, 0/11 reliable rounds and no pairing shortcut. The eleventh round had no recorded cast. All inputs were fictional.

The generated notebook passed format validation and ran at all four radii with an in-process Jupyter kernel. The sandbox blocked a separate kernel connection. Five fresh offline Chromium sessions reproduced the manual brief in one action with no HTTP requests. No timing claim is based on those action counts.

PyCharm Community 2022.3.3 inspected an isolated source copy. Its unbound-variable warning led to a failing input-error test. After the file-exists handler moved to the notebook writer, the regression passed and reinspection cleared that warning. Spelling, an existing XML alias and a redundant regular-expression escape remain. The IDE also warned about its package index and optional Zstandard skeleton.

The Qodana tests simulate a local Docker invocation. They check the mounted file set, no container network, report validation, restricted console output and cleanup. No Docker engine was available for a live scan. Leave the scan unverified until the team runs it locally. Windows line endings were tested on Linux. The interactive PyCharm and DataGrip sessions still need verification on the team's machines.

### Other development checks

The commands read from the WebStorm presets built the page and passed 92 standalone tests. One Python integration test skipped without its interpreter and passed with it. The private reference file was excluded in both runs. A fresh checkout using Windows line endings reproduced the same Git tree and worksheet. These checks ran on Linux.

The Linux run used Python 3.12, Node.js 24 and Chromium 158. An earlier PyCharm inspection also cleared the verifier control-flow warning after a separate fix for abbreviated private-check arguments. Dependency installation and compressed-stream tests succeeded separately.

```sh
"$PYCHARM_HOME/bin/format.sh" -allowDefaults -r -m '*.py' "$PWD/scout" "$PWD/tests" "$PWD/tools"
"$PYCHARM_HOME/bin/inspect.sh" "$PWD" "$PWD/tools/shift.gg.xml" "$PWD/../inspection-results" -d "$PWD/scout" -v2
```

The advisory checker covers fictional reviews and flags requests for private inputs. We tested the exclusion patterns with Git and the verification preset through its Python module. We reproduced Junie’s follow-up findings with fictional tests before fixing them. They covered per-game warnings, distance labels, incomplete evidence links and draft recovery after multiple filter changes. Subscription activation and IDE plugin enforcement remain unverified.

Additional offline Chromium checks at 320 and 390 px verified keyboard navigation, zoom counts and the accessibility tree. The A4 consistency brief kept the practice examples, two marks, a short note and the disclaimer on one page.

## Still open

- Partial snapshots leave inventory unknown in the fictional test. Coverage on licensed feeds remains unverified for this revision.
- Interactive PyCharm startup on Windows, physical phones, screen readers, Firefox and Safari still need hands-on checks.
- Give a teammate the standalone fictional build and ask them to find a change in Meridian defense without guidance. Have them explain the counterexample, unknown inventory and small sample, then print a brief with two marked rounds and a note. Record the build, device, browser and any step that required help.
