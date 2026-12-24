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
4. Select the agents that you use.
5. If the installer asks for the installation method, select **Symlink**.
6. Confirm the installation.

The skills are then available in this project. To make them available in all your projects, add `-g` to the end of the command.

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

If you used `-g` to install the skills, add `-g` to the update and remove commands also.

## List of skills

### Thinking

These skills help you to think about a problem, make a plan, and make a decision.

There are no skills in this group at this time.

## License

You can use these skills under the [MIT License](LICENSE).
