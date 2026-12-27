# 18. One full-screen world instead of 3D windows in a page

Date: 2026-12-27
Status: Accepted, extends ADR 5

## Context

In the first complete build the 3D canvas moved between framed slots of a web page. The project owner tried it and said it felt like separate windows made by different people, not like a game.

## Decision

The canvas fills the screen at all times and is never moved or framed. Map, islands, tasks, chest and surf are places in one world, and the camera travels between them. Controls are a head-up display above the scene. Tasks stay in HTML for readability and typing, but sit on a board that stands in the scene. One owner is responsible for interface and stage.

## Consequences

- No page layout and no page scrolling during play. Long content scrolls inside its board.
- The stage reports where the board is, and the interface follows it.
- Without WebGL the still images fill the screen in the same layout.
- The 3D scene is always visible, so it must stay cheap while the player reads and types.
