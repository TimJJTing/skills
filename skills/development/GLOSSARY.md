# Development

These terms describe how maintainers test pull requests (PRs) together before they merge them.

## Language

**Batch**:
The PRs a maintainer selects for one target branch in one repository.
_Avoid_: Queue, stack

**Prerequisite**:
A change that must already be on the target branch or come earlier in the **Batch** for a PR to work.

**Merge order**:
The sequence in which a maintainer plans to merge the PRs in a **Batch**.

**Suggested order**:
The **Merge order** that the skill recommends for a **Batch** after it compares the alternatives.
The maintainer decides whether to use it.
_Avoid_: Strategy, best order

**Stack**:
A chain of PRs in which each PR targets the branch of the PR below it. The lowest PR targets the branch that receives the changes.

**Rehearsal**:
A local test of a **Batch** in its proposed **Merge order**, starting from a specific target commit.
A rehearsal leaves GitHub unchanged.
_Avoid_: Dry run, preview

**Trial merge**:
An attempt to combine one PR with the result so far in a **Rehearsal**.

**Intermediate state**:
The project after one or more successful **Trial merges** and before the last PR in the **Batch**.

**Combined review**:
An assessment of how the PRs in a **Batch** work together and whether the result meets project standards and each PR’s requirements.

**Blocking finding**:
A review finding with evidence that changes in the **Batch** contradict a requirement or break a workflow.

**Verified batch**:
A **Batch** that passed all required checks in its **Rehearsal** and has no unresolved **Blocking finding**.
Verification covers the tested target commit, PR revisions, **Merge order** and merge method.

**Eligible PR**:
A PR that GitHub currently allows the maintainer to merge into the target branch under the project’s rules.

**Indirect merge**:
A merge that GitHub credits to a PR when its commits reach the target branch through another change.

**Confirmed merge**:
A merge that GitHub and the target branch history confirm for the selected PR revision.

**Uncertain merge outcome**:
A merge attempt for which the available evidence cannot establish whether the selected PR revision landed.

**Execution record**:
A record of the planned **Merge order**, revisions, merge attempts and known outcomes for one **Batch**.
