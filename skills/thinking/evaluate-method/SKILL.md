---
name: evaluate-method
description: Use Evaluation to judge a method's correctness, reliability and cost across ordinary cases, exceptions and changes of scale. Use test-prototype for observing a trial and test-assumption for checking one uncertain claim. Leave software testing, benchmarking and debugging to other work.
---

# Evaluation

## Terms

- **Evaluation**: Judge a method against conditions and limits in ordinary, exceptional and larger cases.
- **Method**: A general way to solve a kind of problem, which others can copy.
- **Condition**: Something the answer must fulfil, stated so you can tell whether it does. A condition judges the answer, while a limit rules out methods.
- **Limit**: Something that rules out some methods.
- **Fact**: Something you hold to be true and can back with evidence you have checked: what you observed, measured, or read in a reliable source you opened.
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

1. Identify the method, expected result and the person's conditions and limits. If success is unclear, invoke `frame-question` for the question and checkable conditions. If unavailable, ask what must hold and what would rule the method out. Preserve conflicts and ask which condition can change.
2. Choose an ordinary case, a boundary or exception likely to break the method and a larger case. Write the expected outcome independently before tracing each. Separate actual measurements from paper examples and estimates.
3. Compare expected and obtained outcomes against each condition. Check whether the method stops and stays correct when inputs vary, people repeat it or a resource fails. Record failure modes and recovery. Passing examples alone prove little about untried cases.
4. Estimate work, time, money and space where relevant. Explain how each grows with scale. Compare with the limits. For example, comparing each arrival with every earlier one takes 45 comparisons for 10 arrivals and 4,950 for 100.
5. For each condition give the evidence first, then its mark. Use **pass** or **fail** only where a measurement, derivation or counterexample settles that check. Use **unknown** for a conclusion that needs an assumption. Distinguish a likely failure from a demonstrated one. For example, “Time unknown. The required rate looks implausible. Measure a short run.” Two people with the same name can still prove that a rule rejecting all repeated names turns away a valid arrival.
6. Show the smallest counterexample or cheapest safe check of an important unknown. Let the person choose whether to use, adapt, investigate or reject the method.

Return the case comparison and a judgement covering correctness, reliability, cost and scale, bounded by the evidence.

## When you lead the interview

Give the judgement with the failed and unknown checks and what could change it. On an early stop, recap only what is settled, what remains open and the next useful check. Respect a declined recap. Save only on request.
