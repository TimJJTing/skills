# Offer a stack

A **Stack** lets GitHub merge the PRs together or not at all, and works with a merge queue.
Creating one rewrites contributors’ branches, so offer it and wait.

## Offer

Use `stacking` from the suggested order. If `possible` is false, give the `reason` and end with the order alone.
Otherwise list every entry in `changes` before you ask:

- the PR whose target changes, with the old and new branch
- each branch with `rebase: true`, which gets new commits and a force-push. This replaces its merge commits.

Say that checks may run again and that approvals may need renewal if a rebase changes the diff.
Ask whether to create this stack. Only a yes to that list counts. If the maintainer declines, end with the suggested order.

## Create

Check for the official extension with `gh stack --help`. If it is missing, give `gh extension install github/gh-stack` and wait for the maintainer to install it.
Rerun the order script. If `pins` or `changes` differ from the approved list, show the new list and ask again.

**1. Rebase locally.** Skip to step 3 if no entry has `rebase: true`.
Work in a fresh clone in a private temporary directory, so the maintainer’s checkout stays unchanged.
Take the entries with `rebase: true` from bottom to top. Start each branch at the one below it: the local branch if you just rebuilt it, otherwise `origin/<branch>`. Start the lowest PR of the stack at the `target` commit in `pins`. Then replay its `commits` in the listed order.

```sh
gh repo clone owner/repo /private/stack && cd /private/stack
git switch -C topic-43 origin/topic-42
git cherry-pick --allow-empty --empty=drop <commits of #43>
```

`--empty=drop` needs Git 2.45. With an older version, run `git cherry-pick --skip` when a commit turns out empty.
After each branch, compare `git rev-parse HEAD^{tree}` with the `tree` of its entry. A difference means that the rebase lost or changed content, for example an edit made inside a merge commit.
If a commit conflicts or a tree differs, stop, delete the clone and report the PR and files. GitHub is still unchanged.

**2. Push all rebuilt branches at once.** Give each branch its own lease with the `head` from its entry.

```sh
git push --atomic --force-with-lease=topic-43:<head of #43> origin topic-43
```

If the push is rejected, someone changed a branch. Nothing was pushed. Start again from the order script.

**3. Link the PRs** from bottom to top. This changes their targets. Replace `main` with the branch in `pins`.

```sh
gh stack link --base main 41 42 43
```

If linking fails after a push, report it and offer to restore each branch to its old `head` with the same kind of push.
Check the target of each PR against `from`, because some may already have changed.

## Finish

Confirm the result: rerun the order script and check that `stacks` lists the PRs in order with a `linked` number and that `changes` is empty.
Report what changed. Give `gh stack merge` with the number of the highest PR for the maintainer to run.
