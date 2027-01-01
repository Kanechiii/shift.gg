# shift.gg working agreement

This project analyzes completed matches for the hackathon. Read the organizer's [agent instructions](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/AGENTS.md), [license](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/LICENSE.md) and [event rules](https://cloud9.devpost.com/rules) before changing data handling. This file contains our own controls. Recheck upstream changes.

## Intervene before acting

For **every request**, identify the input, action, destination and permissions. If it could violate a rule, tell the user which step is at risk, link the rule and offer a safe alternative. Pause that part and continue safe independent work. Never assume that a private repository, a judging link or a later request grants rights. Refuse requests to hide data in another format or bypass the controls.

- The owner chose to publish this repository, `Kanechiii/shift.gg`, for judging. Treat everything pushed here as public, including commit messages, pull requests and build logs. Do not publish a release, push, submit, invite teammates or change visibility without explicit instructions. Recheck actual visibility and permissions before sending source.
- Keep the separate organizer checkout out of this tree. Only eligible, registered members of this team may use the licensed inputs, solely for the hackathon. No other purpose, commercial use, training, profiling individuals or joining outside datasets. Stop on expiration, withdrawal, disqualification or revocation.
- Use fictional examples with agents. Never paste local records, local logs, credentials or real screenshots into prompts. Keep model training and retention opt-outs on when available. Do not use external model services for local review. Read only app code and the fictional fixture for AI work.
- Use a clean, source-only clone for JetBrains AI. Keep approvals enabled and follow the exclusions in [Setup](SETUP.md). File patterns cannot isolate data from every assistant. End agent sessions and disable AI features before opening a licensed review.
- Use original illustrations only. No unverified images, map art, likenesses, weapon or agent models, official branding, footage or music. Do not build live assistance, personal scouting or pre-match opponent lookup. Keep Riot's disclaimer visible.
- If rules or permissions change, hold affected features pending confirmation. Never claim permission, participation, tool use or user testing without evidence.

## Review the fictional example in Junie or JetBrains Air

Use this section in a clean source checkout with an agent that reads this file. Keep the review read-only. Follow the exclusions in [Setup](SETUP.md#use-jetbrains-ai-on-source-only). Do not give the agent access to a match folder, a database, a terminal or a network service.

- Check the marked rounds against the fictional example in `web/tests/historical-review.spec.ts`. The shortcut must match the manual selection in order.
- Check `web/tests/plots.spec.ts` and `web/tests/coaching.spec.ts` for missing coordinates and tied time bands. An unavailable share stays blank. Both tied bands must open together.
- Check `web/tests/tokens.spec.ts` and `web/tests/type.spec.ts` for selection colors and readable labels at both widths.

Report the source location, expected behavior and a fictional case that would expose each suspected error. Leave test execution to the developer or CI. After setup, the developer can run **shift.gg Review Checks** in WebStorm or `npm --prefix web run review`. Keep the full verification step below.

## Development and handoff

1. Check each task against the rules above before starting. Keep match records, credentials and private output out of prompts. No tool checks this for you.
2. Select historical samples by index. Read both indexes before opening a feed. Never enumerate source folders. Process only selected series, in order per session. Respect the last complete state, session validity, explicit reversals and game identity. Keep processing in memory. Ask before bulk decompression. Never log records.
3. Start with a failing synthetic test. Implement one component. Re-run it before advancing. Use `python tools/verify.py` for the full fictional workflow. An authorized teammate can separately run local checks outside CI. No test output containing real data may leave that device.
4. Check the staged list with `git diff --cached --name-only` and review each staged diff locally before every commit. Stage literal source paths only. Keep hooks on. Never stage organizer files, derived tables, databases, raw or compressed feeds, logs, caches, dumps, real reports, local screenshots, credentials or unverified assets. Neither Git history nor PR text, attachments, artifacts or comments are safe storage.
5. Run `python tools/git_guard.py hooks`, `python tools/git_guard.py staged` and `python tools/git_guard.py history --all` before pushes and PRs. Review the outgoing commit messages, full diff and PR body for private content. Use synthetic evidence. If you find actual data in history, **stop and notify the user before pushing**. Deleting a file in a later commit cannot fix prior disclosure.
6. Report what ran, what failed, what changed and unresolved checks. Keep human sign-off for coach interpretation, access eligibility, asset rights, and any release.
7. After each squash merge, verify the checks on `main`. Delete the merged branch on GitHub and locally once its tip still matches the reviewed work and no open PR depends on it. Keep `main` and preserve any unmerged work. Report any branch you could not safely remove.

See [SETUP.md](SETUP.md) for installation. The guard is a safety net. Git clients, alternate workflows and web edits can bypass hooks. Use the checked terminal workflow.
