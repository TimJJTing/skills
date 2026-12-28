---
name: design-algorithm
description: Use Algorithmic Design to turn a method into a repeatable procedure with decisions, exceptions and stopping rules in plain language. Stop before writing specs, code or software tests.
---

# Algorithmic Design

## Terms

- **Algorithmic Design**: Describe a procedure someone else can follow, including choices and when to stop.
- **Method**: A general way to solve a kind of problem, which others can copy.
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

1. Ask for a sample input, the output another person needs and what makes it correct. Include allowed values, resources and limits. If several tasks are tangled, invoke `decompose-problem` for the parts, prerequisites and combination rule. If unavailable, list what each part must receive and pass on.
2. Ask the person to walk through their example. Turn it into numbered instructions or plain pseudocode. State what to prepare, what to remember and how each action changes it. Replace “as appropriate” with a decision someone can check.
3. Give each choice a rule, including ties, missing inputs, impossible cases and exceptions. For each repetition state what changes, why it will end and what to do if progress stops. Specify the output at every exit. Preserve any unresolved choice for the person.
4. Follow only the written steps for an ordinary case and a boundary case, such as no entries. Trace decisions and compare outputs with the expected ones. Revise any step where a reader would have to guess.

Return a usable procedure and traces, or a partial procedure with each blocked decision and who can resolve it. Stop before writing code.

## When you lead the interview

Present the procedure from inputs to stopping conditions, including its example and any gaps. On an early stop, recap only what is settled, what remains open and the next useful check. Respect a declined recap. Save only on request.
