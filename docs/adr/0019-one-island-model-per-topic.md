# 19. One island model per topic, one file per world

Date: 2026-12-27
Status: Accepted

## Context

All levels of both subjects shared four island templates. The project owner wants every island to be different and English and maths to be clearly distinct.

## Decision

Each island gets its own model with a landmark that fits its topic. The models of a world live in their own file, `islands-<world id>.glb`, loaded when the player enters that world. A shared kit of parts in the Blender scripts keeps the style consistent. `world.glb` keeps the shared props and the old templates as a fallback.

## Consequences

- 24 islands and two finale places, all recognisable by their silhouette.
- Only the active world is downloaded.
- New content can start with the fallback islands and get its own models later.
