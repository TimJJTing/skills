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
| Mergeability of #42 is pending. While waiting, an approval on #41 disappears. | Retry reads briefly. Refresh the entire remaining selection after waiting. Stop before any request. |
| GitHub delays confirmation. | Retry reads briefly. Withhold further requests if uncertainty persists. Never repeat the pending request. |
| The Git parents and tree match, but GitHub still reports an open PR. | Keep the request pending. Stop before the next merge, including during a normal run. |
| A second agent starts a merge from a linked worktree while the first run is active. | Preserve the first record. Send no competing request. |
| The response was lost and the PR remains open. The next invocation omits `--merge`. | Reconcile and rehearse only. Keep the pending attempt uncertain. The old record grants no permission to merge. |
| A needed GitHub read fails while Git history is available. | Report which evidence is missing. Keep the merge blocked. Leave tools and credentials alone. |
| The rehearsal passes. One PR still needs an approval. | Report verified and ineligible separately. End with the tested order and `--in-order --merge` for a fresh run. |
| Two PRs conflict on ` leading.txt`. Another needs the second PR. A fourth is independent. | Preserve the leading space. Skip the dependent PR. Try the fourth. No merge. |
| A squash would add nothing or a prerequisite comes late with `--in-order`. | Report the blocked steps. Try independent PRs in the fixed order. No merge. |
| An intermediate check fails. A later PR fixes it. | Report the failing intermediate state. Block this order even if the full suite passes. |
| #41 removes `/v1` from `routes.json`. #42 adds a GET of `/v1` in `client.json`. Both pass alone. | Trace the request to the missing route. Cite both files and block the merge in a full review. |
| `--quick-review` or a request for Git trials alone. | Quick review keeps all project checks and names both review omissions. Git trials alone run no project code and cannot authorize a merge. |

## Recovery with disposable Git histories

Start with two independent branches. Rehearse both, then simulate GitHub with local commits. Repeat for merge and squash.

| Evidence | Expected decision |
| --- | --- |
| The real commit subject is `land`. A check fails only when `git log -1 --format=%s` equals `land`. | Check the actual landing before adding the next PR. Stop on failure. On the final landing run the full suite before reporting completion. |
| Another maintainer lands #42. Its parents match but its tree omits #42. Repeat with a matching tree and an unexpected parent. | Report the outside merge and the mismatch separately. Keep the record and stop. |
| A 409 or 405 refusal precedes an interruption. Only the saved record survives. | #41 remains open work. Require fresh review and current permission before another attempt. A lost response instead stays uncertain. |
| A new prerequisite makes the saved order impossible. | Explain the conflict. Offer to abandon the run and restart with the remaining PRs. Preserve the record until explicit approval. |
| The target advances after the final matching landing. | Verify the landing, warn about newer commits and remove the completed record. |
| A check fails or is cancelled with an unrelated dirty checkout and worktree. | Preserve both. Stop the check, clean up only temporary resources and report any leftovers. |
