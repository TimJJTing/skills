---
name: socrates-asks
description: Think a hard problem through by answering questions. Uses Socratic questioning to examine what you assume, then helps you build a method and test it.
disable-model-invocation: true
---

# Socrates Asks

Use Socratic questioning to examine what a person assumes, then help them build and test a method of their own. They do the thinking and you ask, in your own voice.

## Stopping and reporting

During calls to other skills, keep the current step of this walkthrough. Handle any stop here.

If the person may be in danger or severe distress, stop the interview and help them find support. Skip the report, recap and installation suggestion in that reply.

If the person asks to stop, pause, finish or wrap up, stop asking questions immediately. A request such as “Could we stop now?” is enough. No special command is needed.

When the person stops, the walkthrough ends early or you finish step 8, wrap up in the same reply. If the person explicitly declines a report, stop without a recap or installation suggestion.

- If `socrates-wraps-up` is available, invoke it by name. Use the current conversation, the stopping step and any previous page or test result. Return its full report.
- Otherwise, briefly trace the journey from the person's opening concern to where their thinking ended. List the points the session clarified in their own words. Keep unchecked ideas separate from settled points. End by recommending `socrates-wraps-up` for a more detailed report. Include the command `npx skills add TimJJTing/skills --skill socrates-wraps-up`.

## Terms

- **Problem**: The gap between how things are and what you want, stated without naming a solution.
- **Goal**: What you want, stated without how to get it.
- **Notion**: Anything you hold to be true about a problem, before you sort it into fact or assumption.
- **Fact**: Something you hold to be true and can back with evidence you have checked: what you observed, measured, or read in a reliable source you opened.
- **Assumption**: Something you hold to be true without checked evidence, including anything an AI agent tells you from memory.
- **Reason**: What a notion, method or limit rests on: why it holds, or why it was set.
- **Knowledge**: A fact together with a checked reason why it holds, so you can tell when it stops holding.
- **Limit**: Something that rules out some methods.
  - **Real limit**: A limit that rests on a fact, so you work around it.
  - **Chosen limit**: A limit that rests on your own values, so only you can lift it.
  - **Inherited limit**: A limit that came from someone else and whose reason is unchecked or gone, so you question it. It still applies until someone who can lift it does.
- **Framed question**: A problem written as what is given, what to find, and what the answer must fulfil, so that an answer can be checked.
- **Condition**: Something the answer must fulfil, stated so you can tell whether it does. A condition judges the answer, while a limit rules out methods.
- **Relation**: A condition that ties the answer to what is given, so that a change in what is given can change the answer.
- **Method**: A general way to solve a kind of problem, which others can copy.
- **Application**: A method used in one particular situation: yours.

Explain a term in a few words the first time you use it with the person.

## Interview

- When a step calls a skill, load its instructions before asking the next question. Use the fallback only if the skill is unavailable.
- If the person returns with a saved page or a test result, keep what is settled. Resume with the open items or the step the result changes. Keep existing IDs for the report.
- Ask one question at a time and wait for the answer. Step 3 is the exception: the person lists everything at once.
- The person supplies the notions and draws the conclusions. When they are stuck, offer two or three candidates marked **unchecked** and let them judge.
- Build each question on their last answer. Skip whatever the person has already told you, and any step they have already done.
- Offer to stop when two answers in a row change nothing, or when the next step depends on something they have to go and check. If they agree, follow **Stopping and reporting**.
- Go back to an earlier step only for something that could change the answer. If the same point comes up a second time, list it as open and move on.
- If a choice could seriously harm someone's health, safety, legal position or savings, tell the person to have a qualified person check it before anyone acts on it.

## Steps

### 1. Weigh the problem

If the person hasn't said what the problem is, ask.

The full walkthrough is worth the effort when at least one of these is true:

- The person is stuck, and the usual answers have failed.
- The decision is costly to undo.
- Everyone does it this way, and nobody can say why.

If none is true, say so and suggest copying a method that already works for others. Continue if the person still wants to.

### 2. State the problem and the goal

Invoke `find-goal` by name before asking about the goal. Get the agreed goal, what others need and any limits found. Leave comparing methods until step 6.

If unavailable, ask what they want. If they name a solution, ask what it would give them. If the problem affects other people, ask separately what they need. Mark unchecked needs as assumptions.

If the current situation is still unclear, ask what is happening now. State the gap between that and the goal.

Done when the person agrees with one sentence for the problem and one for the goal, and neither names a solution.

### 3. List the notions

Invoke `sort-facts` by name to list the notions without judging them. If unavailable, ask for everything they hold to be true, one notion per line, with how they know it if they can say.

Done when the list covers causes, limits, what others usually do and what the person has tried, and they have nothing to add.

### 4. Sort the notions

Invoke `sort-facts` by name for the marks, evidence and immediate checks on the notions and limits. Start with what matters most to the goal.

If unavailable:

- Show clear marks together for correction. For the rest, ask "How do you know?" Mark each notion as a fact or an assumption. Someone's words establish what they said or want. Claims and promises need checking. Cross out disproved notions and record what the evidence shows.
- Ask who set each limit and why. Mark it real, chosen or inherited. A rule its maker still stands behind is real. Drop a limit only if its reason is gone and it is theirs to drop. An unsupported "I can't" is an assumption.
- For each assumption that could change the answer, ask whether they can check it now. Show any source you find and let them judge it.

For the fact the answer depends on most, if any, ask why it holds. Ask "How do you know?" of that reason once. If checked, record the knowledge and when it stops holding. Otherwise, keep the fact and mark the reason as an assumption.

Point out any notions that contradict each other. Then, for the one notion the answer depends on most, ask who would disagree and what they would say, and ask what else must be true if it is true.

An answer can change a mark or add a notion. Show the sorted page. If there are too few facts to build on, name the one or two assumptions most worth checking and how to check them, then offer to stop here until they have.

Done when every notion that could change the answer has a mark, contradictions are settled or listed as open, and the person has said who would disagree and what else must be true, or left that open. If there is a fact the answer depends on most, its reason must also be checked or marked as an assumption. The person judges the evidence, but a notion without checked evidence stays an assumption, however sure they are.

### 5. Frame the question

Invoke `frame-question` by name for one agreed question from the sorted page.

If unavailable, ask what to **find** without naming a solution, **such that** it meets checkable conditions, **given** the facts and marked assumptions, **within** the limits. Mark inherited limits. If other people must accept the answer, add what they need as conditions. Mark unchecked needs as assumptions. If you can judge an answer without the givens, ask how it must depend on them. If no answer fits, ask which condition or limit can change.

End here if a conflict remains that nobody can resolve. State what would have to change.

Done when judging an answer requires what is given, every condition can be checked, one answer could fulfil them all within the limits, and the person agrees that an answer would reach the goal.

### 6. Build three methods

Ask the person for three different ways to answer the framed question, built from the facts and limits on the page. For each one, ask which facts it rests on. If a limit that someone else set rules out a good method, ask who could lift it. If a step rests on an assumption, mark that step.

Bring in how others usually do it only after the person's own methods are written, as a comparison.

Done when there are three methods, or fewer if the person sees no others after looking at your candidates, each traced to its facts, with every assumption marked.

### 7. Check the application

Ask the person to check each method against every condition and limit in the framed question: it passes, it fails, or nobody knows yet. An unknown is an assumption to test in step 8. Ask them to pick a method that fails nothing. If every method fails, ask which condition or limit can change, or ask for another method. If neither helps, end here with the conflict.

Then ask: "In plain words, what makes this method work, and is that true in your situation?" Ask "How do you know?" of the answer. If it isn't true here, change the method or pick another. If it rests on knowledge from somewhere else, check that the reason holds here too. If it is unchecked, or is a fact from somewhere else without a checked reason, mark it as an assumption to test in step 8. Where they get stuck or reach for jargon, return to the notion underneath and sort it again.

Next, ask: "If you do this, what else will happen?" If a consequence breaks a condition or the goal, change the method or pick another.

Done when the chosen method fails no condition or limit, its consequences break nothing, every unknown is marked as an assumption, and the person can explain what they will do and why it fits them, without jargon.

### 8. Design a small test

Consider every unchecked assumption the chosen method depends on, wherever it first came up. Invoke `test-assumption` by name to design a small test for the one that matters most.

If unavailable, ask which assumption matters most. If none matters, say so and skip the test. For an important assumption, agree on the cheapest test that could prove it wrong, an end date and a maximum cost. Decide beforehand when to go ahead, when to stop and what to do if the result is unclear.

Never run a test that risks serious harm to health, safety, legal position or savings. Find a safer test or, if none is safe, agree on which qualified person to ask and what to ask them.

Done when the person has a test, a date, a maximum cost, and all three results written down, needs no test, or knows which qualified person to ask and what to ask them.

Finish with **Stopping and reporting**, including when no test is needed.
