# How two rounds changed our review workflow

**Roundnote · Category 1 · Best AI-Powered Workflow Story**

A coach sees area use fall from 70% to 30% in our fictional example. Which two rounds should they watch? Our first version took seven actions to make a brief. An AI-assisted revision finds the same two examples in one click and explains the selection.

## What the agents did

We used OpenAI Codex agents for separate tasks. One reviewed the coaching question, one designed the evidence flow, and others implemented sample selection, round pairing and Git checks. Independent reviewers tried to break each change with invented inputs. We kept match interpretation and release decisions with people.

The key design choice was to make the shortcut reproducible. **Pair examples** takes the first in-area observation from the earlier game with the most hits, then the first outside observation in the latest game. If either is missing, the shortcut stays hidden. A coach can inspect every round and override the selection.

## Checking the explanation

Codex added a fictional test in which a cast is reversed. The importer removed the point but still counted the game as having position coverage. It now checks surviving events before counting coverage. Another test with tied start times showed that sorting game IDs could create a false trend. Roundnote withholds the comparison when the order is uncertain.

In **Review questions**, choose **What changed?** and **Review exceptions**. The seven fictional exceptions open directly. The [browser test](web/tests/scouting.spec.ts) checks all four questions, changes the sample and verifies that the interaction sends no requests.

## What PyCharm caught

We ran the PyCharm Community formatter on 15 Python files and its inspection profile on an isolated copy of the importer and local server. PyCharm warned that the current round could be absent when handling a reversed event. An annotation alone left the warning in place. An explicit presence check and named game and round IDs cleared it on the next inspection. The reversal tests passed again.

An independent agent also reproduced a canceled game carrying its old inventory into a restart. We added a failing fictional regression, cleared only the canceled game’s state, then rechecked session boundaries. Separately, the private reference check caught a feed marker that had a full-state flag but no snapshot. We now preserve the previous actual snapshot and still reject explicitly invalid sessions.

## Reproduce the result

Open the offline example from [Setup](SETUP.md). For November 6, inspect the date, select **Inside area** and mark the first round. Repeat for November 16 with **Elsewhere**, then open **Review brief**. Reload and select **Pair examples**.

| Scripted path | Actions | Result in five fresh runs |
| --- | ---: | --- |
| Manual | 7 | Round 12 on November 6 and round 15 on November 16 |
| Pair examples | 1 | The same two rounds in the same order |

These counts measure interface actions in a scripted fictional case. Coach speed and decision quality still need a teammate walkthrough. The [browser regression](web/tests/historical-review.spec.ts) compares both briefs directly.

## Boundaries and evidence

- [Index review](prompts/index-review.md), [evidence review](prompts/evidence-review.md) and [release review](prompts/release-review.md) are reusable prompts. Each works with invented inputs. [Verification](VERIFICATION.md) records the checks and limitations.
- AI assisted development. The running dashboard performs local calculations. It does not call a model or send matches to an AI service.
- The JetBrains contribution was PyCharm’s formatter and inspections. We used Codex for agent work and OpenAI image generation for the fictional cover. We did not use Junie or Air.
