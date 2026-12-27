# 8. Vocabulary is typed on the keyboard

Date: 2026-12-27
Status: Accepted

## Context

Picking or tapping a word trains recognition, not spelling.

## Decision

Every vocabulary task is a typing task (`t: "v"`). A word counts as known only after it was typed correctly. Mistakes are shown letter by letter, followed by hints and then by copying the solution. Tiles remain for sentence building only.

## Consequences

- Autocorrect and suggestions are switched off for the input.
- The layout must stay usable with an open on-screen keyboard.
