<h1 align="center">
  <img src="desktop/icon.png" alt="" width="64" align="absmiddle">
  SHIFT.GG
</h1>

<p align="center"><strong>See what changed in your team's game, and the rounds that prove it.</strong></p>

<p align="center">
  <a href="https://cloud9.devpost.com/"><img alt="Cloud9 × JetBrains hackathon, Category 1" src="https://img.shields.io/badge/Cloud9_%C3%97_JetBrains-Category_1-0879c9?style=for-the-badge"></a>
  <a href="https://github.com/Kanechiii/shift.gg/actions/workflows/guard.yml"><img alt="Source guard status on main" src="https://img.shields.io/github/actions/workflow/status/Kanechiii/shift.gg/guard.yml?branch=main&amp;label=Source%20guard&amp;style=for-the-badge"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/License-MIT-yellow?style=for-the-badge"></a>
</p>

<p align="center">
  <img src="assets/desktop-badge.svg" width="300" alt="Works offline on Windows 10 or later, macOS 13 or later, and Linux x64">
  <img src="assets/stack-badge.svg" width="300" alt="Built with Python 3.12, React 19 and TypeScript 5.9">
</p>

<p align="center">
  <img src="assets/demo.gif" alt="A coach selects the latest game, opens the seven rounds that break the usual pattern, turns over a review question and opens the printable brief." width="900">
</p>

## WHAT CAN YOU DO

shift.gg helps VALORANT and Game Changers coaches find rounds to watch in **completed** matches. Choose a map, side and ability to compare the latest game with earlier games.

**Try a Category 1 self-scouting review.** In the fictional demo, Aster GC started 21 of 30 earlier defensive Tripwire casts (70%) within 5 m of the same point at Site A on Meridian. In the latest game, only 3 of 10 (30%) started there. The earlier games ranged from 60% to 80%.

Choose **Pair examples**. Watch Nov 6 round 12 at 9.4 seconds (Site A) and Nov 16 round 15 at 9.6 seconds (Site C). Both times start at the round boundary. A Cloud9 coach could ask *Did we change which approach we covered, or just where we stood?* Check the footage before changing the setup.

**Try the Operator profile.** Keep Meridian on Defense and open **Operator**. Aster GC had an Operator in 14 of 42 known rounds. The agent was identifiable in 13. Orbit held it in 2 of 9 earlier rounds with known agents and 3 of 4 in the latest game. Choose Orbit to check all five rounds. Four recent observations are too few to assume a lasting change.

Open the Nov 6 round 14 elimination at +58.1 s near Site C. Compare it with Nov 16 round 15 at +61.3 s near Site A. Mark both and open **Review brief**. Did the team change which lane it covered? The fictional map records elimination positions. Check the footage for the actual angle.

| A coach asks | shift.gg shows | View |
| --- | --- | --- |
| Did the team change where it uses an ability? | The usual area, the latest game's share and every cast on the map | **Utility** |
| Which rounds should we watch? | The exact rounds that follow or break the pattern | **Round evidence** |
| Can I trust that number? | Sample sizes, missing positions and rounds that point the other way | **Review questions** |
| Which agents held the Operator? | Buy-end possession by map, side, agent and team loadout | **Operator** |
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

<p align="center">
  <img src="assets/match-workflow.svg" alt="On Meridian defense, 21 of 30 earlier Tripwire casts and 3 of 10 latest casts were inside the same 5 m circle. Pair examples opens Nov 6 round 12 and Nov 16 round 15 in the brief." width="900">
</p>

## LATEST RELEASES

Get the file for your computer from the [latest release](https://github.com/Kanechiii/shift.gg/releases/latest).

| Your computer | File | How to open it |
| --- | --- | --- |
| **Windows** 10 or later, x64 | `shift.gg-1.0.0-win-x64.exe` | Run the installer |
| **Mac** with Apple silicon, macOS 13 or later | `shift.gg-1.0.0-mac-arm64.dmg` | Open it and drag shift.gg to Applications |
| **Mac** with Intel, macOS 13 or later | `shift.gg-1.0.0-mac-x64.dmg` | Same as above |
| **Ubuntu or Debian**, x64 | `shift.gg-1.0.0-linux-amd64.deb` | `sudo apt install ./shift.gg-1.0.0-linux-amd64.deb` |
| **Other Linux**, x64 | `shift.gg-linux-x64.zip` | Extract the AppImage, make it executable, then run it |

## JETBRAINS TOOLS

<p align="center">
  <img src="assets/jetbrains-workflow.svg" alt="Check the fictional counts in PyCharm and DataGrip, build and test the dashboard in WebStorm, then open a pull request for Qodana to inspect Python." width="900">
</p>

| Product | Project role | What came out of it |
| --- | --- | --- |
| **PyCharm** | Ran the demo from a shared run configuration. Its command-line tools formatted and inspected the Python code. | An inspection warning exposed a crash in our review lab. We reproduced it with a test and fixed it. |
| **WebStorm** | Three shared npm configurations for the React dashboard | **Review Checks** builds the page and runs six browser checks, including the two rounds selected by **Pair examples**. |
| **DataGrip** | Read-only SQL for an in-memory SQLite console | The query independently counts 21 of 30 earlier casts inside the area and 3 of 10 latest casts. |
| **Qodana Community for Python** | GitHub Actions runs the scan on pull requests, including drafts. | Findings appear in the PR checks. GitHub provides Docker, so you can skip the desktop installation. |
| **Junie** | Code review in read-only mode | It found a 100% headline with no usable positions and a timing link that opened only half of a tie. Both now have tests. |
| **JetBrains Air** | Planning and code review | The shared review instructions point to the same fictional cases as **Review Checks**. |
| **JetBrains AI Assistant** | Project exclusions in `.aiignore` | These apply to supported features when enabled. Keep licensed files outside the project. |

## METHODOLOGY

**The problem.** Coaches can spend a whole review searching footage for examples of a changed setup. A pair of clips alone can also give the wrong impression.

**The approach.** Every number leads back to its rounds, and the app says when the evidence is thin.

| Step | What the app does | Why |
| ---: | --- | --- |
| 1 | Takes the first reliable cast of an ability in each round | One round counts once |
| 2 | Finds the 5 m circle that holds the most **earlier** casts | The latest game cannot influence its own comparison |
| 3 | Compares the latest share with the range of earlier games | A normal swing between games is not reported as a change |
| 4 | Checks whether moving one cast would change the answer | Small samples are easy to overread |
| 5 | Lists the rounds that disagree | The coach sees both sides before deciding |

**What it cannot tell you.** Positions are estimates of where the player stood, not where the ability landed. Counts do not establish cause or intent. That judgment stays with the coach.

### DEFINITIONS OF EVERY MEASURE

| Measure | Meaning |
| --- | --- |
| Wins and plants | Counted only when round results agree with the final score and the team objective total. |
| Mean loadout | Average team loadout value when buying ends. Missing or conflicting values stay unknown. |
| Cast timing | Seconds from round start to the first reliable cast, grouped from 0, 10 and 20 seconds. |
| Cast coverage | Eligible rounds with a reliable position divided by all eligible rounds. |
| Origin | Estimated caster position. Local review uses a 10 m grid. |
| Area recurrence | Share of located casts within 5 m of the densest earlier cast. A centre placed by hand is exploratory. |
| Possession | Rounds with an Operator in the team inventory when buying ends, divided by known rounds. It does not show who bought it. |
| Agent share | Rounds an agent held the Operator divided by Operator rounds with complete assignments. Multiple agents can count in one round. Earlier and latest counts require a known game order. |
| Operator eliminations | The fictional demo shows the selected team’s recorded shooter and target positions with seconds from round start. Local reviews have inventory snapshots only. They cannot establish aim, positioning or transfers. |
| Loadout groups | Rounds split at the team's median loadout. Ties go in the upper group. |
| Small samples | A comparison group with fewer than ten rounds gets a warning. An empty group shows no percentage. |
| Latest game exceptions | The shortcut needs two or more earlier games, ten reliable casts in each game, no cast without a position and a result that one cast could not change. |
| Practice topic | Pairs rounds with the closest cast times, up to two seconds apart. |

### HOW MATCH FILES ARE CHECKED

| Situation | What the importer does |
| --- | --- |
| A final score still counts a reversed round | Leaves out that game |
| Two sources disagree on when buying ended | Marks inventory, loadout and timing as unknown |
| A position is missing | Leaves it empty and never estimates it |
| The indexes conflict or a compressed file is incomplete | Stops the import and keeps your current review |

Every review must match the schema in `schema/review.json` before it opens.

## RUN FROM SOURCE

You need Python 3.12 and Node.js 24.

```sh
npm --prefix web ci
npm --prefix web run build
python -m scout.serve --demo
```

| I want to | Go to |
| --- | --- |
| Set up Windows and PyCharm step by step | [SETUP.md](SETUP.md) |
| Run the six browser checks | `npm --prefix web run review` after setup |
| Run every fictional check | `python tools/verify.py` after setup |
| Open licensed match data as a registered team member | See **Get the authorized inputs** in the setup guide |

## LICENSE

The code and fictional matches in shift.gg are released under the MIT license.

shift.gg isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
