# 15. Never lose or overwrite progress

Date: 2026-12-27
Status: Accepted

## Context

Progress exists only in the browser of the player (ADR 4).

## Decision

The state is saved after every answer. Imports merge and keep the better value. An unreadable state blocks saving until the player downloads a copy or resets on purpose.

## Consequences

- Importing the same file twice changes nothing.
- Profiles are matched by id, then by name, so two players with the same name are merged on import.
- While saving is blocked, new progress is lost, and the app says so.
