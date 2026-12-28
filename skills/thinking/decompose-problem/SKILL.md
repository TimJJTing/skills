---
name: decompose-problem
description: Use Decomposition to split a problem into smaller questions, identify dependencies and combine the answers. Leave task tickets, software architecture and coding to other work.
---

# Decomposition

## Terms

- **Decomposition**: Divide a problem into smaller problems and show how their answers fit together.
- **Problem**: The gap between how things are and what you want, stated without naming a solution.
- **Framed question**: A problem written as what is given, what to find, and what the answer must fulfil, so that an answer can be checked.
- **Condition**: Something the answer must fulfil, stated so you can tell whether it does. A condition judges the answer, while a limit rules out methods.
- **Limit**: Something that rules out some methods.
- **Assumption**: Something you hold to be true without checked evidence, including anything an AI agent tells you from memory.

Explain each term in plain words when you first use it.

## Interview

- Use the answers so far. Invite the person's ideas first. Ask one missing question at a time and wait. If stuck, offer contrasting possibilities marked unchecked. The person decides.
- Mark imagined reactions and unchecked explanations as assumptions. Never invent observations. If two claims support only each other, ask for independent evidence. Leave both open until checked.
- Call a companion only for a missing result. Pass the relevant answers. Never re-enter an active skill. Use the local fallback if unavailable. Keep unresolved gaps open. Revisit a result only for a changed question or new evidence. A different result can need a separate call.
- When called, return as soon as you have the requested result or know what prevents it. Pass a pause or stop straight back through all callers. Only the skill that started the interview ends it or saves anything.
- Accept ordinary requests to stop immediately. Offer to stop after two answers change nothing or when an outside check is needed.
- For danger or severe distress, stop and help the person find support. Skip the recap. For serious risks to health, safety, legal position or savings, seek qualified review before action. Avoid unsafe trials. Find a safe alternative or identify whom to ask.

## Steps

1. State the whole question and how to recognise a complete answer. If that check is missing, invoke `frame-question` for one framed question or the conflict. If unavailable, ask what is given, what to find and what the answer must fulfil.
2. Ask which smaller unknown they could settle first. If a split would add no useful check, return the whole question and its check. Otherwise split by the answers needed, down to questions they can answer or check separately. Give each a name, inputs, expected result and local check. Merge duplicates. Keep conditions that span several parts in view.
3. Draw prerequisites as “A supplies [result] to B”. Show what can proceed independently. For a cycle, ask what must happen first and which condition or limit can change. Keep each limit until someone with authority changes it. Try a conditional commitment, a smaller check or solving the parts together. If none works, preserve the conflict and who could resolve it.
4. Specify how to combine the results, including incompatible answers and shared limits. Walk a small example back through the original conditions. Look for missing parts or a pair that passes separately but fails together.

Return the subquestions, prerequisites, combination rule and whole-answer check, with any blocked parts and what would release them.

## When you lead the interview

Give the dependency map and combination rule. Identify a part they can tackle now, or the outstanding conflict. On an early stop, recap only what is settled, what remains open and the next useful check. Respect a declined recap. Save only on request.
