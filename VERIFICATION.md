# Roundnote verification · December 15, 2026

**250 checks passed with fictional inputs. Two additional checks passed using a separate authorized four-series sample.** The optional tests are skipped in the default run and run separately with `--reference`.

| Scope | Passed | What the checks cover |
| --- | ---: | --- |
| Python | 216 | 79 importer, catalog and server checks, 79 Git checks, 39 prompt checks, 10 input checks and 9 setup checks. |
| TypeScript | 13 | Schema, five-metre area, coverage, held-out game, selection and comparison. |
| Chromium | 21 | Offline preview, 320–1440 px layouts, keyboard access, new sample and cancellation, one-click pairing, notes and print. |
| Local reference | 2 | Reconcile aggregate counts for completed games. Open the picker, inspect two contrasting rounds, test the print view and confirm requests stay on loopback. |

## Repeat locally

Follow [Setup](SETUP.md), then run `python tools/verify.py` with the virtual environment active. This excludes local inputs even if the terminal has a data path. It runs the Python, TypeScript, build, launcher and browser checks. Git checks run when the project has its own repository. For the authorized reference only, set an absolute external `STL_DATA_DIR` and run `python tools/verify.py --reference`. Private test output is suppressed. Never upload local diagnostics.

In temporary repositories, clean commits passed and forced data additions failed. The tests also caught disguised records, deleted files in history, embedded settings and non-private destinations. Privacy tests use simulated GitHub responses. The hosted workflow checks full history and hook permissions, installs dependencies, builds and runs fictional tests. Review every diff before sending changes. Hosted checks run after a push.

## Tool record

The Linux run used Python 3.12, Node.js 24, Chromium 158 and PyCharm Community 2022.3.3. We ran PyCharm’s command-line tools on source only. The final inspection of the Python application reported spelling suggestions for project and protocol terms. The IDE also warned about a package catalog refresh and the optional Zstandard CFFI skeleton. Dependency installation and compressed-stream tests succeeded separately.

```sh
"$PYCHARM_HOME/bin/format.sh" -allowDefaults -r -m '*.py' "$PWD/scout" "$PWD/tests" "$PWD/tools"
"$PYCHARM_HOME/bin/inspect.sh" "$PWD" "$PWD/tools/roundnote.xml" "$PWD/../inspection-results" -d "$PWD/scout" -v2
```

## Still open

- Native Windows, interactive PyCharm startup, physical phones, Firefox and Safari remain unverified.
- Have a teammate explain the outlier, unknown inventory and small sample, then print a brief independently.
- Before any release, review eligibility, active data access, asset rights, Riot policies, open-source license visibility, judge access and the [submission checklist](https://cloud9.devpost.com/rules). Keep the repository private until release approval. The submission requires a public repository and a direct link to the workflow story.
