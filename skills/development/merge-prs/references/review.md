# Combined review

Use a fresh directory. The bundle contains the combined commit and its history.
Keep caller credentials, hooks and global Git drivers out of the review checkout.

```sh
env -i PATH=/usr/bin:/bin GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_ATTR_NOSYSTEM=1 GIT_TEMPLATE_DIR= \
  "$(command -v git)" -c core.hooksPath=/dev/null clone -b combined /private/review.bundle /private/combined
```

Confirm that `HEAD` matches the final trial commit.
Review the entire change from the report’s `target` commit to `HEAD`, including interactions absent from individual PR diffs.

Find each PR’s intended behavior in its issue or specification. If neither exists, use its description and documented intent.
Flag remaining gaps and ask for clarification only if they affect the verdict.
Give `code-review` the fixed target commit, clean combined checkout, and intended behavior with sources for **each** PR.
Use the fallback below only if that skill is missing, the agent cannot start sub-agents, or the call fails.
A small change, cost or a general preference against sub-agents is not a reason to use the fallback.

1. **Standards.** Compare each affected area to documented project rules. Cite violations separately from judgment calls.
2. **Spec.** Check every PR’s requirements against the combined behavior. Identify omissions, unintended scope and contradictions.

Always trace changed interfaces to their callers, shared data and workflows. Explain what breaks, where and under which input.
Treat a demonstrated contradiction as a blocker even with passing tests. Give a concrete follow-up check for each suspected risk.

## Quick review

Only `--quick-review` in the current invocation selects this. It answers one question: does the code do what each PR description says?
Read each description and compare it with that PR’s changes in the combined checkout.
Report anything the description promises that is missing or works differently, and any significant change that it does not mention. Cite the file and line.
Record the result for every PR in `spec`. Put each contradiction in `blockers`. Leave out `standards` and `interactions`.
The rehearsal and its checks stay the same. Tell the maintainer that project standards and interactions across PRs were not reviewed.

## Review file

Write a new JSON file. Replace the example values with this run’s evidence.

```json
{
  "reviewId": "copy the exact reviewId from the rehearsal",
  "standards": "Rule sources and findings",
  "spec": "Requirements and findings for every PR",
  "interactions": "Cross-PR scenarios examined and their outcomes",
  "blockers": []
}
```

List every unresolved blocking finding or missing required result in `blockers`.
Compare tests and CI changes with the original target.
If coverage falls, add `coverage` with a `reason`. Set `justified: true` only when the PR message or code itself reasonably explains why.
Otherwise explain the gap and wait for the maintainer’s confirmation before setting `confirmed: true`.
Mandatory checks still apply. A changed selection, method, plan, order or revision requires a fresh rehearsal and review.
Check individual approvals even when the overall decision stays the same.
If an approval disappears, stop and reassess the PR before reviewing the batch again.

## CI failures

Report each skipped job by name and state. Give the reason or say it is unknown.
Check the workflow and job link when names repeat. Report neutral results separately.
Use only exceptions from the current review. Disregard a stale review and reassess the failures.
If a mandatory check did not run, record the gap as a blocker even when GitHub permits merging.
Inspect failing checks individually. Use run details, job logs or provider annotations.
When confident the failure is independent of the code, show the evidence and ask whether to **continue**, **abort**, or **finish the rehearsal**.
For example, the provider may report exhausted quota before the job started. A timeout alone leaves the cause unknown.

- **Continue** keeps the original mode. For each accepted external failure, add an entry to `externalCI` in the review with its exact `ci[].id`, a `reason` and `confirmed: true`. If the ID is missing, leave the merge blocked. Report the failure. GitHub rules and required checks still apply.
- **Abort** stops immediately. Report outstanding work and clean up temporary files.
- **Finish the rehearsal** runs remaining safe local checks and review without further merges.

Keep unrelated test failures separate. A new failed run needs its own assessment.
If a failure appears during execution, stop writes and follow [recovery](recovery.md).
