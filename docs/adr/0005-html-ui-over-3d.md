# 5. Keep tasks in HTML above a single 3D canvas

Date: 2026-12-27
Status: Accepted

## Context

Tasks must be sharp, accessible and typable, while the world should be fully 3D.

## Decision

One canvas sits behind the interface. Tasks, buttons and forms are HTML. The stage reports screen anchors and the app places real buttons there. The app is fully playable without the stage.

## Consequences

- Screen readers, keyboard and on-screen keyboards work.
- Devices without WebGL 2 get stills rendered from the same models.
- Positions must be synchronised between stage and app.
