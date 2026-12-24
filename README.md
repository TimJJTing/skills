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

These skills help you to think about a problem, make a plan, and make a decision.

There are no skills in this group at this time.

## License

You can use these skills under the [MIT License](LICENSE).
