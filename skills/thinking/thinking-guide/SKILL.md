---
name: thinking-guide
description: Thinking map for choosing where to start. Explore a short path through the thinking skills or return with your offline notebook.
disable-model-invocation: true
---

# Thinking Guide

Only the person starts this guide. Recommend and wait. Never invoke, install or run a skill from the map. Only the person can start `socrates-asks` too.

## Terms

- **Thinking map**: A short path through the thinking skills that shows when to change course.
- **Goal**: What you want, stated without how to get it.
- **Method**: A general way to solve a kind of problem, which others can copy.
- **Observation**: What someone saw or heard in a particular situation, kept separate from what they think it means.
- **Fact**: Something you hold to be true and can back with evidence you have checked: what you observed, measured, or read in a reliable source you opened.
- **Assumption**: Something you hold to be true without checked evidence, including anything an AI agent tells you from memory.
- **Condition**: Something the answer must fulfil, stated so you can tell whether it does. A condition judges the answer, while a limit rules out methods.
- **Limit**: Something that rules out some methods.

Explain each term in plain words when you first use it.

## Find the decision that matters now

1. For a supplied notebook, first follow [Read and resume](references/notebook.md#read-and-resume). Otherwise start from the person's words. Restate what happens now, their goal, any limits and the question. Put any proposed method beside them. Keep other people's needs separate.
2. Ask only what could change the first recommendation or a branch. Ask one question at a time and wait, usually zero to three in all. Skip settled answers. If clear, map immediately. If still unclear, give a provisional map with the deciding unknown. Invite their account before suggesting alternatives. Leave conclusions to them.
3. Identify the uncertainty that makes other work premature. Is evidence missing, a human need unclear, or the range of possibilities too narrow? Is the structure unclear, or does a solution need a check? Match the missing result below. Cross traditions only when it helps. One step is enough for one need.
4. Separate observations from interpretations. Mark imagined reactions and unchecked explanations as assumptions. Never invent evidence. If claims support only each other, seek an independent observation. If prerequisites conflict, ask which condition can change. Show any unresolved conflict as blocked with what would release it.

For danger or severe distress, stop and help the person find support. Skip the map. For serious risks to health, safety, legal position or savings, recommend qualified review before action. Replace unsafe trials with a safe check or a question for a qualified person. Honour a pause or stop immediately. Give only the map so far unless they decline it.

## Choose by the missing result

Use the command and technique label together. The headings supply the tradition. Choose only the rows that help answer this question.

### Reasoning

| Missing result | Skill | Technique |
| --- | --- | --- |
| Outcome behind a proposed solution | `find-goal` | Goal clarification |
| Checkable question with givens, conditions and limits | `frame-question` | Question framing |
| Evidence for a claim or limit | `sort-facts` | Evidence checking |
| Cause to check in a recurring problem | `ask-why` | Five whys |
| Least effort that still does the job | `bare-minimum` | Simplification |
| Cheap check of the assumption a plan depends on | `test-assumption` | Assumption testing |

### Socratic questioning

| Missing result | Skill | Technique |
| --- | --- | --- |
| Full interview if the person wants one and usual answers failed, a decision is costly to undo or nobody can explain an established practice | `socrates-asks` | Socratic interview |
| Report of an existing Socratic interview on request | `socrates-wraps-up` | Socratic report |

### Design thinking

| Missing result | Skill | Technique |
| --- | --- | --- |
| Accounts of what people did or said, or a plan to get them | `empathize` | Empathize |
| A person's need and an insight grounded in those accounts | `define-problem` | Define |
| Different possibilities before judgement | `ideate` | Ideate |
| An experience someone can try for one question | `prototype-idea` | Prototype |
| Trial plan or lessons from behaviour and feedback | `test-prototype` | Test |

### Computational thinking

| Missing result | Skill | Technique |
| --- | --- | --- |
| Subproblems, prerequisites and a way to combine answers | `decompose-problem` | Decomposition |
| Recurring relationships and exceptions across cases | `find-patterns` | Pattern Recognition |
| Model of what could change the answer | `abstract-problem` | Abstraction |
| Repeatable procedure with decisions and stopping rules | `design-algorithm` | Algorithmic Design |
| Fit of a familiar method, including adaptations or rejection | `find-known-method` | Method recognition and transfer |
| Correctness, reliability and cost in ordinary, exceptional and larger cases | `evaluate-method` | Evaluation |

## Give the map in chat

- Lead with the question and the shortest useful path. For each step show a stable ID, command, technique, tradition, availability, progress, why now and expected result. Show what would end the path or justify a next step. Include only relevant alternatives, with conditions for taking each branch. A return needs new evidence or a changed question. A map arrow never authorizes a call.
- Check available instructions in the current agent for each suggestion, including after a return. Mark **available** when confirmed, **missing** only after checking a complete inventory, otherwise **unverified**. An absent automatic trigger does not prove absence. For every missing skill give `npx skills add TimJJTing/skills --skill <name>` with the exact command name from the table and one short local alternative. Offer the same help conditionally when unverified. Leave installation to the person.
- Before sending a map, including a resumed one, check every missing or unverified suggestion for both its install command and a practical fallback in the reply. For example, if Empathize is missing, show `npx skills add TimJJTing/skills --skill empathize`. Suggest recording one arrival and asking what the visitor expected.
- Use `$name` in Codex and `/name` in Claude Code or Antigravity CLI. Label both if the agent is unknown. The person chooses whether and when to start. Stop after the map and any requested export.

For example, with no visitor accounts in Codex:

> Why do people leave before the first chord? The aim is for them to hear it. A bigger sign is one possibility.
> S1 · `$empathize` · Empathize · Design thinking · available · recommended
> We lack accounts of the wait. Record what visitors say and do at the entrance. Stop when you can describe an encounter. If accounts reveal confusion, reconsider what these visitors need.

## Take it away

If you can save files, briefly offer Markdown, an offline HTML notebook or both with the map. Skip the offer after a stop or a refusal. Save only on request, in the requested formats. Use a fresh filename unless the person expressly requests an overwrite. State where each file went. A request to view or download a map does not ask for a new recommendation.

- **Markdown**. Give the readable map above with the goal, limits, evidence, assumptions and open questions. Add a fenced Mermaid `flowchart TD`. Use generated IDs, catalogue names and short controlled labels for nodes and conditions. Keep supplied free text outside diagram syntax, escaped as Markdown text. Include each alternative and return with its condition. A single node is valid.
- **Offline HTML**. Follow [Write a notebook](references/notebook.md#write-a-notebook) with the [finished template](assets/notebook.html). Tell the person to download a new copy after editing and give it to this guide to continue.
