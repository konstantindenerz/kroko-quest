# 14. One simulation for the 3D and the 2D mini game

Date: 2026-12-27
Status: Accepted

## Context

Rewards must work on devices without WebGL, and fairness must be testable.

## Decision

The rules of the mini game live in a simulation without any drawing code. The 3D stage and a simple 2D canvas both render it.

## Consequences

- Same course rules and scores everywhere.
- The simulation is tested in Node with a fixed seed.
- The 2D version looks plain.
