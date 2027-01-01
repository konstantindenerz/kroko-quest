# 23. Safari 15 is the oldest supported browser

Date: 2027-01-01
Status: Accepted

## Context

The child also plays on an iPhone 7. Its last system is iOS 15.8, so its browser stays Safari 15 for good. The app showed only the background there: two patterns that look behind (`(?<=…)`) stopped the whole script, because Safari knows them from 16.4 on. The build tool aimed at Safari 16.4 as well and wrote the size queries of the styles in a form that Safari 15 ignores.

## Decision

The app has to start and look right in Safari 15. The build is made for it (`build.target` in `vite.config.js`). Where a newer feature is used, the older browser gets a second form next to it instead of a simpler app:

- Patterns do not look behind.
- Mixed colours (`color-mix`) have a rule in `@supports not (…)` right after the rule they belong to, so that the order of the styles stays the same.
- The three rules that ask for the width of the card (`@container`) have a twin that uses classes written by `fit.js`.
- Models are unpacked by `src/stage/inflate.js` where the browser has no `DecompressionStream`.

## Consequences

- A test reads the source for patterns that look behind, for the build target and for the second forms in the styles. It cannot see every new browser feature; a new one has to be checked against Safari 15 by hand.
- The second forms are not exact everywhere: glows around buttons are tighter instead of more transparent.
- Not covered: `text-wrap: balance` and `overscroll-behavior` simply do nothing there.
- Emulation in Chromium does not count as proof; the iPhone 7 itself does.
