# Visual report

The report is the finished template plus one block of data. The template works out color, layout, state and what falls, so write only the data.

The template explains each section in the full text and shows the direction of each move with an arrow. Readers can hover over, focus or tap a symbol in the legend for its meaning. Leave these explanations and icons out of the data.

1. Copy `assets/visual-report.html`, in this skill's folder, to a new file with a short name for the problem, such as `quieter-mornings.html`. Copy it as it is. You don't need to read it.
2. Append the data to the end of the copy, as one JSON object in UTF-8. The last line of the template opens the data block, so nothing may follow the JSON. Escape text for JSON only, and leave `<`, `>` and `&` as they are.
3. Check the result. Open it in a browser if you can: a red box at the top names whatever is broken. Otherwise, check that the JSON parses and that every ID in a list of refs, in `chosen` and in the journey names an item. In the journey, `choice` refers to the method in `chosen`. An old ID in `was` is not an item. Correct the data until nothing is broken.
4. Tell the person where the file is.

## The data

Say what the page says: the same items, IDs, statements and moves, in the same order and words. Leave out every field that doesn't apply.

```json
{
  "start": "We need a bigger flat.",
  "stopped": "Stopped at step 8",
  "next": "Swap the bedrooms on Monday.",
  "chosen": "M1",
  "because": "it costs nothing and can be undone in an hour",
  "others": { "text": "The kids want to stay in the same room.", "rests": ["A3"] },
  "items": [
    { "id": "P", "kind": "P", "text": "The kids wake at 6 every weekday." },
    { "id": "G", "kind": "G", "text": "Everyone sleeps until 7 on weekdays." },
    { "id": "Q", "kind": "Q", "text": "Find a way to sleep past the noise at 6, given a quiet back bedroom, within the landlord's rules.", "rests": ["K1", "F3", "C1", "L1"] },
    { "id": "F1", "kind": "F", "text": "The kids woke at 6 on 9 of the last 10 weekdays.", "evidence": "sleep diary" },
    { "id": "F2", "kind": "F", "text": "The sweeper noise wakes the kids as it passes their window.", "evidence": "both parents saw them startle awake at the first sweep, even when it came an hour late" },
    { "id": "F3", "kind": "F", "was": "A4", "text": "The back bedroom is quiet at 6.", "evidence": "slept there three times" },
    { "id": "F4", "kind": "F", "text": "The kids slept until 7:30 in a smaller flat.", "evidence": "both parents were there", "disproves": ["A1"] },
    { "id": "K1", "kind": "K", "text": "The kids wake at 6 because the sweeper passes their window.", "rests": ["F1", "F2"], "stops": "the sweeper's route changes" },
    { "id": "A1", "kind": "A", "text": "The kids wake because the flat is too small.", "wrong": true },
    { "id": "A2", "kind": "A", "text": "The kids will settle in the back room.", "check": "the small test" },
    { "id": "A3", "kind": "A", "text": "The kids like sharing a room.", "check": "ask them both" },
    { "id": "L1", "kind": "L", "mark": "inherited", "text": "We may not change the windows.", "setBy": "the landlord" },
    { "id": "L2", "kind": "L", "mark": "chosen", "text": "We don't move during the school year.", "lifted": "both parents, 3 January" },
    { "id": "C1", "kind": "C", "text": "Both kids sleep until 7 on four weekdays out of five.", "rests": ["F1"] },
    { "id": "M1", "kind": "M", "text": "Swap the bedrooms.", "rests": ["K1", "F3", "A2"] },
    { "id": "M2", "kind": "M", "text": "Seal the front windows.", "rests": ["K1"], "ruledOutBy": ["L1"] },
    { "id": "M3", "kind": "M", "text": "Move to a bigger flat.", "rests": ["A1"], "fails": ["C1"] },
    { "id": "T1", "kind": "T", "text": "Swap bedrooms for five nights, by 8 January, at no cost.", "checks": ["A2"], "goAheadIf": "they sleep until 7 on four days", "stopIf": "they wake before 6:30 twice", "ifUnclear": "run it for one more week", "result": "they slept until 7 on two days" },
    { "id": "O1", "kind": "O", "text": "Does the window rule cover a removable seal?", "checks": ["L1"], "settled": "the landlord says it does" }
  ],
  "journey": [
    { "direction": "start", "to": ["M3", "P"] },
    { "ask": "What would a bigger flat give you?", "direction": "climb", "from": ["M3"], "to": ["G"] },
    { "gap": true },
    { "ask": "Which method fits best and why?", "direction": "across", "from": ["M1"], "to": ["choice"] },
    { "ask": "What has to be true for the swap to work?", "direction": "dive", "from": ["choice"], "to": ["A2"] },
    { "ask": "What is the cheapest way to find out?", "direction": "across", "from": ["A2"], "to": ["T1"] },
    { "result": "they slept until 7 on two days", "direction": "across", "from": ["T1"], "to": ["A2"] }
  ]
}
```

**Items**

- `kind` is the letter of the ID. The problem, goal and framed question are the items `P`, `G` and `Q`.
- `text` is the statement alone, without IDs. The refs go in lists of IDs:
  - `rests`: "Rests on" and "Assumes", and the refs inside knowledge and the framed question.
  - `checks`, `ruledOutBy` and `fails`: the labels with the same names.
  - `disproves`: goes on the fact, not on the notion that it disproves.
- `wrong` marks a crossed-out notion. A limit that was lifted has `lifted`, and an open item that is settled has `settled`.
- `mark` is `real`, `chosen` or `inherited`.
- `was` is the old ID of an item that changed kind.

The report includes “What others need” among the statements that fall if a supporting item is wrong. List its direct support in `others.rests`. The report follows those refs through the other items.

**Journey**

- The first entry has the direction `start`, and `to` lists what the opening words contained. Leave out `start` at the top if you can't see the opening words.
- A move has the question in `ask`, or a test result in `result`. `direction` is `dive`, `climb` or `across`, and `to` names the main item first.
- Use a method ID such as `M1` in `from` or `to` when the move concerns the method. Use `choice` when it concerns the decision to use that method. The report shows the method and its reason from `chosen` and `because`. Use `choice` only with a chosen method. Do not add another item.
- When the choice changes, replace `choice` in the earlier moves with the previous method ID before you change `chosen`. Otherwise, the report would show the new method in earlier moves.
- `{ "gap": true }` stands where moves are not recorded.
- "You are here" is whatever the last move reached, so leave it out.
