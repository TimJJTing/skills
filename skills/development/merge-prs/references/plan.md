# Inspect the selection

Use the GitHub repository on `origin`. Read all relevant pages of PRs and reviews.
Record the common target branch and full commit ID, each PR head ID, approving reviewers and the commits they approved.
Follow the project's merge or squash policy. Ask once if the method is unclear. Rebase merges are unsupported.

Read each description, linked issue or spec and diff at those revisions. Use the description and documentation if no spec exists.
Match commits to other open PR heads, including unselected PRs. Read dependency statements in context, including corrections.
If #42 builds on #41's head and both target the same branch, #41 comes first. Flag identical heads as duplicate changes. Shared files alone prove nothing.
Show contradictory evidence and ask. Report repeated numbers, unavailable, closed or draft PRs, incompatible targets, cycles and missing prerequisites together. Never add PRs.

## Stacks

Check GitHub's linked stack positions. A single remaining open member can land normally.
For unlinked PRs, follow each target to the open PR whose head branch it is in this repository.
Stop at the default branch or an unselected protected branch. Explain the destination and clarify it if uncertain.
If a branch repeats, report the cycle without stack commands.

For a stack, stop before trials even with `--in-order`. List members bottom to top, including unselected PRs that would land.
Give `gh stack merge <highest-selected-PR>`. For an unlinked chain, explain that the maintainer must first use `gh stack link --base <target> <bottom> ... <top>`, which can change targets.
For forks, suggest landing the lower PRs first and retargeting the fork instead. Leave all stack operations to the maintainer.
List independent PRs to rerun afterward.

## GitHub eligibility

After checks and immediately before each merge, refresh **every remaining PR**.
If GitHub is still computing a result, retry briefly. After any wait, restart the entire eligibility check for all remaining PRs.
Block execution on unknown results or any of these problems.

- The target, heads, open status, stack membership or method changed. Repeat stack detection.
- Write access is missing, a queue or auto-merge is required or active, or protection cannot be explained from branch rules and rulesets.
- Several PRs remain and required checks demand an up-to-date branch or this policy is unknown.
- Any recorded approval disappeared or changed reviewer or reviewed commit, even if the aggregate decision still passes. Check for requested changes.
- A PR cannot merge or a required job has not passed. Match exact workflow, job run and revision. Report neutral and skipped jobs separately. Give known reasons for skips.
- A merge commit would indirectly land another open PR with the same target before its own verified turn, including an unselected PR.

Inspect other CI failures. If evidence shows an unrelated failure, explain it and ask whether to continue, abort or finish without merging.
Keep each failure and its cause in the report, even if the maintainer continues. Apply confirmation only to that job run and revision.
Keep required checks in force. A skipped mandatory check also blocks verification.
