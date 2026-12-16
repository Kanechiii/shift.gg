# Roundnote verification

**366 fictional checks passed.** The two optional private checks were skipped for this revision.

| Scope | Passed | What the checks cover |
| --- | ---: | --- |
| Python | 249 | 96 importer, catalog and server checks, 83 Git checks, 48 prompt checks, 10 input checks and 12 setup checks. |
| TypeScript | 50 | Team totals, game identity, rounded range boundaries, pooled rates, medians, evidence links, stable game labels across filters and possession groups. |
| Chromium | 67 | Four views at 12 widths from 320 to 1440 px. Offline art, three fictional maps, scale, keyboard navigation and live cast counts at maximum zoom, accessible period counts, five questions, draft recovery and fictional A4 briefs after match filtering. |
| Local reference | Skipped | Reconcile results, timing, possession and coverage for completed games. Check the picker, grid, both periods, review questions, marked rounds, private print view and loopback requests. |

## Repeat locally

Follow [Setup](SETUP.md), then run `python tools/verify.py` with the virtual environment active. This excludes local inputs even if the terminal has a data path. It runs the Python, TypeScript, build, launcher and browser checks. Git checks run when the project has its own repository. For the authorized reference only, set an absolute external `STL_DATA_DIR` and run `python tools/verify.py --reference`. Private test output is suppressed. Never upload local diagnostics.

In temporary repositories, clean commits passed and forced data additions failed. The tests also caught disguised records, deleted files in history, embedded settings and non-private destinations. Privacy tests use simulated GitHub responses. The hosted workflow checks full history and hook permissions, installs dependencies, builds and runs fictional tests. Review every diff before sending changes. Hosted checks run after a push.

## Tool record

The Linux run used Python 3.12, Node.js 24, Chromium 158 and PyCharm Community 2022.3.3. We ran PyCharm’s command-line tools on source only. Reinspection cleared the verifier control-flow warning. Remaining suggestions concern spelling, test doubles, XML aliases and regular expressions. The IDE also warned about a package catalog refresh and the optional Zstandard CFFI skeleton. Dependency installation and compressed-stream tests succeeded separately.

```sh
"$PYCHARM_HOME/bin/format.sh" -allowDefaults -r -m '*.py' "$PWD/scout" "$PWD/tests" "$PWD/tools"
"$PYCHARM_HOME/bin/inspect.sh" "$PWD" "$PWD/tools/roundnote.xml" "$PWD/../inspection-results" -d "$PWD/scout" -v2
```

The advisory checker covers fictional reviews and flags requests for private inputs. We tested the exclusion patterns with Git and the verification preset through its Python module. The project owner supplied Junie’s read-only findings. We reproduced all five. Subscription activation and IDE plugin enforcement remain unverified.

## Still open

- Partial snapshots leave inventory unknown in the fictional test. Coverage on licensed feeds remains unverified for this revision.
- Native Windows, interactive PyCharm startup, physical phones, Firefox and Safari remain unverified.
- Have a teammate explain the outlier, unknown inventory and small sample, then print a brief independently.
- Before any release, review eligibility, active data access, asset rights, Riot policies, open-source license visibility, judge access and the [submission checklist](https://cloud9.devpost.com/rules). Keep the repository private until release approval. The submission requires a public repository and a direct link to the workflow story.
