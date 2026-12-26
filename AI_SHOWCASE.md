# The same two rounds in one click

**shift.gg · Category 1 · Best AI-Powered Workflow Story**

Our fictional team placed a Tripwire in the same area on 70% of earlier casts and 30% of the latest ones. A coach preparing for review would want two things. Which rounds show the difference? And how much should anyone trust those percentages?

The first question led to **Pair examples**. The second led us to take the latest positions away and see what the app would claim.

## The shortcut had to show its work

Our manual path took seven actions. Inspect November 6, filter to **Inside area** and mark the first round. Do the same for November 16 with **Elsewhere**, then open **Review brief**.

We used Codex to help design the shortcut and write the [browser comparison](web/tests/historical-review.spec.ts). The selection rule is deterministic. Take the first inside cast from the earlier game with the most hits, then the first outside cast from the latest game. If either example is missing, hide the shortcut. Coaches can replace either mark.

| Fictional Meridian defense | Actions | Earlier example | Latest example |
| --- | ---: | --- | --- |
| Manual selection | 7 | November 6, round 12 | November 16, round 15 |
| Pair examples | 1 | November 6, round 12 | November 16, round 15 |

In five fresh offline Chromium sessions, both paths produced identical marked rounds in the same order. The page made no HTTP requests. That measures interface actions. We have yet to measure how much time a coach saves or whether the brief improves a decision.

## Junie questioned a perfect score

In a read-only review, Junie flagged a case where the headline could say **100%** even though the latest game had no usable positions. We reproduced it with three fictional earlier casts inside the area and two latest casts missing their coordinates.

The three earlier casts could tell us where to draw the circle. They could tell us nothing about whether the team used it again. Now the latest share shows a dash, the printed brief says **0 of 2 located**, and the suggested action disappears. A [Chromium regression](web/tests/plots.spec.ts) checks all three outcomes.

Junie also spotted a tie in the timing review. Two time bands had 12 casts each. The link opened only the first 12. [The regression](web/tests/coaching.spec.ts) checks that both bands open in round order and clearing the filter restores all 33 rounds.

## Could the radius explain the difference?

We used Codex to build a [reproducible check](tools/review_lab.py) for PyCharm. Python picks the five-metre centre using the earlier games alone. A [read-only SQLite query](tools/datagrip.py) independently selects the centre and counts the placements. We held the Python centre still and moved the boundary.

| Radius | Earlier placements inside | Latest placements inside |
| --- | ---: | ---: |
| 3 m | 17 of 30 (57%) | 1 of 10 (10%) |
| 4 m | 21 of 30 (70%) | 3 of 10 (30%) |
| 5 m, dashboard setting | 21 of 30 (70%) | 3 of 10 (30%) |
| 6 m | 21 of 30 (70%) | 3 of 10 (30%) |

At three metres, four earlier casts and two latest casts fell outside the smaller circle. The latest share remained lower at every radius we tried. That gives a coach a reason to review the placements. It leaves the team's intent open.

Then we repeated Junie's question on this larger example. We withheld all ten latest positions in memory. SQLite returned no percentage. The dashboard showed a dash and hid **Pair examples**. The brief read **0 of 11 located**. Why eleven? Ten rounds had a cast with a missing position and one had no recorded cast. The brief measures coverage across eligible rounds. The inventory check still counted four Operator rounds out of eleven.

## PyCharm caught a problem in our checking tool

PyCharm's command-line inspection warned that the notebook writer might use the counts before assigning them. We used Codex to turn that warning into a [failing test](tests/test_jetbrains.py). Simulating an input error made the lab say a notebook already existed, then crash when it tried to display the missing counts.

We narrowed the file-exists handler to notebook creation. The old notebook stays untouched. An input failure stops the check before results appear. The regression passed and the warning cleared on reinspection.

## JetBrains tools behind the work

| Product | What we used it for | What came of it |
| --- | --- | --- |
| **PyCharm** | Python development on Windows. We ran the demo, local review, Review Lab, SQL check and full verification from its run configurations, committed from it and followed pull requests in it. | The [shared run configurations](.run) and the input-error fix described above |
| **WebStorm** | Frontend work in React and TypeScript from December 16 to 18: the interface redesign, its browser tests and pull request review | The [color](https://github.com/Kanechiii/shift.gg/blob/7fc67f4a04f8c19ec8b74b4b473e2cdc5502359e/web/tests/tokens.spec.ts) and [text size](https://github.com/Kanechiii/shift.gg/blob/7fc67f4a04f8c19ec8b74b4b473e2cdc5502359e/web/tests/type.spec.ts) tests that shipped with the redesign |
| **Junie** | Read-only code review and planning | The fixes for the 100% headline and the timing tie, plus the design plan below |
| **JetBrains Air** | Goals, planning and code review alongside Junie. Inside WebStorm, we used it to run a Claude agent on the frontend redesign. | The interface changes in pull request 8 |
| **DataGrip** | On December 20 we ran the generated query in a console connected to a blank in-memory SQLite database. | The [same SQL](tools/datagrip.py) returns 21 of 30 earlier casts and 3 of 10 latest casts, matching Python |

On December 16, Junie turned a read-only audit of the interface into a five-step plan. Each step had to start with a failing fictional test, and nothing could be built until we approved it. The audit had found one coral color standing for selected controls, casts inside the area and lost rounds.

[Pull request 8](https://github.com/Kanechiii/shift.gg/pull/8) took up parts of that plan. It gave controls and match data separate colors, kept the review guide reachable on narrow screens and set a 12-pixel minimum for interface text. We did not take all of it. The proposed logo and the separate evidence table were never built.

The repository also includes a Qodana configuration. We have not completed a live Qodana scan, so we claim no results from it.

## Try it in the fictional project

1. Follow [PyCharm setup](SETUP.md#reproduce-the-coaching-check-in-pycharm). Run **shift.gg Review Lab**. Compare the four rows above with the console or change the radius in the generated local notebook.
2. Run **shift.gg DataGrip** for the checked SQL. Use a blank in-memory SQLite console to inspect the two rows.
3. Run **shift.gg Demo** and choose **Pair examples**. Compare the marked rounds. In **Review questions**, choose **Outside the earlier range?** to inspect the seven latest exceptions.
4. Run **shift.gg Verify** to repeat the fictional regressions. See [what still needs checking](SETUP.md#still-to-check) for untested steps.

AI helped us design the shortcut and find counterexamples. The dashboard calculates locally and makes no AI requests. We used Junie for read-only review, Codex for implementation and tests, PyCharm Community's command-line tools for formatting and inspection, and OpenAI image generation for the fictional cover. We checked the notebook with an in-process Jupyter kernel and the SQL with SQLite and JDBC. Coach interpretation and release decisions stay with people.

## Offline lineup review

Codex helped implement the synthetic second team, responsive map and checks for disagreement between the fixture and build. OpenAI image generation produced two original portrait sheets and a matchup illustration. These depict invented characters. They have no connection to match participants. Only the standalone demo associates the illustrations with player handles. The current dashboard uses a separate set of ten original agent portraits, three map panoramas and floor textures generated with OpenAI. The app draws the cutaway outlines, labels, site bounds, team crests and rifle icon. The skill buttons use the existing Lucide icons. A human reviewer still needs to approve artwork and any release.

Codex also helped adapt the dashboard for a white background and add keyboard and touch previews. The browser tests use the fictional fixture to check that opening a result keeps its mark unchanged and that a portrait preview leaves other casts visible.

Codex helped add the theme switch and test it with generated matches. The picker and review share the theme in memory, including when a sample change fails.
