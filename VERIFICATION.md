# Roundnote verification

**326 checks passed with fictional inputs. Two additional checks passed using a separate authorized four-series sample.** The optional tests are skipped in the default run and run separately with `--reference`.

| Scope | Passed | What the checks cover |
| --- | ---: | --- |
| Python | 244 | 93 importer, catalog and server checks, 81 Git checks, 48 prompt checks, 10 input checks and 12 setup checks. |
| TypeScript | 33 | Team totals, game identity, earlier ranges, pooled rates, medians, evidence links, uncertain chronology and possession groups. |
| Chromium | 49 | Four views at 12 widths from 320 to 1440 px. Offline art, three fictional maps, scale, period filters, five questions, notes and a one-page fictional A4 brief. |
| Local reference | 2 | Reconcile results, timing, possession and coverage for completed games. Check the picker, grid, both periods, review questions, marked rounds, private print view and loopback requests. |

## Repeat locally

Follow [Setup](SETUP.md), then run `python tools/verify.py` with the virtual environment active. This excludes local inputs even if the terminal has a data path. It runs the Python, TypeScript, build, launcher and browser checks. Git checks run when the project has its own repository. For the authorized reference only, set an absolute external `STL_DATA_DIR` and run `python tools/verify.py --reference`. Private test output is suppressed. Never upload local diagnostics.

In temporary repositories, clean commits passed and forced data additions failed. The tests also caught disguised records, deleted files in history, embedded settings and non-private destinations. Privacy tests use simulated GitHub responses. The hosted workflow checks full history and hook permissions, installs dependencies, builds and runs fictional tests. Review every diff before sending changes. Hosted checks run after a push.

## Tool record

The Linux run used Python 3.12, Node.js 24, Chromium 158 and PyCharm Community 2022.3.3. We ran PyCharm’s command-line tools on source only. Reinspection cleared the verifier control-flow warning. Remaining suggestions concern spelling, test doubles, XML aliases and regular expressions. The IDE also warned about a package catalog refresh and the optional Zstandard CFFI skeleton. Dependency installation and compressed-stream tests succeeded separately.

```sh
"$PYCHARM_HOME/bin/format.sh" -allowDefaults -r -m '*.py' "$PWD/scout" "$PWD/tests" "$PWD/tools"
"$PYCHARM_HOME/bin/inspect.sh" "$PWD" "$PWD/tools/roundnote.xml" "$PWD/../inspection-results" -d "$PWD/scout" -v2
```

The [Junie prompt](prompts/jetbrains-review.md) passed the advisory checker. We tested the exclusion patterns with Git and the verification preset through its Python module. We did not run an authenticated Junie session, inspect a subscription or test AI plugin enforcement.

## Still open

- Native Windows, interactive PyCharm startup, physical phones, Firefox and Safari remain unverified.
- Have a teammate explain the outlier, unknown inventory and small sample, then print a brief independently.
- Before any release, review eligibility, active data access, asset rights, Riot policies, open-source license visibility, judge access and the [submission checklist](https://cloud9.devpost.com/rules). Keep the repository private until release approval. The submission requires a public repository and a direct link to the workflow story.
