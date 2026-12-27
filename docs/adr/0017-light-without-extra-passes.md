# 17. Fake reflections instead of extra render passes

Date: 2026-12-27
Status: Accepted

## Context

The neon look depends on reflections. Phones are the main target, and mirroring the scene would draw it twice.

## Decision

Standard materials with a small reflection cube painted by code. The water shader calculates the mirror image of up to twelve lights, the sun and the city glow. Quality drops in five steps when the frame rate falls, but not when the device itself is locked to 30 frames per second.

## Consequences

- Colourful water at low cost and without image files.
- Objects themselves are not mirrored.
- Measured only in a desktop browser so far. Real phones still have to confirm it.
