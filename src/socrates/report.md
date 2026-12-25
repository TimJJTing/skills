## The page

Finish with this page in the conversation, in the person's own words. Leave out any section or line that doesn't apply. If the walkthrough stops early, write "Stopped at step <number>" under the title, and "No method chosen yet" if that is so. Offer to save it to a file, and save it only if they say yes.

```markdown
# <problem in one sentence>

**Goal:** <goal>
**What others need:** <who, and what they are trying to do> [F2 or A1]

## Facts
- F1. <fact>. Evidence: <what they checked>

## Knowledge
- K1. <fact> [F1] because <the fact that explains it> [F2]. Stops holding if: <what would end it>

## Assumptions
- A1. <assumption>. To check: <how>
- A2. ~~<crossed-out notion>~~ Disproved by: <fact> [F3]

## Limits
- L1. <limit> (real). Rests on: <fact> [F4]. Set by: <who, if someone else>
- L2. <limit> (chosen | inherited). Set by: <who, if someone else>

## Question
<the framed question, in the order that reads better, with the ID after each given, condition and limit>

- C1. <condition>. Rests on: <fact or knowledge, if any> [F1]. Assumes: <assumption, if any> [A1]

## Methods
- M1. <method>
  - Rests on: <fact> [F3]; <knowledge> [K1]
  - Assumes: <assumption> [A1]
  - Ruled out by: <limit> [L2]
  - Fails: <condition or limit> [C1]

## Choice
<method> [M1], because <why it fits this situation>

## Small test
- T1. <what, by when, at what maximum cost; or, if no test is safe, which qualified person to ask and what to ask them>
  - Checks: <assumption> [A1]
  - Go ahead if: <result>
  - Stop if: <result>
  - If unclear: <what to do>
  - Result: <only once it is known>

## Still open
- O1. <what is not settled, and what would settle it>. Checks: <the item it is about> [L2]
- O2. <a conflict nobody can resolve, and what would have to change>. Checks: <each item in conflict> [C1]; <limit> [L1]

## Journey
Started with: "<their opening words>" → <item> [M3]; <item> [F1]
1. Climb: <method> [M3] → "<question>" → <goal> (goal)
2. Dive: <goal> (goal) → "<question>" → <fact> [F2]; <assumption> [A1]
3. Across: <test> [T1] → Test result: "<result>" → <fact> [F5]

**You are here:** <the last items reached> [T1]

**Next step:** <the one that matters most>
```

### IDs and refs

An ID is a letter for the kind of item and a number. Give IDs only when you write this page, so that the interview stays a conversation.

- **Every item in a section above has an ID**, crossed-out notions included. The problem, goal, question and choice have none, because there is only one of each. Refer to them by their statement and kind, such as "<goal> (goal)".
- **A ref is the item's full statement, then its ID**, so nobody has to look an ID up. After a label such as "Rests on", repeat the statement as it is written in its own section, without the IDs inside it. Inside a sentence, such as knowledge or the framed question, fit the wording to the sentence. Cross out a ref to a crossed-out notion too.
- **Label a ref with one of these**: Rests on, Assumes (when it rests on an assumption), Checks, Ruled out by, Fails or Disproved by. A ref inside a sentence needs no label, and means "rests on". Refs in the journey need none either.
- **Every notion that something rests on is an item of its own.** If a method assumes something that isn't listed yet, add it to the assumptions.
- **Knowledge rests on at least two facts**: the one that holds and whatever explains it. List them all under Facts. If the explanation is unchecked, list it as an assumption and leave the knowledge out.

### Journey

List the moves in the order they happened, at most one for each question or test result. Leave out questions that added or changed nothing. Write each move in three parts:

1. The item the question was about, or the test that gave the result.
2. The question as it was asked, or "Test result: <result>".
3. The items it added or changed, with the main one first.

Name the move by comparing the layer of the first part with the layer of the main item reached: **Dive**, **Climb**, or **Across** for the same layer.

| Layer | Items |
|---|---|
| Want | problem, goal |
| Question | framed question, conditions, limits |
| Answer | methods, choice |
| Knowledge | knowledge |
| Ground | facts, assumptions |

A small test is in the layer of the assumption it checks, and an open item is in the layer of the item it is about, or the highest one if it is about several.

Use only what you can still see in the conversation. Where part of it is missing, write "Earlier moves not recorded" in its place, and quote the opening words only if you can see them.

### Before you show the page

Check that every ID in brackets has an item on the page, that every ref repeats its item's statement, that every move names the item it came from, and that no knowledge rests on an assumption. Correct what fails.

## Coming back

The person can come back with the page or a test result. Keep what is settled, and start from the open items or from the step that the result changes. If the page has no IDs, add them when you write the new page, and leave out any evidence and earlier moves that the old page doesn't give.

- **IDs stay the same.** Give a new item the next unused number.
- **An item that changes kind gets a new ID**, and its line names the old one, such as "F6 (was A2). <fact>". Move it to its new section, and update every ref to "[F6]". Where an assumption became a fact, change "Assumes" to "Rests on".
- **An assumption that turns out wrong keeps its ID.** Cross it out, name the fact that disproves it, and check again whatever rests on it.
- **A finished item keeps its ID and stays on the page**, because the journey refers to it. Give a test its result. Cross out an open item that is settled and add "Settled: <what settled it>". Cross out a limit that was lifted, add "Lifted: <who lifted it and when>", and remove every "Ruled out by" that names it.
- **The journey continues.** Add the new moves after the old ones, and update "You are here".
