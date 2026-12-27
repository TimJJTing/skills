# Verify each direct merge against the rehearsal

GitHub’s [direct merge request](https://docs.github.com/en/rest/pulls/pulls#merge-a-pull-request) can require a specific PR head, but it cannot require a specific target commit.
We accept that a concurrent update can change the target between the final check and the merge.
Explain that risk before the first write because one merge can land on an untested target.

## Scope of the rehearsal

Support merge commits and squash merges.
Follow the project’s merge policy and ask once if the intended method remains unclear.
Use the same method throughout the rehearsal and execution.
Defer rebase because [GitHub changes commit identities and can drop empty commits](https://docs.github.com/en/pull-requests/reference/pull-request-merges#rebase-and-merge-your-commits).

If a selected PR would cause an [indirect merge](https://docs.github.com/en/pull-requests/reference/pull-request-merges#indirect-merges) of an unselected PR, identify that PR and block execution.
Require explicit selection and verification of the affected PR because GitHub can mark it merged even when its own protections were unmet.

## Stacks

Leave merging a [stack](../../skills/development/GLOSSARY.md) to [GitHub](https://docs.github.com/en/pull-requests/reference/stacked-pull-requests), which handles the selected PR and everything below it together, including any merge queue.
Direct merges can stop partway. After the lowest PR lands, GitHub rebases the next one, and its new head no longer matches the rehearsal.
Stop during inspection so the maintainer does not wait for a rehearsal that cannot lead to a merge.

When PRs would work better as a stack, `order-prs` can offer to create one.
That changes target branches and can force-push contributors’ branches, so list every change and wait for an explicit yes.
Offer it only in a direct run. A `merge-prs` run keeps branches unchanged, even with `--merge`.

Recognize a stack from GitHub’s own data or from a PR that targets the branch of another open PR.
Without a link on GitHub, ignore an unselected PR whose branch is protected, and any PR from the default branch.
For example, a release PR from `develop` to `main` does not stack the feature PRs that target `develop`.
A protected topic branch looks the same, so warn where the changes would land.

## Before and after each merge

The agent checks GitHub eligibility and sends each authorized merge request directly.
The runner verifies pinned Git revisions and records the next attempt locally. It has no GitHub client.
Use Git for ancestry and contents. Use GitHub for PR state, rules, approvals, checks and the reported merge commit.

Refresh the target, PR heads, rules, reviews, required checks and eligibility after local checks and immediately before each request.
Bind the review to each approving reviewer and reviewed revision observed during rehearsal.
Check individual approvals again before each write, even if the overall review decision stays the same. If an approval disappears, stop for reassessment even when GitHub allows merging without it.
If GitHub is still computing mergeability, retry the read a limited number of times.
Refresh the entire remaining selection after waiting. Stop if the state stays unknown.
Send the expected PR head and the rehearsed merge method.
If GitHub accepted the request but its PR or branch read still shows the previous state, retry those reads briefly.
Never retry a merge request on the basis of a delayed read.
Confirm the result on GitHub and check the actual target, ancestry and contents against the rehearsal.
Stop further writes on an unexpected change or an uncertain outcome.
If the selected revision landed on a different target, report the confirmed merge and the mismatch separately.
Rebuild the remaining sequence against the actual target before the next merge.

## Revalidation

Run the checks against the actual target after each landing. Matching trees alone do not establish that every input stayed the same.
For example, a build that uses [git describe](https://git-scm.com/docs/git-describe) can produce a different version even when the files match.
Make the target repository’s tags available when checks use commit history.
Rerun checks that depend on history or have uncertain inputs.
On a terminal hangup, cancel checks and release the lock. Stop background processes in each check’s process group when the command exits.
A process that leaves the group cannot be stopped this way. Stop waiting for its output shortly after the command ends, and warn that it may still run.
Always refresh GitHub eligibility and required check status.

If the run stops during a request, [reconcile the interrupted merge](0003-reconcile-interrupted-merges.md) before proceeding.
