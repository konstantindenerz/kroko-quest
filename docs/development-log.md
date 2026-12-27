# Development log

What was tried, what feedback came back and what changed because of it. Entries are written when things happen and are not polished afterwards. Dead ends stay in.

## 2026-12-13: Predecessor

- A 2D learning app with two subjects (English, maths), a long scrolling island map and a small side-view 3D crocodile. Its learning logic, task types and tests are the starting point for this project.
- What did not hold up: one long map per subject, fixed profiles, a layout tied to one single exam date.

## 2026-12-27: Concept

- Goal set: a public static site with free profile names, content grouped into levels, and a reward at the end that does not distract from learning.
- Five names were compared: Kroko Quest, Kroko Kahuna, Krokopolis, Goldinseln, Lernlagune. Kroko Quest was chosen.
- First plan kept the old look. Feedback: make it fully 3D with a real character. The plan was rewritten.
- Theme: an 80s neon city was proposed and accepted, first with a pink and orange sunset. Feedback: not too much pink. The palette moved to turquoise, cyan, violet, orange and gold, with pink in small doses. Flamingos were added later.

## 2026-12-27: Character, first draft

- Built from signed distance functions in Blender: upright, white blazer, turquoise shirt, sunglasses, five clips.
- Result: worked technically, but the big head and round eyes looked made for small children. The file was 4.2 MB with about 120,000 faces, far too heavy for phones.
- Feedback: it has to be cool for 16-year-olds as well. Consequence: new proportions, three variants to choose from, and a budget of 1.5 MB and 45,000 triangles.

## 2026-12-27: Engine and scope

- three.js was planned at first, as in the predecessor. The request for a game engine led to Babylon.js (ADR 1).
- Vocabulary changed from letter tiles to typing on the keyboard (ADR 8).
- Added on request: more animation and light effects, with limits for photosensitivity and reduced motion.
- Code and docs switched from German to English (ADR 10).
- First commit. The work before it is described above; everything after it is visible in the history.
