# Roundnote

**Trace team results, utility patterns and Operator possession back to completed VALORANT rounds.** Built for Category 1 of the Cloud9 × JetBrains hackathon. Roundnote works at team level and keeps a coach’s interpretation separate from the measurements.

[Windows and PyCharm setup](SETUP.md) · [Agent workflow](AI_SHOWCASE.md) · [Test results](VERIFICATION.md) · [Project rules](AGENTS.md)

## Try the fictional case

Open `web/dist/index.html` from the ZIP, or run `npm --prefix web ci` and `npm --prefix web run build` from a source checkout. The page runs offline.

1. In **Team**, review results across the selected matches. Select **Meridian defense** to open its utility.
2. Switch between **Earlier games** and **Latest game**. The same area contains 21 of 30 earlier casts and 3 of 10 recent casts. Choose **Outside the earlier range?** and **Inspect 7 exceptions** to open those rounds.
3. In **Operator**, inspect possession and round wins by group. Select a map and side to **Compare** both groups at the same scale.
4. Return to **Utility** and choose **Pair examples**. Add a coach note and print **Review brief**. Each selection keeps its own note and marks in memory. Return to the same selection to restore them. Reloading the page or successfully loading a different sample clears drafts.

Tab enters the map once. Arrow keys cycle through visible casts. Home and End jump to the first and last. Enter or Space moves the area when selection is available. The map shows how many casts in the selected period are visible. Fit map restores all points.

## Use the authorized local data

From a configured environment, check the four-match reference with `python -m scout.preflight`. Run `python -m scout.serve` to launch the picker. The picker reads the series and game indexes before opening any compressed match files. Choose one event, team and patch, then one to eight completed matches. The limit keeps the local workload small. Canceling a selection preserves the current review. A failed import never substitutes the fictional example.

The local service binds to `127.0.0.1`. Use a trusted computer. Other processes on that computer can access the service. Keep reports and printed copies private. Stop with Ctrl+C. See [the walkthrough](SETUP.md) for access and setup.

## Read the numbers

| Measure | Meaning |
| --- | --- |
| Team | Map counts show games played. Wins require round winners that reconcile with final scores. Attack plants require agreement with the team objective total. Site locations are unavailable. |
| Mean loadout | Average of observed team loadout values at buy end. Missing or conflicting snapshots stay unknown. |
| Cast timing | Seconds from round start to the first reliable pre-round cast per ability. The three groups start at 0, 10 and 20 seconds. |
| Cast coverage | Eligible rounds with a reliable pre-round position divided by all eligible rounds. If the first cast is unreliable, the first later reliable cast supplies both origin and time. Missing sources, invalid boundaries and uncertain or absent agents are excluded. |
| Origin | Estimated caster position from a joined observation of acceptable quality. The landing location is unknown. Local review uses a 10 m grid. |
| Area recurrence | Share of qualifying observations within 5 m of the densest earlier observation. Earliest observation breaks ties. The latest game is held out when the order is known. Same-day labels stay fixed across filters within the loaded team review. Numbers indicate known order. Letters are identifiers only. A manually chosen centre is exploratory. |
| Game periods | The map and evidence follow the selected period. The default headline shows the latest game. A dash means its share is unavailable. The brief compares both periods. The range question compares whole percentages. Change in percentage points uses unrounded rates with all earlier casts pooled. The range uses each earlier game with coverage once and requires two such games. Medians use the qualifying casts in each period. |
| Possession | Team rounds with observed Operator inventory when buying ends divided by known rounds. Unknown inventory stays separate. The snapshot cannot verify purchases. |
| Comparison | A group below ten qualifying rounds gets a warning. Empty groups suppress percentages. A concentration flag needs an automatic area, latest coverage, ten qualifying casts per group and at least ten inside the flagged group. Inventory can be observed after a cast, so the results cannot establish cause. |

**Review questions** uses local rules to summarize changes, historical variation, timing, possession groups and missing observations. The brief includes the selected question. A coach decides what the evidence means.

## Tools and rights

PyCharm Community formatted and inspected Python code. OpenAI Codex assisted with planning, code, testing and review. The app performs deterministic calculations and sends no requests to AI services. OpenAI image generation produced the original fictional character and energy prop. The demo map is an original diagram. No official models, player photos, map artwork, logos or footage are bundled.

The [MIT license](LICENSE) covers original code and fictional fixtures. [Dependency notices](THIRD_PARTY_NOTICES.txt) apply separately. [Starter instructions](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/AGENTS.md), [data license](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/LICENSE.md), [event rules](https://cloud9.devpost.com/rules) and [Riot policies](https://developer.riotgames.com/docs/valorant) govern their respective uses. This is a private development build. Release and rights checks remain open.

Roundnote isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
