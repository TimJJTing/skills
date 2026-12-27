# Reconcile interrupted merges with GitHub

A connection can fail after GitHub accepts a merge but before the maintainer receives the result.
Keep a local [execution record](../../skills/development/GLOSSARY.md) so an interrupted run can recover without repeating a merge request blindly.

## Recovery

Record the planned order, method and revisions before execution.
Record each attempt before sending the request and update the outcome after confirmation.
The agent checks GitHub for merge IDs and closures. Compare every landing with the rehearsed tree and expected parents, including merges by others.
Allow one active merge run per checkout and its linked worktrees, with at most one pending request.
A local record alone never proves the agent sent the request.
Publish complete records atomically so a failed write leaves the last complete record intact.
When discarding a record without reconciliation, leave prior outcomes unconfirmed.
When the maintainer invokes the skill again, compare the record with [GitHub’s PR state](https://docs.github.com/en/rest/pulls/pulls#get-a-pull-request) and the actual target history.
A PR can have a test merge commit before it lands, so a commit ID alone cannot establish success.
For a squash merge, check the resulting commit on the target because the original PR head can be absent from its history.
If the revision landed but the response was lost, report what landed without claiming that this run caused the merge.

Report confirmed merges, uncertain outcomes and remaining PRs separately.
Surface a pending record before inspection or rehearsal.
Save a definitive HTTP 405 or 409 refusal immediately. Keep that PR in the remaining sequence across sessions. Require a new review before retrying it.
A lost response leaves the attempt uncertain. An open PR alone cannot establish that the request failed.
Allow read-only rehearsal of open PRs while reconciling an uncertain response. Do not resubmit the request.
On resume, check unattempted PRs for merges by others and for closures. Rehearse the open remainder.
Stop further writes while any outcome is uncertain.
Rehearse the remaining PRs against the current target. If the saved order fails, explain why and offer to abandon the run.
Recovery and rehearsal can proceed without new authorization.
Require `--merge` on the new invocation before any further merge request.
The record describes what happened in a prior session and carries no permission to write.

## Retention

Keep the execution record private and local while recovery remains necessary.
Remove the record after successful completion or when the maintainer explicitly abandons the run.
If the target advances after the final matching merge, report that change and remove the completed record.
Leave the final report in the conversation.
