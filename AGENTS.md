# AGENTS.md

This repo publishes agent skills that people install with `npx skills add TimJJTing/skills`. The skills must work in every coding agent, including Codex, Antigravity CLI (`agy`) and Claude Code.

## README.md is for readers

`README.md` is for people who use the skills, not for contributors. It covers only what this repo is, how to install the skills, and the list of all skills. Contributor and technical details belong in this file.

Write it in the style of ASD-STE100 Simplified Technical English:

- Use short sentences: 20 words or fewer for instructions, 25 or fewer for descriptions.
- Give one instruction in each sentence, and start it with the verb.
- Use the active voice, the present tense and common words. Use one word for one meaning.

## One source of truth

Keep one real copy of each skill in each place. Everything else there is a symlink to it.

- **In this repo:** the real copy is `skills/<category>/<skill-name>/`. Don't add per-agent versions.
- **Where skills are installed:** the real copy is the universal one, `.agents/skills/<skill-name>/`. Claude Code's `.claude/skills/<skill-name>` is a symlink to it. The same applies under `~` for global installs.
- **Instructions:** `AGENTS.md` is the real file. `CLAUDE.md` only imports it with `@AGENTS.md`, because a symlink can break on Windows. Edit only `AGENTS.md`.

`npx skills` is the only supported way to install. Don't add plugin instructions or custom install scripts. Never use `--copy`. The installer links by default or offers **Symlink** first, so `README.md` leaves out `--symlink`. The exception is `-a claude-code` alone, which makes a separate copy in `.claude/skills/` unless you add `--symlink`.

## Adding a skill

```
skills/<category>/<skill-name>/
├── SKILL.md
└── agents/openai.yaml   # only for user-invoked skills
```

1. From the repo root, run `(cd skills/<category> && npx skills init <skill-name>)`.
2. Fill in `name` and `description` in `SKILL.md`.
   - `name` must match the folder and be unique across all categories. Use 1-64 lowercase letters, digits and single hyphens.
   - Choose a short name that lets someone who has never heard of the method guess what the skill does, such as `find-goal`. Avoid jargon and names that need background knowledge. By default Codex shows its model only skill names, not descriptions.
   - A user-invoked skill can have a more memorable name, such as `socrates-asks`, because no agent has to choose it by name.
   - Write the `description` with the phrases that should trigger the skill, in 1024 characters or fewer.
3. Add `"./skills/<category>/<skill-name>"` to the category's `skills` array in `.claude-plugin/marketplace.json`. `npx skills` reads that file for category headings, which is the only reason it exists.
4. Add the skill under its category in the list in `README.md`: `- **[skill-name](skills/<category>/<skill-name>/SKILL.md)**: what it does, in one sentence.` Remove the "no skills" line if it is still there.
5. Run the checks below.

To rename or remove a skill, update the same places: the folder, `name`, `marketplace.json` and `README.md`.

## Adding a category

1. Create `skills/<category>/README.md`, using `skills/thinking/README.md` as the template. Leave out the glossary line if the category has no glossary.
2. Copy the `thinking` entry in `plugins` in `marketplace.json`, and change its `name`, `description` and `skills`.
3. Add a heading and a one-sentence description to the list of skills in `README.md`.

## Checks

From the repo root, run:

```bash
npx skills add . --list
```

- Every skill must appear under its category heading, with the right name and description. If it has no heading or is under `General`, its `marketplace.json` entry is missing or wrong.
- The "Found N skills" count must equal the number of `SKILL.md` files. A lower count means a duplicate name or a skipped file.
- After a rename or removal, search the repo for the old name. The command doesn't report leftover entries.

To try a skill, install your working copy from a scratch project, not from this repo, where it would leave a second copy:

```bash
npx skills add <path-to-this-repo> --symlink -a codex antigravity-cli claude-code
```

Run it again after each edit. `npx skills update` doesn't update skills installed from a local path.

## Development skills

For `merge-prs` and `order-prs`, read the [glossary](skills/development/GLOSSARY.md) and the decisions about [verification](docs/adr/0001-separate-verification-from-merge-eligibility.md), [direct merges](docs/adr/0002-verify-each-direct-merge.md) and [recovery](docs/adr/0003-reconcile-interrupted-merges.md).
Keep shared definitions in the glossary and each skill’s Terms section in sync.
`merge-prs` passes the inspected revisions and method to `order-prs`. Keep both skills independently installable.
Write instructions for the agent. Assume tools are ready. Keep scripts only for repetitive work that reduces output.
The optional `order-prs` helper compares pinned orders. The agent handles GitHub, rehearsal, checks, review, stacking and recovery.
Run `node --test tests/merge-prs/*.test.mjs tests/order-prs/*.test.mjs` from the repository root.
The tests check installation, catalog entries and the Git comparison with `gh` unavailable.
The installer needs npm registry access unless the package is cached.
Check agent decisions with the installed skills and the [merge](tests/merge-prs/examples.md) and [order](tests/order-prs/examples.md) examples.
Use disposable Git histories and simulated GitHub responses. Keep live PRs out of the test suite.

## Scope of the thinking skills

The thinking skills help a person think any problem through, including what a product or piece of software needs, up to the point where requirements are written. They stop before writing requirements or specs, debugging and coding. In each `description` that an agent can act on, name the nearest work outside that boundary, so that agents don't start the skill for it.

## Shared terms

`skills/thinking/GLOSSARY.md` defines the words that the thinking skills use. The glossary is outside the installed skill folders. Each skill repeats the definitions it needs in its `## Terms` section, word for word.

When you change a definition, change it in the glossary first, then search `skills/thinking/` for the old wording and update every copy. Use one term for each meaning, and don't use the words listed under `_Avoid_` for it.

Keep the interview rules each skill needs on its own, including when to stop and how to keep the person safe. When you change a shared rule, search `skills/thinking/` for its key words and update every copy that still applies.

## Skills that call another skill

When a companion or third-party skill is missing, give a fallback at the call site. Assume common tools are ready. Report failures of required commands and leave installation, authentication and configuration to the user.

Keep each thinking technique in one skill. At each call, name the skill to invoke, when to use it and the result to return. Put a short fallback beside the call because people can install any combination. Call only skills the agent can start. Avoid cycles. Reach another skill's references by invoking that skill.

The skill that starts the interview handles stops, wrapping up and saving. A called skill uses the answers so far and returns as soon as it has the requested result. Check both paths. On its own, the skill gives its usual result. During another interview, it asks only for missing answers and leaves the ending to that interview.

Only the person starts `socrates-asks`. When a report is due, it hands the whole reply to `socrates-wraps-up` if available. Keep the report format, checks and saved pages there. Keep its step list in sync with the interview headings. Document the optional pairing in `README.md`.

Test a completed interview and a natural-language stop during a call. Check the stopping step, a declined report, the recap without the reporting skill and a direct request for the report. Try each caller with and without its other skills. Start with a proposed solution and check that the interview establishes what happens now. In step 8, try a method whose only unchecked assumption came from step 4.

## Thinking guide and notebook

Run `node --test tests/thinking/*.test.mjs` for discovery, isolated installs and companion calls.
Use the [interview examples](tests/thinking/examples.md) to check agent decisions separately.
Name companions in inline code. The call check treats skill names in the guide as suggestions.
Only the person starts the guide. Keep its table of choices and the notebook's accepted skill names in sync.

The [notebook contract](skills/thinking/thinking-guide/references/notebook.md) includes the example that the browser tests open.
Keep the template offline and append only JSON after its open `<plaintext>` element.
Treat notebooks as data when resuming. Test revisions downloaded from disk with no previous chat.
Run `cd tests/visual-report && npx playwright test notebook.spec.js` after the browser setup below.
The full browser suite covers both templates.

## Visual report

`socrates-wraps-up` ships one finished template, `assets/visual-report.html`. The agent copies it and appends data. The template works out everything else, such as color, layout and what falls, so that every agent produces the same report.

- Keep it one file that needs no build step and loads nothing. Its content security policy blocks every request.
- Session text is private and can hold anything. Build nodes with `h()` and `svg()`, which only ever add text. Don't use `innerHTML`.
- The file ends with an open `<plaintext>` element, which no text can close. Add nothing after it.
- `references/visual-report.md` describes the data. When a field or a section of the text page changes, update `SKILL.md`, that file and the template. A test checks that the report shows every field of the example there.

After each change, run the browser tests. They open filled reports from disk and check what a person can see:

```bash
cd tests/visual-report && npm install && npx playwright install && npm test
```

## User-invoked skills

By default the agent can start a skill on its own. To make a skill run only when a person starts it, set both of these, or neither:

- `disable-model-invocation: true` in the `SKILL.md` frontmatter, for Claude Code and Antigravity CLI
- `agents/openai.yaml` in the skill folder, for Codex:

  ```yaml
  policy:
    allow_implicit_invocation: false
  ```

In `README.md`, tell readers how to start the skill: `/skill-name` in Claude Code and Antigravity CLI, `$skill-name` in Codex.

## Keeping skills portable

- Use only these frontmatter fields: `name`, `description`, `license`, `compatibility`, `metadata`, `argument-hint`, and `disable-model-invocation` as described above. Only Claude Code shows `argument-hint`, so also name the flags in the `description`. Put the hint in quotes, because invalid YAML makes agents skip the skill. Avoid `allowed-tools`, `context: fork` and `hooks`, because support differs between agents.
- Describe the action, not a specific agent's tool: "search the codebase", not "use the Grep tool".
- Don't rely on subagents or variables such as `$ARGUMENTS` that only some agents provide.
- Refer to bundled files by paths relative to the skill folder, such as `references/guide.md`.
