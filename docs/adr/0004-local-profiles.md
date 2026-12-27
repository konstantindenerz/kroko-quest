# 4. Keep profiles and progress in local storage only

Date: 2026-12-27
Status: Accepted

## Context

Children use the app. Accounts would mean collecting personal data.

## Decision

Players choose a name and can create any number of profiles. Everything stays in local storage under one key. Export and import work through a file. An unreadable state is never overwritten.

## Consequences

- No sign-in, no tracking, no server.
- Progress does not move between devices by itself, and clearing browser data deletes it. The UI says so and offers the export.
