# Execution and recovery

## Before writing

Only use this command for a current, explicit `--merge` request.
Confirm a suggested or changed order with the maintainer first.
Explain that PRs land one at a time and some can remain merged after a stop.
GitHub pins the PR head but the target can change between the last check and the request.
One merge can land on an untested target. The runner verifies the resulting history and contents after each merge.

```sh
node /path/to/scripts/merge-prs.mjs 41 42 43 --plan /private/plan.json --review /private/review.json --merge
```

Use the same plan, numbers and review as the rehearsal. Refresh the PRs and review sources if anything changed.
The runner repeats the trials, checks the review ID and revalidates remaining states against each actual target.
It submits only direct merges. Report any queue requirement, predictable partial execution or unselected indirect merge.
If protection details are missing, explain which checks the runner cannot verify. Resolve the access gap before merging.
The runner waits briefly for delayed GitHub reads. If the status stays unknown, stop and inspect GitHub before resuming.
Stop on any error. Never retry an uncertain write, bypass a protection or schedule an untracked merge.

## Resume

An interrupted execution can leave a private `merge-prs.json` in the repository’s common Git directory.
Use the same checkout and original PR numbers in the original order.
Ensure the prior run has stopped. Inspect the record for the remaining sequence and method.
The adjacent `.lock` file contains the process ID while a run owns the record.
If a hard interruption left a lock, verify the recorded process is gone and no other run is active before removing that stale lock.
Keep the execution record for reconciliation. The runner publishes complete records under the lock and clears interrupted staging files when it reacquires the lock.
Add `--resume` to inspection, rehearsal, review and execution commands.
Inspect `changedHeads`, `landedOutsideRun` and `closed`. Verify that the open PRs still meet their prerequisites.
Plan checks and dependencies for the open PRs in the saved order. Rehearse again and review a fresh bundle.
The saved order stays fixed without `--in-order`, a new suggestion or another order confirmation. Leave `priority` out of the plan.
If it no longer works because of a late prerequisite, a conflict or a failing check, explain why and offer to abandon the run.

- **Definite rejection.** An HTTP 405 or 409 leaves that PR in the sequence. Resolve the rejection and obtain a fresh review.
- **Uncertain outcome.** The runner can rehearse on the assumption that an open attempt did not land. All writes remain blocked.
  Check GitHub and target history with the maintainer. An open PR alone cannot settle a lost response.
  If the maintainer confirms the PR did not land and explicitly abandons the old run, discard its record and start a new batch with the open PRs.
- **Confirmed merge.** Report what landed. Inspect `mismatches` and the actual target before continuing.
  Report a warning if the target advanced after the final matching merge.

Require fresh `--merge` authorization on the resumed invocation before any further write.
After successful completion the runner removes the record. Keep the final report in the conversation.
Only on explicit abandonment, use the original numbers and `--discard` alone to remove the record.
Discard skips reconciliation and lists earlier attempts as uncertain. It leaves landed PRs in place.
