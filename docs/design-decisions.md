# Design decisions

Technical decisions are in `adr/`. This page lists what the game should look and feel like.

## Look
- 80s neon city at sunset, without references to a brand or show. Pink is an accent, except on the shirt.
- Boards are bright and calm, so the neon never competes with reading. Their frame is a neon tube with a striped sun.
- Kroko should work for players up to 16: relaxed, never childish, always with sunglasses and always surfing.
- Every island has a landmark that fits its topic.
- Nothing flashes more than three times per second. Reduced motion turns effects off.

## Playing
- One full-screen world with camera flights instead of page changes.
- Kroko stays completely visible at every window size.
- Every screen has a visible way out in the same corner.
- Boards adapt to their size. Only long reading texts, the writing task and the report may scroll.

## Learning
- Tasks come from the class material and are not reworded (ADR 20).
- Every task has the same order: instruction, given text, answer.
- Typed words get help in stages: letters to compare, first letter and length, then the solution, to be typed or passed.
- No task can hold a player up: "Aufdecken" shows the solution at any time. The task counts as not known and returns once at the end of the round. In the finale "Überspringen" passes it without points.
- Text that has to be read stays until the player moves on.
- Short, friendly sentences. Mistakes are normal.

## Surf game
- Dodging sharks, 40 seconds at most, and only as a reward for learning.
- Plays: five for a cleared level, one a day for the mix, one for three good rounds.
- After two plays in a row a learning round comes first.
