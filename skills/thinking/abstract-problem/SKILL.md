---
name: abstract-problem
description: Use Abstraction to simplify a complex situation into a model of what can change the answer. Exclude refactoring, data schemas and writing specs.
---

# Abstraction

## Terms

- **Abstraction**: Model the features and relationships that can change an answer.
- **Problem**: The gap between how things are and what you want, stated without naming a solution.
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

1. Ask what question the model must answer and what would change the decision. Pick two situations where the answers should differ. If a recurring relationship across supplied cases is unclear, invoke `find-patterns` for the relationship and exceptions. If unavailable, compare one matching and one contrasting case.
2. Ask for the features that might matter. Vary each in turn. Keep it when changing it could change the answer, a condition or a limit. Check combinations too. Name each omitted detail and when it could matter again.
3. Describe the model with a sketch, table or short rule. Name the inputs, units, relationships, assumptions and resulting answer. For example, overlapping bookings require adding the people present during the overlap, even if each group fits alone.
4. Run both cases through it. Seek a pair the model treats alike that needs different answers. Restore the smallest missing distinction or narrow the model's use.

Return the model, what it keeps and omits, a worked check and where it ceases to apply.

## When you lead the interview

Show how the model answers the question and where someone would need more detail. On an early stop, recap only what is settled, what remains open and the next useful check. Respect a declined recap. Save only on request.
