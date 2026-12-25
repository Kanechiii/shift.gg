# shift.gg

**Trace team results, utility patterns and Operator possession back to completed VALORANT rounds.** Built for Category 1 of the Cloud9 × JetBrains hackathon. shift.gg works at team level and keeps a coach’s interpretation separate from the measurements.

[Windows and PyCharm setup](SETUP.md) · [Agent workflow](AI_SHOWCASE.md) · [Test results](VERIFICATION.md) · [Project rules](AGENTS.md)

## Try the fictional case

From a source checkout, run `npm --prefix web ci` and `npm --prefix web run build`. Open `web/dist/index.html` and select **4 matches** to confirm **Fictional data**. The page runs offline.

In Utility, open **Lineups**. On desktop, **Expand lineups** shows both teams side by side. Escape returns to the compact view. Aster GC and Phoenix GC each have five players. Each row pairs a player on the left with their agent on the right. Choose a row to review that agent’s casts. Open the agent beside the map name for larger portraits and coverage in the active period. Choosing the opposing team flips the side for the same rounds. Map, patch and match selections stay in place. Reset returns to the first team. Only the independent demo pairs portraits with invented player handles.

Hover, focus or tap the map name to see its landmarks. Select the agent portrait for four skills. Only the first skill has observations. Hover, focus or tap a cast for its round details. When the same round has a scripted Operator elimination, the preview identifies the shooter, target, time and locations. The shooter may belong to either team. Use the arrow keys to inspect individual rounds in a group.

The 40 scripted examples span both teams and ten games. They have their own coordinates and times. Inventory alone never creates an elimination. The illustrated terrain has no effect on sight lines, site counts or the five-metre comparison. Local review uses the recorded coordinates and inventory without adding fictional events, callouts or abilities.

1. In **Team**, review results across the selected matches. **Game history** starts with five games. Use **Show all** for the rest. Select **Meridian defense** to open its utility.
2. The line above the map states the main finding for the current selection. Under **Latest game**, choose **Open 7 exceptions**. The same area contains 21 of 30 earlier casts and 3 of 10 latest casts. **Could one cast change it?** checks whether the latest share could reach the earlier range.
3. Choose **What challenges the change?** and **Review counterexamples**. Nine earlier casts were already outside and three latest casts were still inside. Check **How strong is the evidence?** for sample sizes and missing positions.
4. Use **Open practice pair** to compare two casts at 14.6 seconds. **What should we practise first?** opens a ranked list. Neither action changes your marks or notes.
5. In **Operator**, select **Below median** to review all 21 rounds in that loadout group. Use **Compare** to view both inventory groups at the same scale.
6. Return to **Utility**. **Pair examples** marks a repeat and an exception. Add a note and print **Review brief**. Each selection keeps its draft in memory until you reload or load another sample. The browser asks before a reload or closed tab discards one.

Open **Jump to** with the search icon, Ctrl+K or ⌘K. Type part of a destination, move with Up or Down and press Enter. Escape closes the menu. Choosing **Round evidence** keeps your period and marks. Search stays on this device and matches navigation labels only.

Hover or focus the sidebar to reveal its labels. Pin it to keep it open. On phones the views sit below the top bar. Use the arrow keys to move focus or Home and End to jump to either end. Enter or Space opens the focused view. Selecting the current view returns to the top and keeps the evidence filters. If your system asks for reduced motion, views, charts and scrolling change without animation.

In **Team**, point to a bar, focus it or tap it to read the round counts. Expand the chart in place for a closer look. Press Escape or use Collapse chart to return. Choose **Date** to pool known round results by date. Points are spaced by observation, and missing results break the line. Game numbers match **Game history**. Same-day games may have no known play order.

The dashboard opens in light mode. Use the sun or moon in the top bar to change themes in the picker or review. The setting lasts until reload. Printed briefs stay light.

Hover, focus or tap the team, patch, dates or team totals to see what the numbers cover. Press Escape or tap outside to dismiss a preview.

In **Round evidence**, each game card previews its rounds. Coral cells are inside the area, blue cells are outside it and hollow cells have no usable position. Choose a card to see only that game. Each round card shows the result, where the cast started and a violet mark when the Operator was present. Open one to see its place on the map, cast time, distance and team loadout. Opening a round does not mark it. Sort by date, distance or loadout. On phones the details open from the bottom of the screen. Swipe or use the arrows to change rounds.

**Review questions** has three decks of four cards, **Change**, **Strength** and **Practice**. Choose a card to turn it over and read the answer. The last question you turn over also prints in the brief. The brief suggests two rounds to watch until you mark your own. On phones, swipe between cards.

In Demo, **By area** counts the painted sites and surrounding lanes for the selected period. Choose an area to read its rounds. The 5 m test is independent and may cross a site boundary. Each lineup shows the first observed cast of its listed skill per round, including events without a reliable location. Open the agent profile for the fictional skill effect and starting charges. Available charges do not establish actual use.

The Riot disclaimer sits at the end of every view. Switching away from a marked or annotated selection makes **Return to saved selection** available in the top bar when the new selection has no draft. The artwork and controls resist accidental text selection. This does not prevent copying or screen capture.

Hover or focus a portrait to identify the agent. The tooltip also shows when and where the cast happened. A badge counts nearby casts. The ring shows the share inside the area in coral and the rest in blue. Coral always means the comparison area. Round wins are green, lost rounds are short grey marks and Operator possession is violet. Switch off **Agent portraits** beside Fit map to see exact locations. A group is anchored to one recorded cast. Clicking it places the area on that cast. On touchscreens, tap a portrait to preview it and tap again to place the area. Zoom in and drag the background to pan.

Tab enters the map once. Arrow keys cycle through visible casts. Home and End jump to the first and last. Enter or Space moves the area when selection is available. Cast details appear beside the portrait when space allows. On narrow or crowded maps and while zoomed, the readout stays below the map with the visible count and zoom controls. Press Escape on a focused cast to dismiss its details. Fit map restores all points.

## Install the desktop app

Packages for Windows, macOS and Linux open the fictional example without Python, Node.js or a browser. See [Desktop packages](docs/desktop.md) for installing, first-launch warnings and building.

## Use the authorized local data

From a configured environment, check the four-match reference with `python -m scout.preflight`. Run `python -m scout.serve` to launch the picker. The picker reads the series and game indexes before opening any compressed match files. Choose one event, team and patch, then one to eight completed matches. The limit keeps the local workload small. Canceling a selection preserves the current review. A failed import never substitutes the fictional example.

In **Utility**, expand **Lineups**. The date selects a lineup to inspect. Select an agent to focus all views on one completed game. The other team shows the opposite side of those same rounds. **Return to sample** restores the wider selection and its draft. A single game supports cast inspection and zoom. Comparing games requires an earlier sample.

Local portraits are original visual keys for agent names within the loaded sample. The dashboard omits player identities. An incomplete roster stays unavailable. The map shows estimated cast origins on a measured grid. Hover or focus for coordinates in metres. The fictional walls and area names stay in Demo.

The local service binds to `127.0.0.1`. Use a trusted computer. Other processes on that computer can access the service. Keep reports and printed copies private. Stop with Ctrl+C. See [the walkthrough](SETUP.md) for access and setup.

### What the local service checks

The picker and direct review use the same [review schema](schema/review.json). The selected team and patch define the sample. The service pairs each row with the other team by match, session, game and round number. Each team has its own utility, economy and outcome observations. Totals count only the active team. A game is identified by match, session and game ID. Keep that identity when comparing rounds. A missing cast origin stays empty, and a confirmed zero loadout stays zero. Warnings cover the loaded sample. Each round’s issue explains its exclusion from utility analysis.

The importer excludes a game if its final score still counts a reversed round. Conflicting buy-end times leave inventory, loadout and cast timing unknown. Independently verified results remain available. A cast can establish coverage only for its own team before buying ends. If two sessions match a single cast record, neither receives its position.

If a selection fails, check the two indexes and the selected files privately. A damaged final game triggers a warning. Every selected series must still contribute a completed round. Conflicting indexes and incomplete compressed streams block the import. The importer accepts up to 16 MiB per decompressed event envelope and 1 MiB per ability supplement line. Oversized lines stop the entire selection. Retry the selection or cancel to keep the current draft.

## Read the numbers

| Measure | Meaning |
| --- | --- |
| Team | Map counts show games played. Wins require round winners that reconcile with final scores. Attack plants require agreement with the team objective total. Site locations are unavailable. |
| Mean loadout | Average of observed team loadout values at buy end. Missing or conflicting snapshots stay unknown. |
| Cast timing | Seconds from round start to the first reliable pre-round cast per ability. The three groups start at 0, 10 and 20 seconds. |
| Consistency | Timing spread is the median absolute difference from the period’s median time and requires two casts. Median distance uses the same earlier centre for both periods. |
| Cast coverage | Eligible rounds with a reliable pre-round position divided by all eligible rounds. If the first cast is unreliable, the first later reliable cast supplies both origin and time. Missing sources, invalid boundaries and uncertain or absent agents are excluded. |
| Origin | Estimated caster position from a joined observation of acceptable quality. The landing location is unknown. Local review uses a 10 m grid. |
| Area recurrence | Share of qualifying observations within 5 m of the densest earlier observation. Earliest observation breaks ties. The latest game is held out when the order is known. Same-day labels stay fixed across filters within the loaded team review. Numbers indicate known order. Letters are identifiers only. A manually chosen centre is exploratory. |
| Game periods | The map and evidence follow the selected period. The default headline shows the latest game. A dash means its share is unavailable. The brief shows each game and marks the latest. The range question compares whole percentages. Change in percentage points uses unrounded rates with all earlier casts pooled. The range uses each earlier game with coverage once and requires two such games. Medians use the qualifying casts in each period. |
| Possession | Team rounds with observed Operator inventory when buying ends divided by known rounds. Unknown inventory stays separate. The snapshot cannot verify purchases. |
| Loadout groups | Split all rounds on the selected map and side at the observed team median. Ties go in the upper group. Missing loadout stays separate. Wins use known results. Equipped items contribute to loadout. |
| Comparison | A group below ten qualifying rounds gets a warning. Empty groups suppress percentages. A concentration flag needs an automatic area, latest coverage, ten qualifying casts per group and at least ten inside the flagged group. Inventory can be observed after a cast, so the results cannot establish cause. |

The exception shortcut on **Latest game** requires an automatic area, two or more earlier games, at least ten reliable casts per game and no recorded casts left without reliable origins. It withholds the shortcut if moving one latest cast inside or outside would change the rounded range comparison. These are review heuristics. They cannot establish a trend.

**Evidence checks** distinguish excluded rounds, rounds without a recorded cast and casts without a reliable position. Confidence depends on coverage, sample size and sensitivity. These checks do not estimate a probability. Counterexamples show earlier and latest casts that run against the direction of a supported change.

**Across other matches?** compares the latest game with at least two other matches. It pools qualifying casts within each match, compares rounded shares and counts each match once. It leaves out the entire latest match from the comparison group. Earlier games still define the area. The timing comparison uses each earlier game's median to the nearest tenth of a second.

**Loadout comparison** uses the same team median for every match. The pooled rates include all rounds with known loadout and inventory. The match counts require both groups in the same match and compare exact possession fractions. A difference cannot establish cause.

On phones, **Cast timing** and **Practice topic** start folded. Tap a heading to open it.

**Practice topic** matches the closest times up to two seconds apart, with the earliest pair breaking ties. A share within the range gets two repeats. Outside it, the pair contrasts a repeat and an exception. **Open ranked pairs** takes the closest remaining pair each time, up to three pairs without reusing rounds. This orders examples by timing similarity. The coach decides what to practise.

## Tools and rights

PyCharm Community formatted and inspected Python code. OpenAI Codex assisted with planning, code, testing and review. The app performs deterministic calculations and sends no requests to AI services. OpenAI image generation produced the original player and agent portraits, map panoramas, floor textures, match selection art and the original crest concepts. The interface draws the Aster and Phoenix crests and the cutaway maps as vectors. The slashed zero is a custom single-digit typeface. No official models, player photos, map artwork, logos or footage are bundled.

The [MIT license](LICENSE) covers original code and fictional fixtures. [Dependency notices](THIRD_PARTY_NOTICES.txt) apply separately. [Starter instructions](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/AGENTS.md), [data license](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/LICENSE.md), [event rules](https://cloud9.devpost.com/rules) and [Riot policies](https://developer.riotgames.com/docs/valorant) govern their respective uses. This is a private development build. Release and rights checks remain open.

shift.gg isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
