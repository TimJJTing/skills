# Skills

A skill is a set of instructions for an AI agent. It tells the agent how to do one type of task.

This is a collection of skills. You can use them with Codex, Antigravity CLI, Claude Code, and other agents.

## Install the skills

You must have [Node.js](https://nodejs.org) 22.20 or a later version on your computer.

1. Open a terminal in the folder of your project.
2. Run this command:

   ```bash
   npx skills add TimJJTing/skills
   ```

3. Select the skills that you want.
4. If the installer asks for the installation scope, select **Project** or **Global**.
5. Select the agents that you use.
6. If the installer asks for the installation method, select **Symlink**.
7. Confirm the installation.

**Project** makes the skills available only in this project. **Global** makes them available in all your projects.

### Install the Socrates pair

`socrates-asks` works on its own. It summarizes how your thinking changed and lists what became clear.

Install both skills for a more detailed report.

```bash
npx skills add TimJJTing/skills --skill socrates-asks socrates-wraps-up
```

If you already have `socrates-asks`, add the reporting skill with this command.

```bash
npx skills add TimJJTing/skills --skill socrates-wraps-up
```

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

If you selected **Global**, add `-g` to the update and remove commands also.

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

Only you can start `socrates-asks`. If you install `socrates-wraps-up`, your agent calls it when the interview ends. You can also request the report directly.

| Task | Claude Code and Antigravity CLI | Codex |
| --- | --- | --- |
| Start the interview | `/socrates-asks` | `$socrates-asks` |
| End the interview and get the full report | `/socrates-wraps-up` | `$socrates-wraps-up` |

Say “Could we stop now?” to end the interview and get your recap or full report.

These skills ask you questions, and you make the decisions. `socrates-asks` starts with Socratic questioning, which examines what you think and why. Then it helps you to build and test a method. The optional full report shows what each item rests on and how you got there. You can save it as text or as a visual report. The visual report is one HTML file that you open in a browser. It works offline and sends no data. The [glossary](skills/thinking/GLOSSARY.md) gives the meaning of the special words.

## License

You can use these skills under the [MIT License](LICENSE).
