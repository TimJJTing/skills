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

- **[thinking-guide](skills/thinking/thinking-guide/SKILL.md)**: (Thinking map) Helps you choose where to start and when to change course.

**Design thinking**

- **[empathize](skills/thinking/empathize/SKILL.md)**: (Empathize) Helps you record what people say and do, or plan how to observe them.
- **[define-problem](skills/thinking/define-problem/SKILL.md)**: (Define) Helps you describe a person, their need and what you learned from their experience.
- **[ideate](skills/thinking/ideate/SKILL.md)**: (Ideate) Helps you find different ways to meet a need before you judge them.
- **[prototype-idea](skills/thinking/prototype-idea/SKILL.md)**: (Prototype) Helps you make a simple experience that someone can try to answer one question.
- **[test-prototype](skills/thinking/test-prototype/SKILL.md)**: (Test) Helps you plan a trial or learn from what people do and say during it.

**Computational thinking**

- **[decompose-problem](skills/thinking/decompose-problem/SKILL.md)**: (Decomposition) Helps you divide a problem into parts and combine their answers.
- **[find-patterns](skills/thinking/find-patterns/SKILL.md)**: (Pattern Recognition) Helps you see what repeats and where a pattern fails.
- **[abstract-problem](skills/thinking/abstract-problem/SKILL.md)**: (Abstraction) Helps you make a model that keeps the details that can change your answer.
- **[design-algorithm](skills/thinking/design-algorithm/SKILL.md)**: (Algorithmic Design) Helps you write a procedure that another person can follow without code.
- **[find-known-method](skills/thinking/find-known-method/SKILL.md)**: (Method recognition and transfer) Helps you check whether a familiar method fits a new situation.
- **[evaluate-method](skills/thinking/evaluate-method/SKILL.md)**: (Evaluation) Helps you check results, reliability and cost as cases change or grow.

Use `socrates-asks` for a difficult problem or a decision that is difficult to change. It takes more time. Use one of the other skills when you need only that type of help.

Each skill works on its own. If you install related skills, your agent can use them in the same interview. For example, `frame-question` can use `find-goal` if you are unsure what you want.

### Development

These skills help you check and integrate software changes.

- **[merge-prs](skills/development/merge-prs/SKILL.md)**: Tests selected GitHub pull requests together and can merge them in order after verification.
- **[order-prs](skills/development/order-prs/SKILL.md)**: Suggests an order to merge pull requests, and can help you to stack them.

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

## Choose a thinking skill

Start `thinking-guide` with `/thinking-guide` in Claude Code or Antigravity CLI. Use `$thinking-guide` in Codex.
Describe your situation. Only you can start the guide. It shows you a map and waits for you to choose a skill.
You can install the guide alone.

Ask for Markdown with a Mermaid diagram, an offline HTML notebook, or both.
Open your notebook in a browser. Select a step to record observations, decisions and trial results.
Download a new copy before you close the page. The browser keeps changes only on the open page.
Give that copy to `thinking-guide` in a new conversation. Ask it to check the path again.
The notebook includes your private notes and earlier recommendations.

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
If you also install `order-prs`, the skill suggests an order. You confirm it before the first merge.
Without `order-prs`, the skill starts with your order and puts prerequisites first.
Add `--in-order` to keep the order that you type.
If that order cannot work, the skill tells you why and does not merge.
Project checks run code from the PRs with your local permissions.
Your agent runs the checks directly in a temporary checkout.
Ask for no checks to look only for Git conflicts. The skill then marks the batch as unverified.
If you install Matt Pocock’s `code-review` skill, `merge-prs` uses it for the full review.
It can start sub-agents, which takes more time. Without it, your agent does the review.
Add `--quick-review` to check only that the code does what each PR description says.

Only `--merge` authorizes merges.
The skill supports merge commits and squash merges.
It stops if GitHub requires a merge queue.
It also stops if a PR is part of a [stack](skills/development/GLOSSARY.md), and tells you how to merge the stack on GitHub.
The target branch can change during a merge.
Earlier PRs can stay merged if a later merge stops.

### Get only an order

Use `order-prs` to get an order without a rehearsal. You can also ask your agent which PR to merge first.

| Task | Claude Code and Antigravity CLI | Codex |
| --- | --- | --- |
| Suggest an order | `/order-prs 41 42 43` | `$order-prs 41 42 43` |

Your agent reads the PRs on GitHub and compares merge orders with Git.
It explains the order and lists conflicts without running project checks.
If a [stack](skills/development/GLOSSARY.md) is better, the skill can offer to create one.
It lists each change to your branches first. It waits for your approval.

### Resume an interrupted merge

Your agent saves progress locally when you start a merge.
Use the original checkout.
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
