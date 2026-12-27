# 16. Write and read our own GLB subset

Date: 2026-12-27
Status: Accepted

## Context

The usual compression decoders come from a third-party server by default (ADR 6), and the general glTF loader adds many files to the download. Our models use only a small part of the format.

## Decision

Blender does the modelling and meshing. `3d/lib.py` writes the GLB files with packed normals, colours, weights and rotation keys. The stage reads exactly this subset with a small reader of its own. Check scripts validate names, budgets and structure of both models.

## Consequences

- Small files, no decoder and full control over instancing.
- Models are changed in the scripts, not by hand in Blender.
- A new glTF feature needs code in the writer, the reader and the checks.
