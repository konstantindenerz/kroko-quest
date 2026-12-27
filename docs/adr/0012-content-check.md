# 12. Validate content in tests, not at start-up

Date: 2026-12-27
Status: Accepted

## Context

New worlds will be added over time, partly by people who do not know the code.

## Decision

`check()` collects every problem with its place and reports them in one error. It runs in tests and during development only.

## Consequences

- A content file can be fixed in one pass.
- App start stays fast, because no generator runs just for validation.
- Structure is checked for every world automatically; the solution tests of a new world have to be registered (see docs/adding-content.md).
