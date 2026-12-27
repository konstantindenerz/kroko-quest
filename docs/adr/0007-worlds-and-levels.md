# 7. Structure content as subjects, worlds, levels and islands

Date: 2026-12-27
Status: Accepted

## Context

One long map meant a lot of scrolling and had no place for new topics.

## Decision

A subject holds worlds, a world holds three levels of four islands and a finale. The map shows one level. A new topic is a new world: one content file plus one registry entry, validated by `check()`. Nothing is locked, and finished parts stay repeatable.

## Consequences

- The map needs no long scrolling, however much content is added.
- Island and skill ids are stable, since saved progress depends on them.
