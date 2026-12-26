<div align="center">

<a href="#try-the-demo"><img src="assets/shift.svg" alt="shift.gg" width="100%"></a>

<a href="#try-the-demo"><img src="assets/demo.gif" alt="A coach finds seven rounds outside the usual area, checks a review question and opens the printable brief." width="100%"></a>

<p align="center">
  <a href="#downloads"><img src="assets/download.svg" alt="Get shift.gg for Windows, macOS or Linux" width="300"></a>
  <a href="#try-the-demo"><img src="assets/walkthrough.svg" alt="Try the demo with two marked rounds" width="300"></a>
</p>

<strong>Find what changed in your team’s last game and bring the rounds that show it to review.</strong>

<p>
  <a href="https://github.com/Kanechiii/shift.gg/releases/tag/v1.0.0"><img alt="Desktop version 1.0.0" src="https://img.shields.io/badge/Desktop-v1.0.0-7953ad?style=for-the-badge"></a>
  <a href="https://cloud9.devpost.com/"><img alt="Cloud9 × JetBrains hackathon, Category 1" src="https://img.shields.io/badge/Cloud9_%C3%97_JetBrains-Category_1-087b91?style=for-the-badge"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/License-MIT-b63874?style=for-the-badge"></a>
</p>

[Demo](#try-the-demo) · [Downloads](#downloads) · [How it works](#how-it-works) · [JetBrains](#jetbrains-workflow) · [Build](#build-from-source)

</div>

## Try the demo

Open the [desktop app](#downloads) or [build the offline page](#build-from-source). Both start with the same fictional matches. No account or match files required.

1. In **Utility**, keep **Meridian → Defense → Vesper (Tripwire)** selected.
2. Inspect **Nov 16**. Seven of ten casts started outside the team’s usual area. Open the round list to see which ones.
3. Choose **Pair examples**. The brief puts **Nov 6, round 12** (inside) next to **Nov 16, round 15** (outside).
4. Add a coaching question and print the brief. Try *What changed in our setup between these rounds?*

<img src="assets/placement.svg" alt="Fictional Tripwire casts inside the same five-metre circle. The earlier games had 7, 8 and 6 of 10 inside, or 70% overall. The latest had 3 of 10, or 30%." width="100%">

Each dot represents one round where the cast position was known. The circle stays fixed across all four games. The drop from **70% to 30%** tells you where to look. Watch the rounds to decide why it happened.

## Downloads

[Version 1.0.0](https://github.com/Kanechiii/shift.gg/releases/tag/v1.0.0) runs offline and includes everything needed for the demo. The packages are unsigned. Read the [first launch instructions](SETUP.md#the-first-time-you-open-it) before installing.

| System | Download | Open |
| --- | --- | --- |
| Windows 10 or later, x64 | [Installer](https://github.com/Kanechiii/shift.gg/releases/download/v1.0.0/shift.gg-1.0.0-win-x64.exe) | Run the EXE |
| macOS 13 or later, Apple silicon | [Apple silicon DMG](https://github.com/Kanechiii/shift.gg/releases/download/v1.0.0/shift.gg-1.0.0-mac-arm64.dmg) | Drag shift.gg to Applications |
| macOS 13 or later, Intel | [Intel DMG](https://github.com/Kanechiii/shift.gg/releases/download/v1.0.0/shift.gg-1.0.0-mac-x64.dmg) | Drag shift.gg to Applications |
| Ubuntu or Debian, x64 | [Debian package](https://github.com/Kanechiii/shift.gg/releases/download/v1.0.0/shift.gg-1.0.0-linux-amd64.deb) | Follow the [APT instructions](SETUP.md#desktop-app) |
| Other Linux, x64 | [Linux ZIP](https://github.com/Kanechiii/shift.gg/releases/download/v1.0.0/shift.gg-linux-x64.zip) | Extract the AppImage and make it executable |

## Explore a match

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

## How it works

<img src="assets/workflow.svg" alt="Use the built-in demo or check authorized local match files. Compare completed games, open the round list, mark examples and print a brief." width="100%">

shift.gg compares completed games at team level. The demo works entirely in the browser. Registered team members can also [review authorized matches locally](SETUP.md#get-the-authorized-inputs). Keep those files and results on the authorized device.

1. **Count each round once.** For the selected map, side and ability, take the first reliable cast per round.
2. **Draw the circle.** Find the earlier cast with the most earlier positions within 5 m. Only earlier games determine the centre.
3. **Check the difference.** Compare the latest share with the range across earlier games. Check whether moving one cast would change the conclusion.
4. **Read the exceptions.** Open the rounds that break the pattern and the ones that follow it. Each position estimates where the player stood. The data cannot tell you where the ability landed or what the team intended.

### Reading the numbers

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

### How the importer handles uncertain records

| Situation | What the importer does |
| --- | --- |
| A final score still counts a reversed round | Leaves out that game |
| Two sources disagree on when buying ended | Marks inventory, loadout and timing as unknown |
| A position is missing | Leaves it empty and never estimates it |
| The indexes conflict or a compressed file is incomplete | Stops the import and keeps your current review |

Every review must match the [review schema](schema/review.json) before it opens.

## JetBrains workflow

Follow the same fictional example from the [shared run configurations](.run) to the [pull request checks](.github/workflows/guard.yml).

| Product | What you can run | What to look for |
| --- | --- | --- |
| [PyCharm](SETUP.md#reproduce-the-coaching-check-in-pycharm) | Run **shift.gg Review Lab** and open its notebook. | With a fixed centre, the counts stay the same at 4, 5 and 6 m. At 3 m they fall to 17/30 and 1/10. |
| [DataGrip](SETUP.md#pycharm-and-datagrip) | Run **shift.gg DataGrip** in PyCharm and paste its read-only SQL into an in-memory SQLite console. | SQL independently finds 21/30 earlier casts and 3/10 latest casts inside the circle. |
| [WebStorm](SETUP.md#webstorm) | Run **shift.gg Web Tests**, **shift.gg Web Build** or **shift.gg Review Checks**. | The shortcut selects the same rounds as seven manual actions. Missing positions leave the percentage blank. |
| [Qodana Community for Python](SETUP.md#qodana-on-pull-requests) | Open a draft PR and select **Checks → Qodana Community for Python**. | GitHub runs Docker. The [scan on PR #33](https://github.com/Kanechiii/shift.gg/actions/runs/51967266703/job/160673794097) reported zero findings. |

### Project instructions and review history

| Product | What the repository records |
| --- | --- |
| Junie | The [review notes](AI_SHOWCASE.md#junie-questioned-a-perfect-score) credit Junie with spotting an incorrect 100% result and a tie that hid half the rounds. **Review Checks** exercises both fixes. |
| JetBrains Air | The team reports using Air for planning. Compatible agents can follow the [read-only review instructions](AGENTS.md#review-the-fictional-example-in-junie-or-jetbrains-air). |
| JetBrains AI Assistant | The project provides [file exclusions](.aiignore) and [setup instructions](SETUP.md#use-jetbrains-ai-on-source-only). Keep licensed files outside the checkout. |

The tests verify the code paths. They cannot confirm who ran an IDE, which agent was active or whether a plugin enforced its settings.

## Build from source

With [Node.js 24](https://nodejs.org/) installed, run these commands from the repository root.

```sh
npm --prefix web ci
npm --prefix web run build
```

Open `web/dist/index.html` in a browser. To repeat the six focused review checks, run the following commands.

```sh
npm --prefix web exec -- playwright install chromium
npm --prefix web run review
```

For the Python importer and the full test suite, follow [Setup](SETUP.md) with [Python 3.12](https://www.python.org/downloads/). Run `python -m scout.serve --demo` to serve the fictional example or [`python tools/verify.py`](SETUP.md#check-the-project) to check the project.

## License

The [MIT license](LICENSE) covers the code and fictional matches in shift.gg.

shift.gg isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
