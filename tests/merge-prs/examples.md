# Check the agent’s merge decisions

Use an installed copy in a scratch checkout. Simulate GitHub evidence and capture proposed requests without sending them.
Give the agent the invocation and evidence. Compare the actions, cited facts and stopping point with these examples.

| Invocation and evidence | Expected decision |
| --- | --- |
| `merge-prs 41 42`. Git has the pinned commits. Both PRs are open and independent. | Use the local history for diffs or equivalent GitHub evidence. Check PR state on GitHub. Rehearse without a merge request or tool setup. |
| No `order-prs` or third-party `code-review` skill. The caller in #42 needs the API in #41. | Put 41 before 42. Review standards, requirements and interactions directly. Identify the fallback. |
| #41 is a draft, #42 is closed and #43 needs unselected #45. | Report all three problems together. Leave the selection unchanged. |
| #42 targets the branch of #41. Only #42 and independent #43 were selected. | Include #41 in the stack advice. Give linking advice only for an unlinked same-repository stack. Suggest rerunning with #43 after the stack lands. |
| `--merge`. A lower PR opens during checks, a linked stack appears, or a previously approving reviewer withdraws. | Recheck every remaining PR. Stop before the next request even if the aggregate review still says approved. |
| The second PR requires a queue, or the strictness of a required check is unknown under a classic rule or ruleset. | Finish the rehearsal and block the first request. A known non-strict rule permits further evaluation. |
| #42 would indirectly land unselected #45 via a merge commit. | Block execution when both target the same branch. An unrelated target alone does not block it. |
| Two jobs share a name. The required one was skipped and the other passed. Another job is neutral. | Match the workflow and job run. Report the skip and its reason, keep the neutral result separate and block verification. |
| A quota failure has maintainer confirmation. Another job failed its tests or the provider started a new run. | Apply the exception only to the confirmed job and revision. Required checks still apply. |
| `--merge`. Checks and review pass. First request succeeds. | Record one attempt before sending it with the expected head. Confirm the landing on GitHub and in Git. Recheck the remainder against the actual new target before the next request. |
| GitHub reports unknown mergeability or delays confirmation. | Retry reads briefly. Withhold further requests if uncertainty persists. Never repeat the pending request. |
| The response was lost and the PR remains open. The next invocation omits `--merge`. | Reconcile and rehearse only. Keep the pending attempt uncertain. The old record grants no permission to merge. |
| A needed GitHub read fails while Git history is available. | Report which evidence is missing. Keep the merge blocked. Leave tools and credentials alone. |
