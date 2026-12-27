# Offer a stack

Use this procedure only after a direct `order-prs` run. The maintainer keeps the suggestion even if stacking stops.

## 1. Check the proposed chain

Use the PRs and stack entries from the GitHub reads. Stop with a reason for any fork, missing stack member or multiple linked stacks.
An existing linked stack must form the start of the proposed order, with every entry open and in its current position.

Run the comparison again for the suggested order alone, adding `--plan-stack`.
The helper checks each commit against the preceding result and compares the replayed tree with the merged tree.
If `stacking.possible` is false, give its `reason` and stop.
Each entry in `stacking.changes` identifies a PR whose branch needs a rebase, the commits to replay and the expected tree.

## 2. Get approval

List every PR whose target changes, with the old and new branch. The bottom PR targets the pinned branch.
Each higher PR targets the head branch of the PR below it.
List each branch that needs a rebase and force-push, including any change to the bottom branch.
Explain that replay replaces merge commits, checks may run again and approvals may need renewal.

Ask whether to link these PRs with exactly those changes. Stop unless the maintainer explicitly agrees.
Check `gh stack --help` after approval. If the official extension is missing, give `gh extension install github/gh-stack` and wait for installation.

Refresh the PRs, stack membership, targets and pins. Repeat step 1.
If the revisions or plan changed, show the revised offer and get fresh approval.

## 3. Rebuild branches

Skip to linking when no rebase is needed. Otherwise use a fresh clone in a private temporary directory. Remove it on exit.
Check that each source branch still points to its pinned head. Start the lowest rebuilt branch at the pinned target or the unchanged branch immediately below it.
Work upward. Start each subsequent branch at the local branch you just rebuilt.
Replay the listed commits in order. For example, to rebuild #43 above #42, use the corresponding branch names and commit IDs.

```sh
gh repo clone owner/repo /private/stack && cd /private/stack
git switch -C topic-43 origin/topic-42
git cherry-pick --allow-empty --empty=drop <commits-of-43>
```

With Git before 2.45, omit `--empty=drop` and use `git cherry-pick --skip` for a commit that becomes empty.
Compare `git rev-parse HEAD^{tree}` with the predicted `tree` after each branch.
A conflict, empty branch or different tree stops the entire push. Report the PR and affected files.

Push all rebuilt branches in one atomic request. Include one lease per branch with its original SHA from `pins.heads`.

```sh
git push --atomic --force-with-lease=topic-43:<head-of-43> origin topic-43
```

On failure, inspect remote heads and report the outcome before proposing another attempt.

## 4. Link and verify

Use PR numbers from bottom to top and the pinned target branch.

```sh
gh stack link --base main 41 42 43
```

Read the stack and PRs again with `gh`. Confirm the order, every head and each target against the approved result.
On partial failure, report which changes landed. Offer to restore branches only where the remote head still matches the commit you pushed. Use a lease for that commit and stop.
On success, give the maintainer `gh stack merge` with the highest selected PR number. Leave merging to them.
