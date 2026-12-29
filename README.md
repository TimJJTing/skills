# Skills

Use these skills to think through a problem or test GitHub pull requests together.
Each skill gives an AI agent instructions for one task.
You can use them with Codex, Antigravity CLI, Claude Code and other agents.

[Install](#install-the-skills) · [Thinking](#thinking) · [Skill calls](#skill-calls) · [Development](#development) · [Manage installed skills](#manage-installed-skills)

## Install the skills

You need [Node.js](https://nodejs.org) 22.20 or later.

1. Open a terminal in your project folder.
2. Run the following command.

   ```bash
   npx skills add TimJJTing/skills
   ```

3. Select any combination of [skills](#list-of-skills).
4. If the installer asks for the installation scope, select **Project** or **Global**.
5. Select the agents that you use.
6. If the installer asks for the installation method, select **Symlink**.
7. Confirm the installation.

**Project** makes the skills available only in this project. **Global** makes them available in all your projects.

Install `socrates-asks` and `socrates-wraps-up` together for a [full interview report](#socrates-interview).

## List of skills

### Thinking

Use these skills for any type of problem. For example, find what a product must do before you write its requirements.
The [diagram of skill calls](#skill-calls) shows which skills can call other skills. The [glossary](skills/thinking/GLOSSARY.md) explains the terms.

#### Choose a thinking skill

- **[thinking-guide](skills/thinking/thinking-guide/SKILL.md)**: (Thinking map) Suggests where to start and when to change course.
- **[socrates-asks](skills/thinking/socrates-asks/SKILL.md)**: Guides you through a difficult decision until you have a method you can test.
- **[socrates-wraps-up](skills/thinking/socrates-wraps-up/SKILL.md)**: Gives you a full report of a Socratic interview, including what remains open.

Only you can start `thinking-guide` and `socrates-asks`. You can also request a report directly.

| Task | Claude Code and Antigravity CLI | Codex |
| --- | --- | --- |
| Choose a starting point | `/thinking-guide` | `$thinking-guide` |
| Start a [Socratic interview](#socrates-interview) | `/socrates-asks` | `$socrates-asks` |
| End the Socratic interview and get the full report | `/socrates-wraps-up` | `$socrates-wraps-up` |

You can [save the guide’s suggestions](#save-your-thinking-map) and return to them later.
For help with one task, choose a skill below.

#### Reasoning

- **[find-goal](skills/thinking/find-goal/SKILL.md)**: Helps you separate your goal from the first solution that comes to mind.
- **[frame-question](skills/thinking/frame-question/SKILL.md)**: Turns a vague problem into a clear question with an answer you can check.
- **[sort-facts](skills/thinking/sort-facts/SKILL.md)**: Separates what you know from what you assume.
- **[ask-why](skills/thinking/ask-why/SKILL.md)**: Helps you find the cause of a recurring problem.
- **[bare-minimum](skills/thinking/bare-minimum/SKILL.md)**: Helps you find the smallest version of something that still does its job.
- **[test-assumption](skills/thinking/test-assumption/SKILL.md)**: Helps you design a small test before you spend time or money on a plan.

#### Design thinking

- **[empathize](skills/thinking/empathize/SKILL.md)**: (Empathize) Helps you record what people say and do, or plan how to observe them.
- **[define-problem](skills/thinking/define-problem/SKILL.md)**: (Define) Helps you describe a person, their need and what you learned from their experience.
- **[ideate](skills/thinking/ideate/SKILL.md)**: (Ideate) Helps you find different ways to meet a need before you judge them.
- **[prototype-idea](skills/thinking/prototype-idea/SKILL.md)**: (Prototype) Helps you make a simple experience that someone can try to answer one question.
- **[test-prototype](skills/thinking/test-prototype/SKILL.md)**: (Test) Helps you plan a trial or learn from what people do and say during it.

#### Computational thinking

- **[decompose-problem](skills/thinking/decompose-problem/SKILL.md)**: (Decomposition) Helps you divide a problem into parts and combine their answers.
- **[find-patterns](skills/thinking/find-patterns/SKILL.md)**: (Pattern Recognition) Helps you see what repeats and where a pattern fails.
- **[abstract-problem](skills/thinking/abstract-problem/SKILL.md)**: (Abstraction) Helps you make a model that keeps the details that can change your answer.
- **[design-algorithm](skills/thinking/design-algorithm/SKILL.md)**: (Algorithmic Design) Helps you write a procedure that another person can follow without code.
- **[find-known-method](skills/thinking/find-known-method/SKILL.md)**: (Method recognition and transfer) Helps you check whether a familiar method fits a new situation.
- **[evaluate-method](skills/thinking/evaluate-method/SKILL.md)**: (Evaluation) Helps you check results, reliability and cost as cases change or grow.

<a name="thinking-map"></a>

#### Skill calls

Read each arrow from left to right as **can call**.
The arrows show which skills can help during an interview. Your [thinking map](#save-your-thinking-map) shows which steps to try in order.
For example, `test-prototype` can call `prototype-idea` if you need something to try.
If you already have a prototype, you can go straight to planning the trial.

Each skill works on its own. Install a related skill if you want your agent to use it in the same interview.
The two shapes with rounded ends mark skills that only you can start.

```mermaid
---
config:
  flowchart:
    padding: 10
    nodeSpacing: 22
    rankSpacing: 44
---
flowchart LR
    accTitle: Which thinking skills can call other skills?
    accDescr: Arrows show optional calls. Only you can start thinking-guide and socrates-asks. The guide recommends skills and waits.

    test-prototype --> prototype-idea --> ideate --> find-goal
    test-prototype --> test-assumption
    frame-question --> find-goal
    frame-question --> sort-facts

    socrates-asks([socrates-asks]) --> socrates-wraps-up
    socrates-asks --> test-assumption
    socrates-asks --> find-goal
    socrates-asks --> sort-facts
    socrates-asks --> frame-question

    design-algorithm --> decompose-problem --> frame-question
    find-known-method --> abstract-problem --> find-patterns --> sort-facts
    evaluate-method --> frame-question
    define-problem --> empathize --> sort-facts
    define-problem --> frame-question

    %% Keep the three skills with no calls on one row.
    noCalls["No skill calls"] ~~~ thinking-guide([thinking-guide]) ~~~ ask-why ~~~ bare-minimum
    style noCalls fill:none,stroke:none
```

`thinking-guide`, `ask-why` and `bare-minimum` have no calls to or from other skills.
The guide suggests a path for your problem and waits for you to choose a skill.

#### Save your thinking map

You can install `thinking-guide` alone. Describe your situation to the guide.
Ask for Markdown with a Mermaid diagram, an offline HTML notebook, or both.

1. Open your notebook in a browser.
2. Select a step to record observations, decisions and trial results.
3. Download a new copy before you close the page.
4. Give that copy to `thinking-guide` in a new conversation.
5. Ask it to check the path again.

The browser keeps changes only on the open page. The downloaded notebook includes your private notes and earlier recommendations.

#### Socrates interview

Use `socrates-asks` for a difficult problem or a decision that is hard to change.
The interview takes more time than a single technique. It helps you examine your reasons and test a method. You make the decisions.

Say “Could we stop now?” to end the interview at any time.
On its own, `socrates-asks` gives you a recap.
If you also install `socrates-wraps-up`, your agent gives you a full report when the interview ends.
You can save the report as text, a [visual report](#visual-report), or both.

##### Visual report

Ask `socrates-wraps-up` to save the visual report when the interview ends. Open the HTML file in your browser. It works offline and sends no data.

In this example, gallery visitors leave before they hear the first chord. The artist wants to test whether a soft sound every 10 seconds will encourage visitors to stay.

**What it stands on** shows which facts and assumptions support your choice. Select an assumption to see what changes if it is wrong.

![The map links the sound cue to the 90-second interval between chords and the assumption that visitors will stay for the chord.](docs/images/visual-report-map.png)

**How you got here** shows how each question changed your thinking. Follow the arrows from the first idea to the test.

![The artist starts with a bigger sign, considers how long visitors wait, and decides to test a sound cue with 12 visitors.](docs/images/visual-report-journey.png)

### Development

These skills help you check and integrate software changes.

- **[merge-prs](skills/development/merge-prs/SKILL.md)**: Tests selected GitHub pull requests together and can merge them in order after verification.
- **[order-prs](skills/development/order-prs/SKILL.md)**: Suggests an order to merge pull requests, and can help you to stack them.

#### Test pull requests together

Use `merge-prs` to find conflicts and broken workflows before you merge the first pull request (PR).
Use macOS or Linux with Git, Node.js and the [GitHub CLI](https://cli.github.com/).
Open a checkout whose `origin` points to the GitHub.com repository.

| Task | Claude Code and Antigravity CLI | Codex |
| --- | --- | --- |
| Rehearse | `/merge-prs 41 42 43` | `$merge-prs 41 42 43` |
| Rehearse and merge | `/merge-prs 41 42 43 --merge` | `$merge-prs 41 42 43 --merge` |
| Review less | `/merge-prs 41 42 43 --quick-review` | `$merge-prs 41 42 43 --quick-review` |
| Keep your exact order | `/merge-prs 42 41 43 --in-order` | `$merge-prs 42 41 43 --in-order` |

Replace the numbers with PRs for one target branch. The target branch receives the changes.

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
It also stops if a PR is part of a [stack](skills/development/GLOSSARY.md). Your agent explains how to merge the stack on GitHub.

The target branch can change during a merge.
Earlier PRs can stay merged if a later merge stops.

#### Get only an order

Use `order-prs` to get an order without a rehearsal. You can also ask your agent which PR to merge first.

| Task | Claude Code and Antigravity CLI | Codex |
| --- | --- | --- |
| Suggest an order | `/order-prs 41 42 43` | `$order-prs 41 42 43` |

Your agent reads the PRs on GitHub and compares merge orders with Git.
It explains the order and lists conflicts without running project checks.
If a [stack](skills/development/GLOSSARY.md) is better, the skill can offer to create one.
It lists each change to your branches first. It waits for your approval.

#### Resume an interrupted merge

Your agent saves progress locally when you start a merge.
Use the original checkout.
Give the same PR numbers in the original order.
The skill keeps the order that it saved.
Ask the agent to resume the interrupted run.
Add `--merge` again to authorize further merges.

## Manage installed skills

Add `-g` to the update and remove commands if you selected **Global**.

### Update the skills

Run the following command.

```bash
npx skills update
```

### Remove a skill

Replace `skill-name` with the name of the skill to remove.

```bash
npx skills remove skill-name
```

## License

You can use these skills under the [MIT License](LICENSE).
