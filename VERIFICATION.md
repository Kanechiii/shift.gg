# Roundnote verification

**574 fictional checks passed on Linux.** The two optional private checks were skipped for this revision.

| Scope | Passed | What the checks cover |
| --- | ---: | --- |
| Python | 390 | 231 importer, catalog and server checks, 83 Git checks, 48 prompt checks, 10 input checks, 13 setup checks and 5 benchmark checks. |
| TypeScript | 87 | Team totals, stable game labels, the five-metre radius, rounded ranges, one-cast sensitivity, timing, counterexamples, coverage gaps, cross-match comparisons, ranked pairs and loadout groups. |
| Chromium | 97 | Four views at 12 widths from 320 to 1440 px. Offline art, three fictional maps, keyboard navigation, dialog actions, zoom counts, period filters, evidence links, draft recovery and all twelve questions on A4 with two marked rounds and a short note. |
| Local reference | Skipped | Reconcile results, timing, possession and coverage for completed games. Check the picker, grid, both periods, review questions, marked rounds, private print view and loopback requests. |

## Repeat locally

Follow [Setup](SETUP.md), then run `python tools/verify.py` with the virtual environment active. This excludes local inputs even if the terminal has a data path. It runs the Python, TypeScript, build, launcher and browser checks. Git checks run when the project has its own repository. For the authorized reference only, set an absolute external `STL_DATA_DIR` and run `python tools/verify.py --reference`. Private test output is suppressed. Never upload local diagnostics.

In temporary repositories, clean commits passed and forced data additions failed. The tests also caught disguised records, deleted files in history, embedded settings and non-private destinations. Privacy tests use simulated GitHub responses. The hosted workflow checks full history and hook permissions, installs dependencies, builds and runs fictional tests. Review every diff before sending changes. Hosted checks run after a push.

## Coaching checks

The fictional Meridian case links nine earlier exceptions and three latest repeats. The 320 px browser test opens those rounds after changing filters. A separate test checks the order of six suggested rounds and clears the suggestions after manual placement.

In additional local checks, the time ranking agreed with an exhaustive search across 1,500 generated cases. Reversing the input order preserved the answers and evidence for 516 filter combinations. With eight generated games on loopback, Chromium at 390 and 1440 px opened 31 counterexamples and three ranked pairs. Removing one reliable origin withheld practice and linked to the affected round. No external requests were observed.

## Backend checks

Run `python -m pytest -q tests/test_server.py` to repeat 70 fictional server checks. They cover conflicting observations, 100 rejected requests followed by a valid selection, late and incomplete bodies, idle connections, interrupted responses, concurrent selections and three starts on the same loopback port. The picker accepts up to 4096 bytes per selection. For early rejections it sends the status first, then discards at most 64 KiB of incoming socket data for up to half a second.

The full verifier supplies its Python interpreter to the TypeScript suite. One test generates eight fictional 13–11 games in a temporary directory, imports them and validates the encoded review against the shared schema. The dashboard calculations recover 104 wins in 192 rounds, 96 attacking casts and 12 latest-game hits. Moving one cast would change the comparison, so the automatic review shortcut stays unavailable. Standalone web tests skip this check without `SCOUT_PYTHON`.

In a separate Linux check, Codex started the command-line server with eight generated matches, reproduced a failed import in Chromium by truncating a fictional file, restored the file and retried successfully. Canceling a change returned to the review. The browser made no external requests. The server stopped cleanly on each of three interrupts. Check the Windows backend job for results on that platform.

Codex reproduced incomplete responses, conflicting game identities and truncated compressed files using fictional inputs. A separate Chromium run at 390 and 1440 px exercised the Python picker, a failed import, a successful retry and draft recovery after canceling a failed change. All requests stayed on loopback.

The importer limits each decompressed line to 1 MiB and retains only fields required to match and locate a cast. This internal limit has not been checked against licensed snapshots. Fictional regressions cover malformed games, missing freeze snapshots, oversized lines and a one-line benchmark exit at the access cutoff.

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

## Tool record

The Linux run used Python 3.12, Node.js 24 and Chromium 158. Earlier source checks used PyCharm Community 2022.3.3 command-line tools. Reinspection cleared the verifier control-flow warning. Remaining suggestions concern spelling, test doubles, XML aliases and regular expressions. The IDE also warned about a package catalog refresh and the optional Zstandard CFFI skeleton. Dependency installation and compressed-stream tests succeeded separately.

```sh
"$PYCHARM_HOME/bin/format.sh" -allowDefaults -r -m '*.py' "$PWD/scout" "$PWD/tests" "$PWD/tools"
"$PYCHARM_HOME/bin/inspect.sh" "$PWD" "$PWD/tools/roundnote.xml" "$PWD/../inspection-results" -d "$PWD/scout" -v2
```

The advisory checker covers fictional reviews and flags requests for private inputs. We tested the exclusion patterns with Git and the verification preset through its Python module. We reproduced Junie’s follow-up findings with fictional tests before fixing them. They covered per-game warnings, distance labels, incomplete evidence links and draft recovery after multiple filter changes. Subscription activation and IDE plugin enforcement remain unverified.

Additional offline Chromium checks at 320 and 390 px verified keyboard navigation, zoom counts and the accessibility tree. The A4 consistency brief kept the practice examples, two marks, a short note and the disclaimer on one page.

## Still open

- Partial snapshots leave inventory unknown in the fictional test. Coverage on licensed feeds remains unverified for this revision.
- Interactive PyCharm startup on Windows, physical phones, screen readers, Firefox and Safari still need hands-on checks.
- Have a teammate explain the outlier, unknown inventory and small sample, then print a brief independently.
- Before any release, review eligibility, active data access, asset rights, Riot policies, open-source license visibility, judge access and the [submission checklist](https://cloud9.devpost.com/rules). Keep the repository private until release approval. The submission requires a public repository and a direct link to the workflow story.
