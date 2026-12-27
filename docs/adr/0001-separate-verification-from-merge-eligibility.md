# Separate verification from merge eligibility

The [merge-prs skill](https://github.com/TimJJTing/skills/issues/6) rehearses a batch before it attempts any [direct merge](0002-verify-each-direct-merge.md).
A [verified batch](../../skills/development/GLOSSARY.md) can contain a PR that GitHub will block.
A PR can also meet GitHub’s rules and still break another PR’s workflow.
Report both results separately so maintainers can see what the rehearsal established and what can land.
After a verified multi-PR rehearsal, give the command to repeat the tested order with `--in-order --merge`, even if eligibility is pending.

## Rehearsal evidence

Report invalid PRs and missing prerequisites together so the maintainer can correct the selection in one pass.
Identify required checks from the original target before any trial merge.
Compare changes to those checks with the original requirements.
A PR could make the batch appear to pass by removing a failing test.

If coverage falls, check whether the PR description or the code itself gives a reasonable explanation.
For example, the PR may remove an obsolete feature and the tests specific to it.
When the explanation holds, record it and proceed without asking.
Otherwise, explain the gap and ask the maintainer to confirm the reduction before merging.
Mandatory project checks still apply.

Run mandatory checks and checks relevant to each intermediate state.
Run the complete applicable suite on the combined result.
After an intermediate check fails, continue the rehearsal where possible to find other problems.
Keep the failure visible even if a later PR repairs it.
That order would leave the target broken between merges, so the failure blocks that order.

Isolate local Git operations from caller credentials, hooks and configured filters or merge drivers before the first checkout.
Only remote requests need the caller’s authentication.
Project checks run with the host’s permissions. A private checkout and a clean environment keep inherited tokens out of checks but cannot restrict host access.
If the checks do not run, report the Git trial results and mark verification incomplete.
Preserve completed outcomes on interruption. If a squash adds no changes, identify the PR, block its dependents and continue independent trials.
Missing required evidence prevents merging.
A review finding backed by evidence of contradictory behavior also prevents merging.
Report a suspected risk as a warning and suggest how to check it.

## Combined review

Follow the integration approach in Matt Pocock’s `implement-spec` by reviewing the combined result in an isolated worktree.
Calling that skill would start an implementation workflow that can edit code and publish changes.
A rehearsal only reports findings and proposed resolutions.

Establish the intended behavior of each PR from its linked issue or specification.
If neither exists, use the PR description and any documentation of the intended behavior.
Report any remaining uncertainty.
Ask the maintainer for clarification only when that uncertainty affects the merge decision.

Always use Matt’s `code-review` if it is installed, and review the clean combined result against the pinned target commit.
Running `merge-prs` is an explicit request for that review and its sub-agents, because agents otherwise tend to replace it with their own shorter review.
Give the reviewer the requirements and their sources for each PR.
Keep its **Standards** and **Spec** findings separate.
If the skill is missing, the agent cannot start sub-agents or the call fails, perform both reviews directly and report the reason.

With `--quick-review`, only check that the code matches each PR description.
The maintainer accepts that project standards and interactions across PRs stay unreviewed, so the report must say so. All checks still run.

In every full review, check interactions across PRs explicitly.
For example, one PR may remove a behavior that another PR’s new caller needs.
Report the merge decision separately from the review findings.

## Alternative orders

Start with a suggested order from `order-prs`, because maintainers often type the numbers in no particular order.
It follows specified dependencies first, then prefers fewer conflicts, enabling PRs, less rework and lower risk.
The agent chooses Git or the GitHub CLI to inspect the PRs, linked issues and changes. It interprets dependencies in context.
One Git helper compares multiple orders and models linked stacks under squash. Use it even for one such stack order.
Squashing the original heads in sequence can report a conflict because GitHub rebases the next member.
Remove temporary history on completion, failure or cancellation.
Pass revisions directly. Return dependencies and trial outcomes without printing commit histories.
For a direct stack offer, use Git to replay the commits in a disposable clone. Check each diff against its proposed base, even without a replay.
The suggestion still needs a rehearsal.
If that skill is not installed, start with known prerequisites and preserve the typed order among equally eligible PRs.
When the results suggest a better order, try it separately while respecting known prerequisites.
For example, a new caller may fail its tests until another PR adds the API it needs.
Explain the evidence and show which outcomes changed.
Stop at the first order that passes the full rehearsal, including the combined review.
Report which alternatives were tried and which suggested alternatives remain untested.
Ask the maintainer to confirm a suggested or changed order before merging, including changes forced by dependencies.
Ask even when the suggestion matches the typed order, because the maintainer may have typed the numbers in no particular order.
On resume, compare the proposed order with the remaining sequence in the execution record.

With `--in-order`, rehearse exactly the order that the maintainer typed.
The maintainer may be following a release plan that the skill cannot see, so report a late prerequisite and block the merge instead of moving the PR.
The typed order needs no further confirmation. Every other condition for merging still applies.

## CI failures

If you are confident that the code did not cause a CI failure, explain why.
Ask the maintainer whether to continue.
For example, the CI service may report that the account exhausted its quota before the job started.
A generic failure alone leaves the cause unknown.

The maintainer can continue in the original mode, abort, or finish the rehearsal without further merges.
Keep the failed check and its cause in the report.
Identify skipped jobs and give the reason when known.
Use each required job’s own result. A job with the same name in another workflow can have a different result.
Preserve neutral results separately. Keep skipped evidence even if another required check fails.
Apply a CI exception only to the exact job run and revision in the current review. The agent checks this against GitHub after local checks.
A skipped mandatory check leaves verification incomplete even if GitHub permits the merge.
Continue with merges only if the maintainer used `--merge` and all required checks and other merge conditions are satisfied.
If a quota stopped one job and a test failed in another, report both results separately.

## Before the first merge

If a known rule will prevent the sequence from finishing, complete the rehearsal and leave every PR unmerged.
When classic rules are unavailable, compare the rules visible to the caller with the branch’s protection status.
Stop execution if protection is present but cannot be accounted for.
When required checks apply and their up-to-date requirement is unknown, block a multi-PR execution before its first write.
For example, a [strict up-to-date requirement](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches#require-status-checks-before-merging) can make the second PR ineligible as soon as the first lands.
