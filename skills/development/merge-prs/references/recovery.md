# Merge one PR at a time

Only `--merge` in the current invocation permits a request. Explain that earlier merges can remain if the batch stops.
GitHub can enforce the PR head, but the target can advance between the last read and the merge.

## Save progress

Use the original checkout's common Git directory (`git rev-parse --git-common-dir`).
Before execution or recovery, claim `merge-prs.lock` there with an exclusive `mkdir`. If it exists, stop unless you can confirm the previous run ended. Release your own lock on exit.
Recheck `merge-prs.json` under the lock. Follow [Resume](#resume) for an existing batch.

For a new execution, save the selection, approved order, repository, branch, method, target, heads and expected trees before the first request.
Keep the record private and local. Replace it atomically after each outcome.

## Execute

1. Recheck [eligibility](plan.md#github-eligibility) for every remaining PR. Stop on drift, uncertainty or a blocker.
2. Save one pending attempt with the PR, current target, expected head and tree.
3. Send one direct request, for example `gh api --method PUT "repos/$repo/pulls/$number/merge" -f sha="$head" -f merge_method="$method"`. Never bypass rules, enqueue, enable auto-merge or push the target.
4. [Confirm the outcome](#confirm-the-outcome) before continuing. Stop on refusal, uncertainty, mismatch or failed checks.
5. Rehearse the remaining PRs on the actual new target. Reuse review findings only for unchanged heads, requirements, approvals and matching trees in this run.

## Confirm the outcome

Apply these rules immediately after each request and when resuming, including merges by others.

- **Refused** — For a definite HTTP 405 or 409, clear the pending attempt and save the PR as remaining work immediately. Do the same for a request known to be unsent. Require fresh review before retrying.
- **Landed** — Confirm the merged state, target branch, original head and actual merge commit on GitHub. Retry delayed reads briefly. After a lost response, report what landed without claiming who merged it.
- **Uncertain** — If the evidence remains inconclusive, keep the attempt pending. An open PR alone cannot prove failure. Allow read-only rehearsal. Never repeat the request or send another while uncertain.

Fetch the target. Verify the confirmed commit is reachable. Compare `git show -s --format='%T %P' <landing>` with the saved tree and expected parents.
The first parent must be the preceding landing or the original target. A merge commit also needs the exact PR head as second parent. A squash has one parent.
Record confirmed merges and mismatches separately. Stop on unexpected history or contents.

Run intermediate checks on the actual landing before adding another PR. Run the full applicable suite on the final landing.
Save the results. Stop on failure or unexpected target movement. If the target advanced after the final matching landing, warn about the newer commits.

## Resume

With exclusive access, check the repository and original selection. If either differs, report the unfinished batch and stop.
[Confirm the outcome](#confirm-the-outcome) of each prior attempt and check unattempted PRs for outside merges or closures.
Recheck prerequisites. Rehearse and review the open remainder in the saved order. Only a new invocation with `--merge` authorizes further merges after interruption.
If the saved order no longer works, explain why and offer to abandon the run and restart with the remaining PRs.

## Finish

Report confirmed merges, outside merges, closures, uncertain outcomes and remaining work separately.
Remove the record only after success or explicit abandonment. Abandonment leaves remote changes in place and unresolved outcomes unconfirmed.
