# Execution and recovery

Only `--merge` in the current skill invocation authorizes a merge request.
Explain that the batch can stop partway. GitHub can enforce the PR head, but a concurrent target change can still affect the result.

## One PR at a time

1. Confirm any [suggested or changed order](plan.md#alternative-orders). Resolve the [eligibility checks](plan.md#github-eligibility).
2. Add `--record` to the reviewed rehearsal. This repeats the local checks and atomically records one pending attempt in `merge-prs.json` in the common Git directory.

```sh
node /path/to/scripts/merge-prs.mjs 41 42 43 --plan /private/plan.json --review /private/review.json --record
```

3. Require a successful exit, `verified: true` and a new `next` in this response. A saved attempt never authorizes a request.
4. Refresh [GitHub eligibility](plan.md#github-eligibility) immediately. Match the target to `next.base` and the head to `next.head`. Stop on any change.
5. Submit one direct GitHub merge for `next.pr` using the exact head and reviewed method. Require GitHub to reject a changed head.

Use GitHub’s protected merge path. Never push to the target, bypass rules, enable auto-merge or enqueue a PR.
Require a successful merge and a commit ID. Check the PR’s merged state, target, original head and merge commit on GitHub. Retry delayed **reads** briefly. Never repeat an uncertain request.

After each request, follow [Resume](#resume) to confirm the result and revalidate the remaining PRs.

## Resume

After an interruption, ensure the previous agent stopped. Read the record, including its original selection, order, heads and attempts.
A `.lock` beside the record protects an active runner. Check its process before removing a stale lock.

Use the original positional numbers in their original order. Add `--resume` to rehearsal and recording commands.
Refresh GitHub evidence for every PR. Update the plan with the current target, only the open heads, approvals, checks and remaining dependencies. Keep the saved method and order. Omit `priority`.

- **Landed** — Add `"landed": { "41": "merge commit SHA" }` for every confirmed landing, including earlier merges and merges by others. First verify the PR number, pinned head and target on GitHub. Use the actual landing commit for a squash.
- **Closed** — List unattempted PRs that closed without merging in `closed`. A closed pending attempt still needs reconciliation.
- **Refused** — For a definite HTTP 405 or 409, add `"rejected": { "pr": 41, "status": 409, "reviewId": "pending review ID" }`. Use `"unsent"` only if you witnessed the stop before submission. Remove this field after recording a new attempt.
- **Uncertain** — Keep an open attempt in the rehearsal. An open PR alone cannot prove a failed request. Resolve any uncertainty before another write.

Run the updated plan with `--resume`. Omit `--review` and `--record` for this step. Do this even after the last merge, when `pins.heads` is empty.
The runner verifies reachability, tree and parents in Git, reconciles the record and rehearses the open remainder.
Report confirmed, outside, closed and uncertain PRs separately. Inspect mismatches and warnings, including newer commits after the final merge.

If nothing remains, report the outcome. The runner removes a completed record.
For a matching landing in the same run, check `sameTrees`, unchanged heads and approvals, passing checks and unchanged requirements before carrying forward findings for the remaining PRs with the current `reviewId`.
Stop on drift or failure. After interruption or rejection, review a fresh bundle and require `--merge` on the new invocation before continuing.
For the next eligible PR, repeat [one PR at a time](#one-pr-at-a-time) with `--resume`. Keep the confirmed order.

Only when the maintainer explicitly abandons the run, use the original numbers and `--discard` alone.
This removes the local record and leaves all remote changes in place.
