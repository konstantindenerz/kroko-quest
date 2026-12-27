# 13. Pronunciation uses local voices only

Date: 2026-12-27
Status: Accepted

## Context

Some browser voices send the text to a server. ADR 6 rules out foreign requests.

## Decision

Only voices the browser reports as local are used. Where none exists, listening tasks whose transcript would reveal the answer are replaced by other tasks of the same island.

## Consequences

- Some devices have no pronunciation.
- Rounds keep their length, and every island can still be cleared.
