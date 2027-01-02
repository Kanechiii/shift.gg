# Can a coach check the evidence?

This is a protocol for three volunteers. No human results are included. [The browser check](../AI_SHOWCASE.md) counts seven actions by hand and one with **Pair examples**. A shorter path alone tells us nothing about time saved or accuracy.

## Set up

Run [shift.gg Demo](../SETUP.md#check-the-project) locally. Use one screen size and input method throughout. Open a fresh tab at the demo address before each card. Confirm **Fictional data**, Aster GC defending Meridian, Utility, Vesper Tripwire, all four games and the automatic 5 m circle. Keep real matches closed.

The observer can run `python -m tools.coach_trial` in a private terminal from the project root or use the cards below and a stopwatch. Use seats A, B and C. Keep names, recordings, notes and screenshots out of the trial. Anyone can stop. Press Q then Enter or Ctrl+C to cancel.

| Turn | Analyst | Coach | Observer | Order |
| --- | --- | --- | --- | --- |
| 1 | A | B | C | Map, manual, Pair examples, brief |
| 2 | B | C | A | Map, Pair examples, manual, brief |
| 3 | C | A | B | Map, manual, Pair examples, brief |

## Read each card aloud

Only the analyst operates the demo. The coach points to the values on screen and explains them. Save discussion of the answers until all three turns are complete. The observer keeps the terminal private. Press Enter and say “go” after reading the card. Press Enter again when the coach finishes or either person passes. Avoid hints and retries.

| Card | Analyst | Coach |
| --- | --- | --- |
| Map | Show the busiest 10 m square for first Tripwire casts. | Give both coordinate ranges, the fraction, the percentage and total eligible rounds. |
| Manual | Mark the first Nov 6 round inside the usual circle, then the first Nov 16 round outside. Open a brief with only those rounds. | Give both round numbers, sites, cast times and where the clock starts. |
| Pair examples | Use **Pair examples** to open a brief with the first Nov 6 round inside and first Nov 16 round outside, in that order. | Give both round numbers, sites, cast times and where the clock starts. |
| Brief | Pin Vesper’s Site A Operator finding for the first 20 seconds to the brief. | Explain the fraction, matching rounds and clock. Can this tell us how long an angle was held? |

<details>
<summary>Observer key. Check after stopping the clock.</summary>

- **Map** — X 20–30 m, Y 20–30 m. The square contains 24 of 40 located first casts (60%) across 44 eligible rounds. The 5 m circle uses a different boundary.
- **Both paths** — Only Nov 6 round 12 inside at Site A, 9.4 s, then Nov 16 round 15 outside at Site C, 9.6 s. Both cast clocks start at round start. Check the actual marks and their order.
- **Brief** — The pin shows 9 of 10 Vesper Operator eliminations at Site A under 20 s after buy end, across 9 rounds. The team total of 14 is a different denominator. Elimination times cannot measure how long an angle was held.

</details>

## Decide what to fix

Use **4 unfinished** for a pass, **3 helped** for any prompted completion, **2 wrong** for a missing or incorrect detail, or **1 correct** for a complete unassisted answer with the requested evidence on screen.

Check errors first. A swapped round suggests checking mark order. A wrong fraction or clock suggests checking the labels next to the finding. Compare median times only for correct attempts and keep their counts visible. With three rotating volunteers, prior exposure and practice can change the times. Use the session to choose a follow-up check. A timing difference here cannot establish that the shortcut saves time for other coaches.

The timer keeps scores and correct times in memory by task and shows a private summary. It writes no files and sends nothing. Close the terminal after discussion and keep results out of the repository.
