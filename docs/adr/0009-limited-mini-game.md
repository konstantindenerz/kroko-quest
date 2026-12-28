# 9. The mini game is a limited reward

Date: 2026-12-27
Status: Accepted

## Context

A reward should motivate without replacing the learning.

## Decision

- A ride lasts at most 40 seconds.
- A cleared level grants five plays, once. The daily mix adds one play per day.
- Three rounds with at least 70 % right at the first try add one play. Neither they nor the mix lift the stock above five.
- After two plays in a row a learning round comes first.
- The stages of the ride only bring points, no plays.

## Consequences

- Play time stays short by construction.
- Progress never depends on the mini game.
