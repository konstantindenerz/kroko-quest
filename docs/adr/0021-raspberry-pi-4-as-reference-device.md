# 21. A Raspberry Pi 4 is the weakest supported device

Date: 2026-12-27
Status: Accepted

## Context

On a small Linux handheld the game showed only still pictures instead of the 3D world. The project owner then set the requirement: the game has to run on a Raspberry Pi 4 with 4 GB. Until now it was only measured on fast computers.

## Decision

The Raspberry Pi 4 with 4 GB and Chromium is the reference device for performance. The 3D world has to run there, with a reduced quality level. Still pictures remain only for browsers that cannot draw 3D at all. It has to run smoothly: at least 30 frames per second at 720p, 95 % of the frames under 40 ms, no pause over 100 ms after loading, and typing reacts within 100 ms. This is checked on real hardware.

## Consequences

- Quality levels are defined in one place and chosen automatically.
- The lowest level keeps the look: 3D world, animated character, neon glow, moving water and sparks. Effects are rebuilt in a cheap way, not removed. Savings start with resolution and post-processing.
- Every new effect needs a cheap version for the lowest level.
- Rules and speed of the game must not depend on the frame rate.
- Emulation on a fast computer does not count as proof.
