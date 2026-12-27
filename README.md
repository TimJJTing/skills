# Skills

A skill is a set of instructions for an AI agent. It tells the agent how to do one type of task.

This is a collection of skills. You can use them with Codex, Antigravity CLI, Claude Code, and other agents.

## List of skills

### Thinking

These skills help you to think about a problem, make a plan, and make a decision. Use them for any type of problem. Find what a product must do before you write its requirements, for example.

- **[socrates-asks](skills/thinking/socrates-asks/SKILL.md)**: Asks you questions about a difficult problem until you have a method that you can test.
- **[socrates-wraps-up](skills/thinking/socrates-wraps-up/SKILL.md)**: Ends a Socratic interview and gives you the full report, including what remains open.
- **[find-goal](skills/thinking/find-goal/SKILL.md)**: Helps you to find what you really want, apart from the first solution that you think of.
- **[frame-question](skills/thinking/frame-question/SKILL.md)**: Helps you to change a vague problem into a clear question with an answer that you can check.
- **[sort-facts](skills/thinking/sort-facts/SKILL.md)**: Helps you to divide what you know from what you only assume.
- **[ask-why](skills/thinking/ask-why/SKILL.md)**: Helps you to find the cause of a problem that occurs again and again.
- **[bare-minimum](skills/thinking/bare-minimum/SKILL.md)**: Helps you to find the smallest version of something that still does its job.
- **[test-assumption](skills/thinking/test-assumption/SKILL.md)**: Helps you to make a small test before you spend much time or money on a plan.

Use `socrates-asks` for a difficult problem or a decision that is difficult to change. It takes more time. Use one of the other skills when you need only that type of help.

Each skill works on its own. If you install related skills, your agent can use them in the same interview. For example, `frame-question` can use `find-goal` if you are unsure what you want.

### Development

These skills help you check and integrate software changes.

- **[merge-prs](skills/development/merge-prs/SKILL.md)**: Tests selected GitHub pull requests together and can merge them in order after verification.

## Install the skills

You must have [Node.js](https://nodejs.org) 22.20 or a later version on your computer.

1. Open a terminal in the folder of your project.
2. Run this command:

   ```bash
   npx skills add TimJJTing/skills
   ```

3. Select any combination of skills. If you select `socrates-asks`, we recommend `socrates-wraps-up` for a full report.
4. If the installer asks for the installation scope, select **Project** or **Global**.
5. Select the agents that you use.
6. If the installer asks for the installation method, select **Symlink**.
7. Confirm the installation.

**Project** makes the skills available only in this project. **Global** makes them available in all your projects.

## Socrates interview

You make the decisions. `socrates-asks` helps you examine what you think and why. Then it helps you build and test a method. The [glossary](skills/thinking/GLOSSARY.md) explains the terms.

Only you can start `socrates-asks`. It works on its own and gives you a recap of what became clear.

If you also install `socrates-wraps-up`, your agent gives you the full report when the interview ends. You can save it as text, a [visual report](#visual-report), or both. You can also request the report directly.

| Task | Claude Code and Antigravity CLI | Codex |
| --- | --- | --- |
| Start the interview | `/socrates-asks` | `$socrates-asks` |
| End the interview and get the full report | `/socrates-wraps-up` | `$socrates-wraps-up` |

Say “Could we stop now?” to end the interview and get your recap or full report.

### Visual report

Ask `socrates-wraps-up` to save the visual report when the interview ends. Open the HTML file in your browser. It works offline and sends no data.

In this example, gallery visitors leave before they hear the first chord. The artist wants to test whether a soft sound every 10 seconds will encourage visitors to stay.

**What it stands on** shows which facts and assumptions support your choice. Select an assumption to see what changes if it is wrong.

![The map links the sound cue to the 90-second interval between chords and the assumption that visitors will stay for the chord.](docs/images/visual-report-map.png)

**How you got here** shows how each question changed your thinking. Follow the arrows from the first idea to the test.

![The artist starts with a bigger sign, considers how long visitors wait, and decides to test a sound cue with 12 visitors.](docs/images/visual-report-journey.png)

## Test pull requests together

Use `merge-prs` to find conflicts and broken workflows before you merge the first pull request (PR).
Use macOS or Linux with Git, Node.js and the [GitHub CLI](https://cli.github.com/).
Sign in with `gh auth login`.
Open a checkout whose `origin` points to the GitHub.com repository.

| Task | Claude Code and Antigravity CLI | Codex |
| --- | --- | --- |
| Rehearse | `/merge-prs 41 42 43` | `$merge-prs 41 42 43` |
| Rehearse and merge | `/merge-prs 41 42 43 --merge` | `$merge-prs 41 42 43 --merge` |
| Review less | `/merge-prs 41 42 43 --quick-review` | `$merge-prs 41 42 43 --quick-review` |
| Keep your exact order | `/merge-prs 42 41 43 --in-order` | `$merge-prs 42 41 43 --in-order` |

The target branch receives the changes.
Replace the numbers with PRs for one target branch.
A [rehearsal](skills/development/GLOSSARY.md) leaves GitHub unchanged.
The skill can move a PR if another PR must merge first.
Add `--in-order` to keep the order that you type.
If that order cannot work, the skill tells you why and does not merge.
Review the code and commands before you run checks.
Use an isolated test environment where PR code cannot access merge credentials.
Without one, the skill reports Git conflicts and leaves the batch unverified.
If Matt Pocock’s `code-review` skill is installed, `merge-prs` uses it to review the combined changes.
It can start sub-agents, which takes more time. Without it, your agent does the review.
Add `--quick-review` to check only that the code does what each PR description says.

Only `--merge` authorizes merges.
The skill supports merge commits and squash merges.
It stops if GitHub requires a merge queue.
It also stops if a PR is part of a [stack](skills/development/GLOSSARY.md), and tells you how to merge the stack on GitHub.
The target branch can change during a merge.
Earlier PRs can stay merged if a later merge stops.

### Resume an interrupted merge

Give the same PR numbers in the original order.
The skill keeps the order that it saved.
Ask the agent to resume the interrupted run.
Add `--merge` again to authorize further merges.

## Manage installed skills

Add `-g` to the update and remove commands if you selected **Global**.

### Update the skills

Run this command:

```bash
npx skills update
```

### Remove a skill

Run this command. Replace `skill-name` with the name of the skill.

```bash
npx skills remove skill-name
```

## License

You can use these skills under the [MIT License](LICENSE).
