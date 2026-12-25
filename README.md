<h1 align="center">
  <img src="desktop/icon.png" alt="" width="64" align="absmiddle">
  shift.gg
</h1>

<p align="center">
  <strong>See what a VALORANT team changed, open the rounds behind it and print a one-page brief.</strong>
</p>

<p align="center">
  <a href="https://cloud9.devpost.com/"><img alt="Cloud9 × JetBrains hackathon, Category 1" src="https://img.shields.io/badge/Cloud9_%C3%97_JetBrains-Category_1-0b5cd5"></a>
  <a href="https://github.com/Kanechiii/shift.gg/actions/workflows/guard.yml"><img alt="Source guard status" src="https://github.com/Kanechiii/shift.gg/actions/workflows/guard.yml/badge.svg?branch=main"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/License-MIT-1a7f4e"></a>
  <br>
  <a href="#download"><img alt="Windows, macOS and Linux" src="https://img.shields.io/badge/Windows_%7C_macOS_%7C_Linux-Desktop_app-162238"></a>
  <img alt="Python 3.12" src="https://img.shields.io/badge/Python-3.12-3776ab">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-087ea4">
  <img alt="TypeScript 5.9" src="https://img.shields.io/badge/TypeScript-5.9-3178c6">
  <img alt="Works offline" src="https://img.shields.io/badge/Works-offline-6b4fbb">
</p>

<p align="center">
  <a href="#what-you-can-do">Features</a> ·
  <a href="#download">Download</a> ·
  <a href="#two-minute-tour">Tour</a> ·
  <a href="#jetbrains-tools">JetBrains tools</a> ·
  <a href="#methodology">Methodology</a> ·
  <a href="#run-from-source">Run from source</a> ·
  <a href="#find-your-way-around">Repository</a>
</p>

<p align="center">
  <img src="assets/demo.gif" alt="A coach selects the latest game, opens the seven rounds that break the usual pattern, turns over a review question and opens the printable brief." width="900">
</p>

<p align="center">Recorded in the app with its fictional example. The teams, players and matches are invented.</p>

## What you can do

shift.gg reviews **completed** matches at team level. A coach picks a map, a side and an ability, and the app compares the latest game with the earlier ones.

| A coach asks | shift.gg shows | View |
| --- | --- | --- |
| Did the team change where it uses an ability? | The usual area, the latest game's share and every cast on the map | **Utility** |
| Which rounds should we watch? | The exact rounds that follow or break the pattern | **Round evidence** |
| Can I trust that number? | Sample sizes, missing positions and rounds that point the other way | **Review questions** |
| When does the team have the Operator? | Possession by map, side and team loadout | **Operator** |
| Does utility look different with the Operator? | Both groups side by side at the same scale | **Compare** |
| How are results trending? | Wins, plants and loadouts by game, date and side | **Team** |
| What do I bring to the review? | One finding, one question and the rounds to watch on one page | **Review brief** |

<table>
  <tr>
    <td width="50%"><img src="assets/team.webp" alt="Team overview with win rate by game"><br><strong>Team.</strong> Results by game, map and side.</td>
    <td width="50%"><img src="assets/operator.webp" alt="Operator possession by map and side"><br><strong>Operator.</strong> How often the team has it.</td>
  </tr>
  <tr>
    <td><img src="assets/compare.webp" alt="Two maps comparing casts with and without the Operator"><br><strong>Compare.</strong> The same ability with and without it.</td>
    <td><img src="assets/brief.webp" alt="Review brief with one finding and two rounds to watch"><br><strong>Review brief.</strong> One page, ready to print.</td>
  </tr>
</table>

## Download

Get the file for your computer from the [latest release](https://github.com/Kanechiii/shift.gg/releases/latest). It opens on the fictional example. You do not need Python, Node.js, a browser or an account.

| Your computer | File | How to open it |
| --- | --- | --- |
| **Windows** 10 or later, x64 | `shift.gg-1.0.0-win-x64.exe` | Run the installer |
| **Mac** with Apple silicon, macOS 13 or later | `shift.gg-1.0.0-mac-arm64.dmg` | Open it and drag shift.gg to Applications |
| **Mac** with Intel, macOS 13 or later | `shift.gg-1.0.0-mac-x64.dmg` | Same as above |
| **Ubuntu or Debian**, x64 | `shift.gg-1.0.0-linux-amd64.deb` | `sudo apt install ./shift.gg-1.0.0-linux-amd64.deb` |
| **Other Linux**, x64 | `shift.gg-1.0.0-linux-x86_64.AppImage` | Make it executable, then run it |

The packages are not signed, so Windows and macOS show a warning the first time.

| System | What you see | What to do |
| --- | --- | --- |
| Windows | **Windows protected your PC** | Choose **More info**, then **Run anyway** |
| macOS | Apple could not verify the app | Choose **Done**, then **System Settings → Privacy & Security → Open Anyway** |

If Smart App Control or a school or company policy blocks the app on Windows, [run it from source](#run-from-source).

## Two-minute tour

The example follows a fictional team, Aster GC, defending the map Meridian.

| Step | Do this | You should see |
| ---: | --- | --- |
| 1 | Open the app on **Utility** | The latest game had 3 of 10 casts in the usual area. Earlier games ranged from 60% to 80%. |
| 2 | Choose **Latest game** above the map | Only the ten latest casts |
| 3 | Choose **Open 7 exceptions** | The seven rounds outside the usual area. Select one to see its position, time and loadout. |
| 4 | Turn over **What challenges the change?** | 9 of 30 earlier casts were already outside and 3 of 10 latest casts were still inside |
| 5 | Choose **Pair examples** | A brief with one round that repeats the pattern and one that breaks it |
| 6 | Choose **Print brief** | One page for the team review |

Press <kbd>Ctrl</kbd> <kbd>K</kbd> or <kbd>⌘</kbd> <kbd>K</kbd> to jump to any view. The map and menus also work from the keyboard.

## JetBrains tools

| Product | How we used it | What came out of it |
| --- | --- | --- |
| **PyCharm** | Ran the demo from a shared run configuration. Its command-line tools formatted and inspected the Python code. | An inspection warning exposed a crash in our review lab. We [reproduced it with a test](AI_SHOWCASE.md#pycharm-caught-a-problem-in-our-checking-tool) and fixed it. |
| **WebStorm** | Frontend development in React and TypeScript | The dashboard in [`web/`](web), with shared [run configurations](.run) for its tests and build |
| **DataGrip** | Database work with an [in-memory SQLite query](SETUP.md#pycharm-and-datagrip) over the fictional rounds | The SQL recounts the example separately from the app: 21 of 30 earlier casts inside the area and 3 of 10 latest casts |
| **Junie** | Code review in read-only mode | It found a [100% headline with no usable positions](AI_SHOWCASE.md#junie-questioned-a-perfect-score) and a timing link that opened only half of a tie. Both now have tests. |
| **JetBrains Air** | Planning and coding with an agent | Helped plan features and write code for the app |

The full story is in the [AI workflow showcase](AI_SHOWCASE.md).

**Try it in your own IDE.** The [`.run`](.run) folder holds ready-made configurations. All of them except **Local** use only the fictional example.

| Open in | Configuration | What it does |
| --- | --- | --- |
| PyCharm | **shift.gg Demo** | Opens the built app |
| PyCharm | **shift.gg Verify** | Runs every fictional check |
| PyCharm | **shift.gg Review Lab** | Recounts the example at four radii and creates a Jupyter notebook |
| PyCharm | **shift.gg DataGrip** | Prints a checked SQLite query to run in DataGrip |
| PyCharm | **shift.gg Qodana** | Scans a copy of the Python source with Qodana in Docker |
| PyCharm | **shift.gg Local** | Opens the match picker for authorized team members |
| WebStorm | **shift.gg Web Tests** | Runs the TypeScript tests |
| WebStorm | **shift.gg Web Build** | Builds the offline page |

## Methodology

**The problem.** A coach can see that a team's utility looks different. Finding the rounds that prove it, and knowing whether ten rounds are enough to act on, takes much longer.

**The approach.** Every number leads back to its rounds, and the app says when the evidence is thin.

| Step | What the app does | Why |
| ---: | --- | --- |
| 1 | Takes the first reliable cast of an ability in each round | One round counts once |
| 2 | Finds the 5 m circle that holds the most **earlier** casts | The latest game cannot influence its own comparison |
| 3 | Compares the latest share with the range of earlier games | A normal swing between games is not reported as a change |
| 4 | Checks whether moving one cast would change the answer | Small samples are easy to overread |
| 5 | Lists the rounds that disagree | The coach sees both sides before deciding |

**What it cannot tell you.** Positions are estimates of where the player stood, not where the ability landed. Counts do not establish cause or intent. That judgment stays with the coach.

<details>
<summary><strong>Definitions of every measure</strong></summary>

| Measure | Meaning |
| --- | --- |
| Wins and plants | Counted only when round results agree with the final score and the team objective total. |
| Mean loadout | Average team loadout value when buying ends. Missing or conflicting values stay unknown. |
| Cast timing | Seconds from round start to the first reliable cast, grouped from 0, 10 and 20 seconds. |
| Cast coverage | Eligible rounds with a reliable position divided by all eligible rounds. |
| Origin | Estimated caster position. Local review uses a 10 m grid. |
| Area recurrence | Share of located casts within 5 m of the densest earlier cast. A centre placed by hand is exploratory. |
| Possession | Rounds with an Operator in the team inventory when buying ends, divided by known rounds. It does not show who bought it. |
| Loadout groups | Rounds split at the team's median loadout. Ties go in the upper group. |
| Small samples | A comparison group with fewer than ten rounds gets a warning. An empty group shows no percentage. |
| Latest game exceptions | The shortcut needs two or more earlier games, ten reliable casts in each game, no cast without a position and a result that one cast could not change. |
| Practice topic | Pairs rounds with the closest cast times, up to two seconds apart. |

</details>

<details>
<summary><strong>How match files are checked</strong></summary>

| Situation | What the importer does |
| --- | --- |
| A final score still counts a reversed round | Leaves out that game |
| Two sources disagree on when buying ended | Marks inventory, loadout and timing as unknown |
| A position is missing | Leaves it empty and never estimates it |
| The indexes conflict or a compressed file is incomplete | Stops the import and keeps your current review |

Every review must match the [review schema](schema/review.json) before it opens.

</details>

## Run from source

You need [Python 3.12](https://www.python.org/downloads/) and [Node.js 24](https://nodejs.org/).

```sh
npm --prefix web ci
npm --prefix web run build
python -m scout.serve --demo
```

| I want to | Go to |
| --- | --- |
| Set up Windows and PyCharm step by step | [SETUP.md](SETUP.md) |
| Run every fictional check | `python tools/verify.py`, after the [setup steps](SETUP.md#check-the-project) |
| Open licensed match data as a registered team member | [Authorized inputs](SETUP.md#get-the-authorized-inputs) |

**Match data is not included.** Judges and other coaches use the fictional example. Licensed files stay on the team member's computer, and the app sends nothing to AI services.

## Find your way around

| Path | What is inside |
| --- | --- |
| [`web/`](web) | The interface, in React and TypeScript |
| [`scout/`](scout) | The importer and local service, in Python |
| [`desktop/`](desktop) | The desktop window, in Electron |
| [`schema/`](schema) | The format every review must match |
| [`tests/`](tests) and [`web/tests/`](web/tests) | Checks on generated and fictional matches |
| [`tools/`](tools) | Verification, packaging and source checks |
| [`.run/`](.run) | Shared JetBrains run configurations |
| [AI_SHOWCASE.md](AI_SHOWCASE.md) | How AI and JetBrains tools shaped the project |
| [AGENTS.md](AGENTS.md) | Rules for data, assets and contributions |

## Credits and license

| Item | Source |
| --- | --- |
| Code and fictional matches | [MIT license](LICENSE) |
| Coding assistance | OpenAI Codex for planning, code, tests and review. Junie and JetBrains Air as described [above](#jetbrains-tools). |
| Portraits, textures and scenery | Original images generated with OpenAI |
| Maps, crests and icons | Drawn as vectors in the app, with [Lucide](https://lucide.dev/) icons |
| Bundled libraries | [Third-party notices](THIRD_PARTY_NOTICES.txt) |
| Match data | None included. The [organizer's license](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/LICENSE.md) and [event rules](https://cloud9.devpost.com/rules) apply separately. |

shift.gg isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
