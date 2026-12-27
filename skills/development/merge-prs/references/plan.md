# Plan a rehearsal

Run `node /path/to/scripts/merge-prs.mjs 41 42 43 --inspect` in the target checkout with the selected numbers.
For recovery include `--resume`. Follow [recovery](recovery.md) for an execution record and [stacks](#stacks) for a stack.
The runner needs Node.js 22.20+, Git and authenticated GitHub CLI on macOS or Linux.

If inspection reports invalid PRs, check the available PRs and their linked issues for missing prerequisites.
Put confirmed dependencies in a [plan file](#plan-file) with just `dependencies`. Repeat `--inspect` with `--plan /private/plan.json`.
Report all selection problems together and stop. For other inspection errors, report the cause and stop.

Use the returned `pins.repo` with `gh pr view -R` and `gh pr diff -R`. Resolve the merge method from the allowed `methods` and project policy.
Read the target’s instructions and CI workflows at `pins.target`. Inspect each PR at the head in `pins.heads`.
Copy `pins` into the plan. If any revision changes, repeat inspection before using the results.

## Stacks

A **Stack** ends the run with or without `--in-order`. GitHub handles the stack, including any merge queue.
Report each stack from bottom to top. Name its unselected PRs, because merging a PR on GitHub also merges everything below it.
Give the maintainer the commands from `error`. When `linked` is null, linking comes first and can change the target branches of the PRs.
Both commands need the [`gh stack` extension](https://github.com/github/gh-stack): `gh extension install github/gh-stack`.
Leave linking and merging to the maintainer.
If `outsideStacks` lists PRs, tell the maintainer to merge the stack first and then rerun with those numbers.

If `warnings` names a protected branch with its own open PR, the selected PRs land in that branch. Unless the project documents it as a long-lived branch, ask the maintainer whether that is intended before you continue.

If #42 contains the head of #41 and both target the same branch, record #41 as a **Prerequisite** of #42 in the plan. Containment alone does not make a **Stack**.

## Suggested order

Pass the selected numbers, merge method, inspection `pins` and PR evidence to `order-prs`. Ask for the **Suggested order**, reasons, orders tried, dependencies and missing prerequisites.
Compare the returned `pins` with the inspection. On stale or different revisions, inspect again and repeat the call.
Put the order in `priority` and a short version of the reasons in `reason`, even if it matches the typed order. Add the dependencies you verified to `dependencies`.

If `order-prs` is not installed, omit `priority`. The runner follows known prerequisites and keeps the typed order among ties.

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
- **Dependencies.** Use the evidence returned by `order-prs`. When working without a suggestion, inspect linked issues, API changes, commit ancestry and PR descriptions yourself. Resolve contradictions with the maintainer. Report missing prerequisites and leave selection to the maintainer. The runner also checks ancestry. With `--in-order` it blocks each PR whose prerequisite comes later.
- **Checks.** Build each `argv` from the project’s documented commands. Include setup in both lists. Without the lists, the runner does the Git trials only. Each list runs PR code with the host’s permissions in a fresh checkout with a private home and no inherited tokens. Test all mandatory checks plus targeted behavior at each intermediate state. Run the complete applicable suite on the combined state, including prescribed builds, type checks, unit, integration and browser tests. Account for omissions and unavailable services as blockers in the review.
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
