# 6. No third-party requests at runtime

Date: 2026-12-27
Status: Accepted

## Context

Requests to font or script CDNs pass on the IP addresses of children and break offline use.

## Decision

Ship fonts, engine and models with the build. Use neither Draco, Meshopt nor KTX2, because their decoders load from a CDN by default. A browser test fails on any foreign request.

## Consequences

- Models are kept small by design instead of by heavy compression: at most 5 MB in total.
- Font licences are shipped with the fonts.
