# Roundnote

**Review repeated utility placements and Operator possession across completed VALORANT games.** Built for Category 1 of the Cloud9 × JetBrains hackathon. Roundnote works at team level and keeps a coach’s interpretation separate from the measurements.

[Windows and PyCharm setup](SETUP.md) · [Agent workflow](AI_SHOWCASE.md) · [Test results](VERIFICATION.md) · [Project rules](AGENTS.md)

## Try the fictional case

Open `web/dist/index.html` from the ZIP, or run `npm --prefix web ci` and `npm --prefix web run build` from a source checkout. The page runs offline.

1. In **Utility**, compare Meridian defense across four games. The earlier games have 21 of 30 qualifying casts in one area. The latest has 3 of 10. Look at coverage before interpreting the change.
2. Choose **Pair examples** to open the earlier repeat and a recent exception. Review both rounds and add a note. You can also mark rounds manually.
3. Open **Operator** and choose a map and side. **Compare** uses the same area for rounds with and without confirmed possession. Check unknowns and group sizes.
4. Print **Review brief**. Evidence filters preserve your marks. Changing the analysis sample or area, resetting or reloading clears them.

## Use the authorized local data

From a configured environment, check the four-match reference with `python -m scout.preflight`. Run `python -m scout.serve` to launch the picker. The picker reads the series and game indexes before opening any compressed match files. Choose one event, team and patch, then one to eight completed matches. The limit keeps the local workload small. Canceling a selection preserves the current review. A failed import never substitutes the fictional example.

The local service binds to `127.0.0.1`. Use a trusted computer. Other processes on that computer can access the service. Keep reports and printed copies private. Stop with Ctrl+C. See [the walkthrough](SETUP.md) for access and setup.

## Read the numbers

| Measure | Meaning |
| --- | --- |
| Cast coverage | Rounds with a reliable first pre-round position divided by eligible rounds. Missing sources, invalid boundaries and uncertain or absent agents are excluded. |
| Origin | Estimated caster position from a joined observation of acceptable quality. The landing location is unknown. Local review uses a coordinate grid. |
| Area recurrence | Share of qualifying observations within 5 m of the densest earlier observation. Earliest observation breaks ties. The latest game is held out. A manually chosen centre is exploratory. |
| Possession | Team rounds with observed Operator inventory when buying ends divided by known rounds. Unknown inventory stays separate. |
| Comparison | A group below ten qualifying rounds gets a warning. Empty groups suppress percentages. Inventory can be observed after a cast, so the results cannot establish cause. |

## Tools and rights

PyCharm Community formatted and inspected Python code. OpenAI Codex assisted with planning, code, testing and review. The app performs deterministic calculations and sends no requests to AI services. OpenAI image generation produced the original fictional character and energy prop. The demo map is an original diagram. No official models, player photos, map artwork, logos or footage are bundled.

The [MIT license](LICENSE) covers original code and fictional fixtures. [Dependency notices](THIRD_PARTY_NOTICES.txt) apply separately. [Starter instructions](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/AGENTS.md), [data license](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/LICENSE.md), [event rules](https://cloud9.devpost.com/rules) and [Riot policies](https://developer.riotgames.com/docs/valorant) govern their respective uses. This is a private development build. Release and rights checks remain open.

Roundnote isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
