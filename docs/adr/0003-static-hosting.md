# 3. Host as a static site on GitHub Pages

Date: 2026-12-27
Status: Accepted

## Context

The app has no server side and should live below an existing custom domain.

## Decision

Use a repository of its own named `kroko-quest`, so GitHub Pages serves it at `/kroko-quest/`. Vite builds with a relative base into `dist/`, and a GitHub Actions workflow tests, builds and deploys it. `docs/` stays free for documentation.

## Consequences

- No generated files in the repository.
- All asset URLs must be relative.
- The site shares its origin, and so its local storage, with other pages of the domain. All keys carry the `kroko-quest` prefix.
