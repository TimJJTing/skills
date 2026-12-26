---
name: frame-question
description: Turn a vague problem into a clear question in the form "Given, Find, Such that, Within". Use when a problem or idea is too vague to act on, when someone doesn't know what to ask, or when they want to work out what a product needs before gathering requirements. Not for clarifying coding tasks, or for writing requirements or specs.
---

# Frame Question

A vague question accepts any answer. A framed question says what an answer has to do, so a wrong one shows.

## Terms

- **Problem**: The gap between how things are and what you want, stated without naming a solution.
- **Goal**: What you want, stated without how to get it.
- **Framed question**: A problem written as what is given, what to find, and what the answer must fulfil, so that an answer can be checked.
- **Condition**: Something the answer must fulfil, stated so you can tell whether it does. A condition judges the answer, while a limit rules out methods.
- **Relation**: A condition that ties the answer to what is given, so that a change in what is given can change the answer.
- **Fact**: Something you hold to be true and can back with evidence you have checked: what you observed, measured, or read in a reliable source you opened.
- **Assumption**: Something you hold to be true without checked evidence, including anything an AI agent tells you from memory.
- **Limit**: Something that rules out some methods.
- **Inherited limit**: A limit that came from someone else and whose reason is unchecked or gone, so you question it. It still applies until someone who can lift it does.
- **Method**: A general way to solve a kind of problem, which others can copy.

Explain a term in a few words the first time you use it with the person.

## The form

> **Given** <facts, and assumptions marked as such>,
> **find** <the unknown, without naming a solution>,
> **such that** <the relation to what is given>, and <any other conditions>,
> **within** <limits, if there are any>.

Develop the clauses in a different order: **find**, **such that**, **given**, **within**. What the answer must fulfil shows which facts matter.

Write the finished question in whichever order reads better. Start with **given** when the reader needs the situation first, and with **find** when the unknown is short and the givens are long.

The most frequent mistake is to leave out the relation. For example:

> **Given** each person's free days, **find** a day for the family dinner, **such that** it is before Christmas.

You can judge that answer without looking at anyone's free days, so a day when nobody can come passes. Add the relation. This version also starts with **find**:

> **Find** a day for the family dinner, **such that** all six of us are free that day and it is before Christmas, **given** each person's free days.

## Interview

When another skill calls you, build on the answers so far. Use the facts, assumptions and limits already identified. Return the agreed question or the unresolved conflict and what must change. If the person stops, return immediately to the skill that started the interview.

- Ask one question at a time and wait for the answer. Skip whatever the person has already told you.
- The person decides what goes in each clause. When they are stuck, offer two or three candidates marked **unchecked** and let them judge.
- When the problem affects other people, such as users or customers, ask what those people are trying to do, and keep it apart from what the person wants. What the person says about them is an assumption until checked.
- If unclear evidence or a disputed limit still blocks **given** or **within**, invoke `sort-facts` by name for that item's mark, evidence and next check. If unavailable, mark unchecked claims as assumptions. Keep disputed limits until someone who can lift them does. List what needs checking.
- Frame the question first, and leave answering it until the person agrees with the framing.
- The person can stop at any time. Offer to stop when two answers in a row change nothing, or when the next step depends on something they have to go and check.
- If the person may be in danger or severe distress, stop the interview and help them find support.
- If a choice could seriously harm someone's health, safety, legal position or savings, tell the person to have a qualified person check it before anyone acts on it.

## Steps

1. **Find.** Ask what they want to know or have at the end. It can be a choice, a cause, an amount or a way to do something. If it names a solution, ask what that would give them. For a product feature, ask what it would let users do. Write **find** as "a way for them to do that". If there are two unknowns, write two questions and pick one to answer first.

   If the goal is still too vague to write **find**, invoke `find-goal` by name for the agreed goal. If unavailable, ask what outcome would satisfy them without the proposed solution.

2. **Such that.** Ask how they would tell a good answer from a bad one. If other people must accept the answer, add what they need as conditions. Mark unchecked needs as assumptions. Turn each vague word, such as "affordable" or "soon", into something they can check.
3. **Given.** Ask what they already know that bears on those conditions. Use existing marks. For each new item, ask "How do you know?" Mark anything without checked evidence as an assumption. If no condition uses the item yet, ask "How must the answer depend on this?" and add the reply to **such that**: it is the relation.
4. **Within.** Use established limits. Ask what else rules out a method, who set the limit and whether its reason still holds. If the reason is gone and the limit is theirs to lift, ask whether to drop it. Keep inherited limits marked until someone lifts them. Note who can check the reason and who can lift the limit. Omit **within** if no limits remain.
5. **Check the whole question.** Write it out in the order that reads better, then test it yourself. Raise what fails with the person, one point at a time:
   - **Relation:** Can you judge an answer without looking at what is given? If so, the relation is missing. Then try an answer that contradicts something given: if it passes, the relation is incomplete.
   - **Unused items:** Could a different value of this given change which answers pass? If not, remove it, or add the relation that uses it.
   - **Missing items:** Is anything needed to judge an answer not given? Add it, or write down how to find it out.
   - **Conflict:** Can one answer fulfil every condition within the limits? If not, show the conflict and ask which condition or limit can change. If none can, finish with the conflict and what would have to change.
   - **Solution:** Does **find** or a condition name a solution? Replace it with what that solution is for. A system or decision that is already in place can stay, as a given or a limit, and so can the options in a choice.

Done when the question passes all five tests and the person agrees that an answer to it would settle their problem. Also done when a conflict remains that nobody can resolve, and the person knows what would have to change.

## When you lead the interview

If the person stops early, list what is settled with its marks, what is open and the one next step that matters most. Leave open items open.

Finish with the framed question, or the conflict and what would have to change, and list below it the assumptions to check, limits to check or have lifted, and anything still missing. Offer to save it to a file, and save it only if the person says yes. Unless a conflict remains, ask whether they want to look for an answer now. If the question is about a product, it is what requirements start from: writing them is separate work.
