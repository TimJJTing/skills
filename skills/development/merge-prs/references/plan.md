# Plan a rehearsal

Choose Git or the GitHub CLI for each fact. Git can show refs, history, files and diffs. GitHub supplies PR state, linked issues, reviews, rules and check results.
Use the GitHub repository on `origin`. Collect the full target commit ID and each selected head ID in `pins`.
Read the target’s instructions and CI workflows at that commit. Inspect PR descriptions, issues and diffs at the selected heads.
If a revision changes, refresh the evidence and repeat planning.

Report repeated numbers, unavailable PRs, drafts, closed PRs, incompatible targets, cycles and missing prerequisites together.
Keep the original selection. Stop on any selection problem or stack before running checks.

## Stacks

Check GitHub’s linked stacks by position. Count open members only. Check every page of PRs and reviews. One remaining open member can land normally.
For unlinked PRs, follow each target branch to the open PR whose head it is in this repository.
Stop at the default branch. If a branch repeats, report the cycle and give no stack commands.
For an unselected lower PR from a protected branch, stop at that branch and say where the changes land.
If its long-lived role is unclear, confirm the destination with the maintainer.

For each stack, name every member from bottom to top. Mark each unselected PR that would also land.
Leave linking and merging to the maintainer, even with `--merge` or `--in-order`.

- **Linked** — Give `gh stack merge` with the highest selected PR number.
- **Unlinked** — Give `gh stack link --base <target> <bottom> ... <top>` before the merge command. Explain that linking can change targets.
- **Fork** — Explain why linking cannot work. Suggest landing the lower PRs first and retargeting the fork.

For a mixed selection, list the independent open PRs to rerun after the stack lands.
If #42 contains the head of #41 and both target the same branch, record #41 as a **Prerequisite** of #42. Containment alone does not make a **Stack**.

## Suggested order

Pass the selected numbers, merge method, inspection `pins` and PR evidence to `order-prs`. Ask for the **Suggested order**, reasons, orders tried, dependencies and missing prerequisites.
Compare the returned `pins` with the inspection. On stale or different revisions, inspect again and repeat the call.
Put the order in `priority` and a short version of the reasons in `reason`, even if it matches the typed order. Add the dependencies you verified to `dependencies`.

If `order-prs` is not installed, omit `priority`. The runner follows known prerequisites and keeps the typed order among ties.

## Plan file

Write the inspected revisions into the plan. Include each approving reviewer and the revision they approved in `approvals`. Use an empty list when nobody approved.

```json
{
  "pins": { "repo": "owner/repo", "branch": "main", "target": "target SHA", "heads": { "41": "first SHA", "42": "second SHA" } },
  "method": "squash",
  "approvals": { "41": ["reviewer@first SHA"], "42": [] },
  "dependencies": [
    { "pr": 42, "needs": 41, "reason": "#42 calls the API added by #41" }
  ],
  "intermediate": [
    { "argv": ["npm", "ci"] },
    { "argv": ["npm", "run", "typecheck"] }
  ],
  "full": [
    { "argv": ["npm", "ci"] },
    { "argv": ["npm", "test"], "timeout": 1800 }
  ]
}
```

- **Method.** Use the project’s allowed `merge` or `squash` policy. Ask once if several choices remain. Rebase is unsupported.
- **Dependencies.** Use the evidence returned by `order-prs`. When working without a suggestion, inspect linked issues, API changes, commit ancestry and PR descriptions yourself. Resolve contradictions with the maintainer. Report missing prerequisites and leave selection to the maintainer. The runner also checks ancestry. With `--in-order` it blocks each PR whose prerequisite comes later.
- **Checks.** Build each `argv` from the project’s documented commands. Include setup in both lists. Without the lists, the runner does the Git trials only. Each list runs PR code with the host’s permissions in a fresh checkout with a private home and no inherited tokens. Test all mandatory checks plus targeted behavior at each intermediate state. Run the complete applicable suite on the combined state, including prescribed builds, type checks, unit, integration and browser tests. Account for omissions and unavailable services as blockers in the review.

## Alternative orders

These apply only to a new run without `--in-order`. The runner rejects another order when the order is fixed or saved.

If a trial reveals a specific ordering problem, keep the same positional numbers and set `"priority": [42, 41, 43]` and `"reason"` in the plan.
Preserve known prerequisites. For example, a failing caller might need an API earlier. Simply reversing incompatible edits usually leaves the conflict.
Rehearse each candidate separately from the original target. Keep the earlier failures in the report.
Stop after the first fully verified order or when the evidence suggests no more alternatives.
Show why the outcome changed. If the plan has `priority` or `orderChanged` is true, ask the maintainer to confirm the tested order before execution.
This includes a suggestion that matches the typed order and changes caused by declared or inferred prerequisites.
Record `"orderConfirmed": true` in the review only after confirmation.
On resume, the saved remaining sequence is the reference order.

## GitHub eligibility

Refresh these facts after local checks and again immediately before each request. Check **all remaining PRs**.
If GitHub is still computing a result, retry the reads briefly. Report each unresolved requirement as a blocker.
Keep the rehearsal verdict separate from eligibility.

- Match the repository, target, open non-draft PRs, heads and stack membership to the plan. Repeat [stack detection](#stacks).
- Check write permission, the allowed method, branch protection and rulesets. Stop on a required queue, scheduled auto-merge or unexplained protection. For several PRs, block execution if required checks demand an up-to-date branch or the policy is unknown.
- Check every approval against `approvals`, including the reviewer and approved commit. Stop on a withdrawal, replacement, missing review or requested changes even if the overall decision still says approved.
- Require mergeability and passing required jobs. Resolve other failures using [CI decisions](review.md#ci-failures). Record skipped mandatory jobs as review blockers and keep them visible in the report.
- For merge commits, match the commits each PR would introduce against other open PR heads with the same target. Block an indirect merge unless the other PR already landed or comes first in this verified order.
