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

## 2026-12-27: Content

- Both worlds moved to the new structure of three levels with four islands. English was rewritten around an invented radio crew; the maths generators stayed and lost only names and places.
- Every vocabulary task became a typing task. While checking, choices such as "Are" next to "are" and wrong letter-sound tips turned up and were fixed.
- Known gap: no native speaker has read the English texts yet.

## 2026-12-27: World models and choice of variants

- 23 models built in Blender: four islands, a finale arena, skyline, flamingos and props. The same scene was rendered in three moods.
- Review: the beach bar showed bottles and a cocktail sign. It becomes a juice bar.
- A page with variants for character, mood, flamingos, title, task card and light effects was put up for a decision. Chosen: surfer, sunset, mixed flamingos, script title, bright card, balanced light. The character was chosen from its description, before pictures existed.
- New request: a white 80s sports car. It is built as an original design, because real models and logos are protected.

## 2026-12-27: App

- The learning logic of the predecessor was split into modules without DOM access; the interface was rebuilt. A browser run plays every island of both subjects without WebGL.
- Review of the screenshots: celebration and mini game work well. On the phone map the island labels covered islands and the character, so the stage layout goes back for another round.
- Not tested yet: real phones and tablets, Safari, Firefox.

## 2026-12-27: Character, second draft

- The surfer replaced the first draft: about 1.5 MB and under 45,000 triangles instead of 4.2 MB and 120,000 faces, now with twelve clips and gear.
- Review: shirt, necklace and pose work. The eyes are too wide open and look stiff instead of relaxed, the neck is too thin, and the shorts need a plain, loose front. It goes back for another round.

## 2026-12-27: Character, third draft

- Smaller eyes under heavy lids, one raised brow, a crooked grin, a stronger neck and plain, loose shorts. Accepted as the character for the game.
- The cut-out picture for devices without WebGL showed an open mouth from the front and looked like a grimace. It now shows the calm pose from the side.
- Known flaws: with the jacket a bit of shirt shows at the right armpit; toes dip slightly into the ground while running and dancing.

## 2026-12-27: Stage

- Map, task, chest and surf scenes run on one canvas. The fairness of the mini game is tested on 400 generated courses that always leave a free path.
- The map layout was redone after the screenshot review. On phones, labels of the back row still cover some palm tops.
- About 60 frames per second in a desktop browser. Not measured on phones.

## 2026-12-27: First complete local build

- All parts run together: 62 unit tests and the browser run through every island, with and without the 3D stage, pass.
- The build was searched for personal data; nothing was found.
- Waiting for the client to try it. Nothing is published yet.

## 2026-12-27: Client tries the first build

- Feedback: the character has no sunglasses at the start; the water is cool; but interface and 3D look like parts by different people, like single windows instead of a game.
- Cause: interface and stage were built separately and joined through framed slots.
- Consequence: both get one owner and are rebuilt around a full-screen world (ADR 18).

## 2026-12-27: Engine questioned

- The client likes the look of the example games of b2d (github.com/bjarneo/b2d) better and asked whether another engine is needed.
- Checked: b2d builds games for Linux and Android only and has no browser target, so it cannot serve a static web page.
- Conclusion: the gap is direction, not engine. We stay with Babylon.js (ADR 1) and take over the principles: few bold slanted shapes, large type and numbers, a world that reacts to every action, dense particles, stronger contrast and a sun that beats with the music.

## 2026-12-27: Working in rounds

- The rebuild is split into playable rounds, and the client reviews each one: 1 map, flight and task; 2 opening and world selection; 3 chest, celebrations and gear; 4 surf game; 5 polish and performance.

## 2026-12-27: Own islands, first eight

- Level 1 of both subjects has its own island models. English uses natural shores, quays and piers in warm materials, maths uses machined slabs with exact edges, clipped trees and crystals.
- Signs on the maths islands follow the lessons and show only correct calculations.
- Not yet seen inside the app. The remaining 16 islands and two finale places wait for the client's opinion.

## 2026-12-27: Unknown words found in the English world

- The client asked whether all content comes from the class material. A comparison showed that it does not: 20 of 132 typed answers do not occur in it, 10 of them names of invented characters. Many sentences also use words the class has not learned.
- Cause: the brief for the rewrite asked for new characters and places, but gave no word list as a limit.
- Consequence: ADR 20, a correction of the English world and a test against a word list. Maths is checked against its material as well.
- Decision by the client: the original tasks stay. The English world is restored from the predecessor; only personal data and names change, and vocabulary is typed.
- Restored: 539 English tasks with their original ids, 11 duplicates merged, 155 answers are typed. None of the typed answers is an unknown word; only names spelled out aloud are new.
- Maths compared with the predecessor over 47,700 seeded runs: only names and personal details differ.
- The restored English file is not committed yet, because a reading text in it is too close to the textbook for a public repository.

## 2026-12-27: Round 1 finished

- Full-screen world, head-up display, flight to the island, task board in the scene, surfing character with stunts, own islands for level 1, real full-screen mode.
- 71 unit tests and both browser runs pass. Found on the way: a resumed English round showed a maths island, and answers were cut off on phones in landscape.
- The client gets it as a private preview. Real phones are still untested.

## 2026-12-27: Feedback on round 1

- The client played the preview. The form for exam dates looks complicated and does not explain itself: it goes, together with the countdown on the map and in the report.
- The frame of the board should be cooler. The small angles in its lower corners have no meaning to the player and go.
- The gear screen is unclear: text boxes with dashed borders, no pictures, nothing that says "locked".
- On a small phone the board covers the character, and the map breaks at very narrow widths. New rule: a strip of the scene stays free at the top, and the character is always completely visible while playing. A test checks this for ten screen sizes.
- The start of an island has too much text. New rules for the interface: symbol and number instead of a sentence, one thought per line, running text upright, two equal cards for "round" and "boss". The learning texts themselves do not change.
- Wishes for the scenery: bigger flamingos, and sharks in the background. The sharks stay behind the character and never attack; they are scenery without any vocabulary.
- The character's shirt should look more like Miami in the eighties and may carry more pink. The rest of the scene keeps its measured use of pink.
- The task "build the short form" was hard to read: the place for the answer was an empty area. Three layouts were built as a clickable sketch; the client chose the three steps.
- The invented school name appeared without the word "School" in seven sentences and could not be understood. Fixed, saved progress stays valid.
- It was unclear how to leave a screen. New rule: the way out sits on the board itself, always in the same corner and with its target as text; no screen may be a dead end. A test checks this.
- New rule: the content of a board adapts to its width and height, so that players almost never scroll inside it. Exceptions are reading texts, the writing task and the report. A test measures every task.
- Three frames and three shirts were built in the game. The client chose the frame with the sun and the shirt with palm leaves.
- The client asked again for the original English texts. The tasks had been restored, but names of people and places were still replaced. The original names are back. All 550 tasks of the predecessor were compared one by one: none is missing, none was added.
- Idea by the client: the reward game is about dodging sharks, stays short and always leads back to learning.
- Wish: from time to time the character looks at the player and makes a cool gesture. Found on the same picture: from the side an eye shows below the sunglasses, so they need a better fit.
- The game showed only still pictures on a small Linux handheld. New requirement: it has to run in 3D on a Raspberry Pi 4 with 4 GB (ADR 21). The cause is being measured on the device.
- Wish: a yellow rescue boat passes in the background and its lifeguard says a cool line in a speech bubble. Planned with an own character and own lines, without names, logos or quotes of a real series or actor.
- Round 1b, part 1: sun frame, palm shirt, tasks in three steps, visible way out, explanations that wait, keyboard play, longer first ride, own landmarks for all 26 places, models packed as JSON because one host refused GLB files.
- The client approved the local state of round 1b, part 1. The public preview now shows it.
