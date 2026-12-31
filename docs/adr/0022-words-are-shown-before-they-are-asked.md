# 22. Words are shown before they are asked

Date: 2026-12-31
Status: Accepted

## Context

A vocabulary island asked for words the app had never shown. In the first round of an island ten of fourteen tasks were words and printed sentences to type from memory, many of them several words long. A child who had not learned the unit could only fail twice and then copy the solution. The help was made for forgotten words, not for new ones. The project owner saw that this frustrates and asked for a way to learn the words first, without leaving the class material.

Studies on spelling and vocabulary point the same way: recalling a word beats copying it, as long as the correction follows at once; one right answer on each of three days holds far better than three on one day; the distance between seeing a word and being asked counts more than the size of the set; guessing before seeing does not reliably help recall; few mistakes at the start help weaker learners most. Only summaries were read, the studies are small, and none of them is about typed English vocabulary in grade 5.

## Decision

A word of a vocabulary island has a card: the word as the list prints it, its meaning, its printed sentences and the tip. No word and no printed sentence is asked before its card was shown.

- A round introduces five new words. Each one is copied once on its card, asked a first time with the first letter of every word after another word has come between, and a second time without help at the end of the round. Only the second question is booked.
- After the second mistake a word with a card gets the card back instead of a third guess.
- A word is new, learned (right at the first try) or sure (right on three different days). This follows from the record every task has; no new saved state.
- Learned words return at the start of later rounds and in the daily mix until they are sure.
- Once every word of an island is learned its rounds are the full ones, dictation included. Gold keeps its rule.
- The player has one button per island and never chooses between learning and practising.
- After fifteen new words on one day the island suggests to go on tomorrow. Nothing is locked, and the app knows no exam date: the pace is a fixed number.

## Consequences

- The cards use the word list only, so ADR 20 holds without new content. A test checks that every printed word has a card and every printed sentence stands on one.
- ADR 8 holds: every step is typed.
- An island with 22 to 30 words needs five or six rounds before its full round appears.
- A word that is wrong later is new again and comes back as a card.
- A new world with a word list gets all of this by marking its words with `card`.
