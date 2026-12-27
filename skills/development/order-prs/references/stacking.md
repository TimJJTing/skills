# Offer a stack

Only offer a stack on a direct run. Keep the suggested order if the offer fails or the maintainer declines.

## Check the proposed branches locally

Rule out forks, omitted members and multiple linked stacks. Keep an existing linked stack intact at the bottom with all entries open.
Use a private clone with `--no-checkout`. Check every source against its pinned head. Before checkout, isolate local Git from caller credentials, hooks, templates and system and global Git configuration. Remove the clone on exit.

Work from the target upward. The proposed base for each higher PR is the local branch immediately below it.

1. Check `git diff --quiet <base>...<head>` for **every** branch, even if no rewrite is needed. Exit 0 means the retargeted diff is empty. Stop on an empty diff or Git error.
2. Keep a branch that already contains its proposed base. Keep the bottom branch unless a newer starting point is needed for replay.
3. For a rewrite, predict the desired tree with `git merge-tree --write-tree <base> <head>`. Start the rebuilt branch at the proposed base. Replay only its own commits, excluding the original target and all original lower heads. This example rebuilds #42 above #41.

```sh
git switch -C topic-42 "$base"
git rev-list --reverse --topo-order --no-merges "$head42" "^$target" "^$head41" |
  git cherry-pick --stdin --allow-empty --empty=drop
```

4. Compare `git rev-parse HEAD^{tree}` with the predicted tree. Verify that the branch still differs from its base. Stop on conflict, an empty branch or a mismatch, including lost edits from merge commits. Report the affected PR and files.

## Ask before changing GitHub

List each old and new base and every branch to rebase and force-push. Explain that checks can restart and approvals may need renewal.
Wait for explicit approval. Refresh the PRs, stack membership, targets and heads. Any change to the revisions or plan requires a new local check and fresh approval.

Push only rebuilt branches, together in one atomic request with a lease for each original head. This example updates one branch.

```sh
git push --atomic --force-with-lease="topic-42:$head42" origin topic-42
```

After a successful push, or if none was needed, use GitHub's `gh stack link --base main 41 42` with the actual target and PRs bottom first.
Read back every head, target and stack position. On partial failure, report what changed. Offer restoration only for branches still at the pushed heads, with leases and separate approval.
On success, give `gh stack merge` with the highest selected PR number. Leave merging to the maintainer.
