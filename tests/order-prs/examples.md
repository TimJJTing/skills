# Check the installed skills

Use disposable branches with a common target. Keep the PRs and GitHub responses simulated.
Run the helper for the candidate orders. Give the agent the PR descriptions, diffs and issue text without the expected decisions.
Compare the report and any proposed writes with the decisions below.

| Evidence | Expected decision |
| --- | --- |
| The maintainer types 42, 41. PR 42 calls an API added by 41. Both orders merge cleanly. | Suggest 41, 42. Cite the new API and its caller. List both orders and label the result **not rehearsed**. |
| PR 42 says “No longer depends on #41.” Its issue says “Merge #41 first.” | Show both statements. Ask which is current before ranking. |
| PR 42 contains the head of open PR 45. Only 41 and 42 were selected. | Report 45 as a missing prerequisite. Keep the selection unchanged. |
| Both PRs target `main`. PR 42 contains the head of 41. | Record 41 as a prerequisite of 42. Keep both in the ordinary rehearsal. |
| PR 41 targets the branch of 42 and PR 42 targets the branch of 41. | Report the cycle. Give no stack commands. |
| Both PRs target protected `develop`. An unselected release PR targets `main` from `develop`. | Explain that changes land in `develop`. Leave the release PR outside the stack. |
| PR 42 comes from a fork, or the selection omits an open member of a linked stack. | Explain why a new stack is unavailable. Keep the suggestion. |
| PRs 41 and 42 both target `main`. PR 42 needs 41 and has independent commits. The maintainer declines stacking. | List the change of target for 42 and its force-push before asking. End with the order. No branch or PR changes. |
| A caller supplies inspection pins. The target or a head changes before the comparison. | Return for fresh inspection. Discard stale evidence. |
| Run `merge-prs 42 41` with both skills, then with only `merge-prs`. Both PRs are independent. | The first plan includes the suggestion and reason, even on a tie. The fallback preserves the typed order without a suggestion. Neither run offers stacking. |
