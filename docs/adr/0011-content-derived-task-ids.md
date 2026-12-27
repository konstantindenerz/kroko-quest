# 11. Task ids are derived from the content

Date: 2026-12-27
Status: Accepted

## Context

Progress must survive adding, moving and removing tasks.

## Decision

The id of a task is a hash of its type, question and solution. Maths tasks are generated and use the stable key of their skill.

## Consequences

- Tasks can be reordered freely.
- Correcting a question or a solution resets the progress of that one task only.
