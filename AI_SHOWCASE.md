# How two rounds changed our review workflow

**Roundnote · Category 1 · Best AI-Powered Workflow Story**

A coach sees area use fall from 70% to 30% in our fictional example. Which two rounds should they watch? Our first version took seven actions to make a brief. An AI-assisted revision finds the same two examples in one click and explains the selection.

## What the agents did

We used OpenAI Codex agents for separate tasks. One reviewed the coaching question, one designed the evidence flow, and others implemented sample selection, round pairing and Git checks. Independent reviewers tried to break each change with invented inputs. We kept match interpretation and release decisions with people.

The key design choice was to make the shortcut reproducible. **Pair examples** takes the first in-area observation from the earlier game with the most hits, then the first outside observation in the latest game. If either is missing, the shortcut stays hidden. A coach can inspect every round and override the selection.

## Checking the explanation

Codex added a fictional test in which a cast is reversed. The importer removed the point but still counted the game as having position coverage. It now checks surviving events before counting coverage. Another test with tied start times showed that sorting game IDs could create a false trend. Roundnote withholds the comparison when the order is uncertain.

In **Review questions**, choose **What changed?** and **Review exceptions**. The seven fictional exceptions open directly. The [browser test](web/tests/scouting.spec.ts) repeats this across four questions and checks that the page makes no requests.

A pooled average can hide variation. Choose **Outside the earlier range?** The latest fictional share of 30% falls below all three earlier games (60–80%). Choose **Inspect 7 exceptions** to check the evidence. [Tests](web/tests/periods.spec.ts) keep the scale fixed and withhold the automatic recommendation after a coach moves the area.

## Testing a coaching suggestion

Could a single cast change the conclusion? In the fictional case, moving one latest cast across the boundary gives 20% or 40%. Both stay below 60–80%. **Open practice pair** then finds two casts at 14.6 seconds without changing the coach’s marks. [Browser tests](web/tests/coaching.spec.ts) check the supporting rounds and printed brief.

A [test Codex wrote](web/src/coaching.test.ts) exposed a tie between two equal timing gaps. Decimal subtraction picked the later round. Comparing integer microseconds restored the earliest pair. The coach decides whether the difference was intentional.

## What Junie caught

In a read-only review, Junie predicted a misleading 100% headline. We reproduced it with three fictional earlier casts and two latest casts without reliable positions. All three earlier casts helped define the area. None could verify whether it repeated. The [browser regression](web/tests/plots.spec.ts) now requires a dash for the latest share and **0/2 reliable** in the brief. A separate [test](web/tests/periods.spec.ts) checks that moving the area removes directional findings and keeps its exploratory label in print.

Junie also flagged a timing tie. On fictional Forge attack, two time bands each contained 12 casts. **Review timing** opened only the first 12. We reproduced the gap in Chromium and changed the link to open all 24 in round order. The [test](web/tests/coaching.spec.ts) also checks that clearing the filter restores all 33 rounds.

## What PyCharm caught

We ran the PyCharm Community formatter on 15 Python files and its inspection profile on an isolated copy of the importer and local server. PyCharm warned that the current round could be absent when handling a reversed event. An annotation alone left the warning in place. An explicit presence check and named game and round IDs cleared it on the next inspection. The reversal tests passed again.

An independent agent also reproduced a canceled game carrying its old inventory into a restart. We added a failing fictional regression, cleared only the canceled game’s state, then rechecked session boundaries. Separately, the private reference check caught a feed marker that had a full-state flag but no snapshot. We now preserve the previous actual snapshot and still reject explicitly invalid sessions.

PyCharm also flagged a possibly unassigned variable in the [verifier](tools/verify.py). The error path already exited. While testing it, Codex found a separate problem. Python accepted `--ref` as a shortcut for the private check. A [test with a temporary folder](tests/test_setup.py) reproduced it. We required the full `--reference` flag, made the control flow explicit and reran inspections. The warning cleared. **Roundnote Verify** in PyCharm runs the fictional checks by default.

## Reproduce the result

Open the offline example from [Setup](SETUP.md). For November 6, inspect the date, select **Inside area** and mark the first round. Repeat for November 16 with **Elsewhere**, then open **Review brief**. Reload and select **Pair examples**.

| Scripted path | Actions | Result in five fresh runs |
| --- | ---: | --- |
| Manual | 7 | Round 12 on November 6 and round 15 on November 16 |
| Pair examples | 1 | The same two rounds in the same order |

These counts measure interface actions in a scripted fictional case. Coach speed and decision quality still need a teammate walkthrough. The [browser regression](web/tests/historical-review.spec.ts) compares both briefs directly.

## Boundaries and evidence

- See [Verification](VERIFICATION.md) for checks and limitations.
- AI assisted development. The dashboard calculates results locally and makes no AI requests.
- We used PyCharm Community’s command-line formatter and inspections, Codex for implementation and tests, and OpenAI image generation for the fictional cover. We checked Junie’s static findings with fictional regressions.
