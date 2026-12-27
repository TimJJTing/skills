# Plan a rehearsal

Use Node.js 22.20 or later, Git, and an authenticated GitHub CLI on macOS or Linux.
Use GitHub CLI [2.48 or later](https://github.com/cli/cli/releases/tag/v2.48.0) for `gh api --slurp`.
Check that `gh pr checks --help` lists `--required` and the JSON fields `name`, `state`, `bucket`, `description` and `link`.
Work in a checkout with a GitHub.com `origin` and access to the target and pull refs.
Check the repository identity with `gh repo view --json nameWithOwner` and the remote configuration.
Use an explicit repository for each `gh pr view` and `gh pr diff`.
Run `node /path/to/scripts/merge-prs.mjs 41 42 43 --inspect` with the selected numbers.
For recovery include `--resume`. Inspect the reported PR heads and target at those exact commits.
Read the target’s `AGENTS.md`, contribution rules and CI workflow files.
If inspection reports an execution record, follow [recovery](recovery.md).
If it reports `stacks`, follow [stacks](#stacks).
Copy the returned `pins` object into the plan. If revisions change, inspect the new inputs before trusting them.

## Stacks

GitHub can merge a **Stack** in one all-or-nothing operation. This skill merges PRs one at a time, so a stack ends the run with or without `--in-order`.
Report each stack from bottom to top. Name its unselected PRs, because merging a PR on GitHub also merges everything below it.
Give the maintainer the commands from `error`. When `linked` is null, linking comes first and can change the target branches of the PRs.
Both commands need the [`gh stack` extension](https://github.com/github/gh-stack): `gh extension install github/gh-stack`.
Leave linking and merging to the maintainer.
If `outsideStacks` lists PRs, tell the maintainer to merge the stack first and then rerun with those numbers.

If `warnings` names a protected branch with its own open PR, the selected PRs land in that branch. Unless the project documents it as a long-lived branch, ask the maintainer whether that is intended before you continue.

A PR that contains another PR’s commits and has the same target is a **Prerequisite**. Handle it in the plan.

## Suggested order

Invoke `order-prs` with the selected numbers and the merge method. Ask it to return the **Suggested order**, the reasons, the orders it tried, missing prerequisites and the `pins`.
Compare its `pins` with the inspection. If they differ, inspect again and repeat the call.
Put the order in `priority` and a short version of the reasons in `reason`, even if it matches the typed order. Add the dependencies you verified to `dependencies`.
If it reports a missing prerequisite, tell the maintainer before you rehearse.

If `order-prs` is not installed, leave out `priority`. The runner then keeps the typed order and moves known prerequisites first.

## Plan file

Write JSON yourself in a private location. This example describes a Node project with two compatible PRs.

```json
{
  "pins": { "repo": "owner/repo", "branch": "main", "target": "target SHA", "heads": { "41": "first SHA", "42": "second SHA" } },
  "method": "squash",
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
- **Dependencies.** Read linked issues, API changes, commit ancestry and PR descriptions. Include only substantiated prerequisites. Sharing files alone proves nothing. Explain uncertain relationships and resolve material uncertainty with the maintainer. Identify missing PRs without adding them. The runner also checks ancestry and orders prerequisites first, preserving input order among ties. With `--in-order` it keeps the typed order and blocks each PR whose prerequisite comes later.
- **Checks.** Build each `argv` from the project’s documented commands. Include setup in both lists. Without the lists, the runner does the Git trials only. Each list starts in a fresh checkout with a private home and no inherited tokens. Each command runs without an implicit shell. Default timeout is 900 seconds. The runner’s own Git commands stop after 10 minutes and its `gh` commands after 2. Test all mandatory checks plus targeted behavior at each intermediate state. Run the complete applicable suite on the combined state, including prescribed builds, type checks, unit, integration and browser tests. Account for omissions and unavailable services as blockers in the review.
- **Reuse.** Only set `"inputs": "tree"` on every entry in a list if all its commands depend solely on unchanged tracked content and stable tools. Leave it out for history, environment, network or uncertain inputs. Reuse is limited to revalidation within one execution.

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
