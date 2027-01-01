# Development log

Short notes on what was tried and why it changed.

## December 2026

- **Start:** a 2D learning app with English and maths was the base. Its tasks, learning logic and tests carried over.
- **Look:** 80s neon city at sunset. Turquoise and violet lead, pink stays an accent.
- **Character:** three drafts. The first looked made for small children and weighed 4.2 MB. The third is a surfer with sunglasses at about 1.5 MB.
- **Engine:** three.js first, then Babylon.js. b2d was checked and has no browser target.
- **First build dropped:** interface and 3D felt like separate windows. Everything now lives in one full-screen world.
- **English tasks:** a rewritten version used words the class does not know. The original tasks and names are back, and a test checks the word list.
- **Playtest, round 1:** exam dates removed, one layout for all tasks, a visible way out of every screen, almost no scrolling inside boards, and explanations that wait for the player.
- **Raspberry Pi 4:** the first measurement showed 11 to 14 frames per second. A test version with cheap water and sky reached about 30 in full screen.
- **GLB files:** one host answered them with 403, so models are packed as JSON.
- **Second English world:** clubs, questions with do and does, how often, a ghost story. 154 words and all 78 printed example sentences are typed. Vocabulary islands show how many words are known and turn gold only when all are.
- **Last words of the previous unit:** 16 words printed at the top of the new word list belong to world 1. They are in its vocabulary island and its exam now, with their example sentences.
- **Subject and world in one menu:** subject tabs and a separate world button did not show which world belongs to which subject. One line, "Englisch · Welt 1", now opens a list with the worlds below their subject. It replaces the screen with the archipelagos. On phones the lettering is gone from the map, and sound and full screen moved behind the profile button.
- **Grade:** the menu of the map says that the topics are from grade 5. A switch between grades follows with the first world of grade 6.
- **Long finale:** the row of lights pushed the board beyond a phone screen from about 40 tasks on. The gaps are narrower now and a test measures the board.
- **Words first:** the vocabulary islands asked for words nobody had seen in the app, which only led to the help. Every word now has a card with its meaning and printed sentences. A round shows five new words, asks each one after another word and again at the end, and the daily mix brings them back until they were right on three days. One button per island, no choice between learning and practising.
- **Flags:** on a card the English word and its German meaning often look alike (hobby, Hobby). A small British flag now marks the English word and the field it is typed into, a German one the meaning. Only vocabulary has them; grammar and reading are English throughout. They are drawn in the app because flag emoji are missing on some devices.

## January 2027

- **iPhone 7:** the app showed only the background there. Safari 15 refused the whole script because of two patterns that look behind, and the build wrote the size queries in a form it ignores. Both are fixed, the build now aims at Safari 15, and mixed colours, the width rules of the card and the unpacking of the models have a second form for it. Checked in Chromium with these features switched off; the app then started on the phone.

## Open

- Real phones, Safari and Firefox are untested.
- No native speaker has read the English texts.
