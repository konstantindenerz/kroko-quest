/* English, world 1: be, can, there is, time and date, vocabulary, listening, writing.
   Setting: Port Lumen, an invented coastal town with a youth radio station in the old lighthouse. All characters and places are invented.
   Facts that every sentence in this file must respect:
   Zoe Marlow, 14, host, from Port Lumen, at Lumen High, little sister Ivy (turning 13). Kai, 13, new, from Leeds, makes the beats, can't swim.
   Priya, 14, sound engineer, at Saltwater School, Zoe's best friend, brother Arjun (Year 11). Theo, 15, reporter, always late, at Lumen High,
   his mum is a ship's captain and in Canada, his dad is at home in Harbour Street. Ms Hart runs the station. Disco is a flamingo on the pier. */
import { V, B, T, C, clockRead, clockSet, clockHear, phrase, clockSteps, grade, shuffle, withIds, worldWithIds } from "./kit.js";

/* ================= Rules shown to the player ================= */
/* The app shows " · " as a new line and " → " as an arrow. */
const R = {
  short: "Der Apostroph ersetzt den fehlenden Buchstaben.",
  neg: "Kurzform verneint: is not → isn't · are not → aren't",
  negI: "Bei I sagt man: I'm not",
  ans: "Kurzantwort, nicht nur Yes oder No: Yes, I am. · No, I'm not. · Nach Yes keine Kurzform",
  qw: "Fragewort → am/is/are → Rest",
  qy: "Frage: am/is/are springt nach vorn",
  adj: "Es zählt das Wort direkt dahinter.",
  imp: "Befehlsform: Open the door. · Beim Verbot kommt don't dazu: Don't open the door!",
  can: "can und can't gelten für alle Personen · Das Verb steht direkt hinter can oder can't",
  canq: "In der Frage steht Can ganz vorn.",
  one: "There is benutzt man bei einer Sache (Einzahl)",
  many: "There are benutzt man bei mehreren Sachen (Mehrzahl)",
  no1: "Einzahl verneint → There isn't a …",
  noM: "Mehrzahl verneint → There aren't any …",
  thq: "Is there …? ist die Frage Einzahl · Are there …? ist die Frage Mehrzahl",
  aan: "Hör hin: Vokal-Klang am Anfang → an · sonst → a",
  ord: "Zahl + th · Besondere Schreibweisen: first, second, third, fifth, eighth, ninth, twelfth, twentieth, thirtieth",
  teen: "-teen: lang und hinten betont · -ty: kurz"
};
const PREP = { in: "in = Monat oder Stadt", on: "on = Tag oder Datum", at: "at = Uhrzeit oder Adresse", to: "to = wohin?" };

/* ================= Builders for this world ================= */
const WRITE_WORD = "Schreibe es auf Englisch.", WORD_GAP = "Welches Wort fehlt? Schreibe es.", LISTEN = "Hör genau hin.";
const NEGATE = "Mach das Gegenteil (verneint):", SHORT = "Antworte kurz:", ASK = "Stelle die Frage auf Englisch:", TO_QUESTION = "Mach eine Frage daraus:", SIGN = "Was sagt das Schild?", SAY = "Sag es auf Englisch:";
const word = (de, ans, tip) => V(WRITE_WORD, de, ans, tip);
const verb = (de, w, tip) => word(de, [w, "to " + w], tip);
const beGap = (q, right, rule) => C("Was fehlt?", q, [right].concat((q.startsWith("___") ? ["Am", "Is", "Are"] : ["am", "is", "are"]).filter(x => x !== right)), { rule });
const shortGap = (q, opts, rule) => C("Welche Kurzform fehlt?", q, opts, { rule });
const pronoun = (q, right, others, rule) => C("Welches Pronomen passt?", q, [right].concat(others), { rule });
const article = (w, right, rule) => C("a oder an?", "___ " + w, ["a", "an"], Object.assign({ fix: right, scene: { k: "log", w } }, rule ? { rule } : {}));
const prep = (q, right) => C("Welches Wörtchen passt?", q, ["in", "on", "at", "to"], { fix: right, rule: PREP[right] });
const hear = (say, opts, rule) => C(LISTEN, "Was hörst du?", opts, Object.assign({ scene: { k: "hear", say } }, rule ? { rule } : {}));
const hearName = (name, tip) => V(LISTEN, "Schreibe den Namen.", [name, name.toUpperCase()], tip, { scene: { k: "hear", say: name.toUpperCase().split("").join(", ") + "." } });
const hearWord = (w, tip) => V(LISTEN, "Schreibe das Wort, das du hörst.", w, tip, { scene: { k: "hear", say: w + "." } });
const hearNumber = (a, b, c) => C(LISTEN, "Welche Nummer ist es?", [a, b, c], { scene: { k: "hear", say: a.split("").join(" ") } });
const PLACES = ["in the studio", "in a shop", "at the beach", "at home"];
const hearPlace = (say, place, rule) => C(LISTEN, "Wo sind sie?", [place].concat(PLACES.filter(x => x !== place)), { scene: { k: "hear", say }, rule });
const hearCheck = (say, q, right, rule) => C("Hör zu. Right or wrong?", q, ["right", "wrong"], { fix: right, scene: { k: "hear", say }, rule });
const yes = { k: "echo", y: 1 }, no = { k: "echo", y: 0 };

/* ================= The crew (island s10) ================= */
const CREW = { k: "read", title: "Lighthouse Radio", text: "Lighthouse Radio is a small station in the old lighthouse in Port Lumen. The crew is on air every Friday at six.\nZoe (14) is the host. She's from Port Lumen.\nKai (13) is new. He's from Leeds. The beats are his job. He can't swim.\nPriya (14) is the sound engineer. She isn't at Lumen High like the others. She's at Saltwater School.\nTheo (15) is the reporter. He's always late. His mum is in Canada this year.\nMs Hart is the boss of the station. Her rule: no food in the studio!\nDisco is a flamingo. His home is the pier. He can't sing, but he's on every poster." };
const who = (q, opts, rule) => C("Lies die Steckbriefe. Was stimmt?", q, opts, { scene: CREW, rule });

/* ================= Islands ================= */
const s1 = { id: "s1", ico: "bricks", name: "am · is · are", sub: "be, Pronomen und Kurzformen", intro: "am, is oder are? Schau zuerst, wer gemeint ist. Der Rest geht fast von allein.", groups: [
  { n: 3, items: [
    beGap("Zoe and Priya ___ best friends.", "are", "zwei Personen = they → are"),
    beGap("I ___ from Leeds.", "am", "I → am"),
    beGap("Kai ___ new in Port Lumen.", "is", "Kai = he → is"),
    beGap("The headphones ___ cool.", "are", "headphones = they → are"),
    beGap("You ___ late!", "are", "you → are"),
    beGap("Disco ___ a flamingo.", "is", "Disco = he → is"),
    beGap("We ___ on air.", "are", "we → are"),
    beGap("This ___ a photo of our studio.", "is", "This → is"),
    beGap("There ___ 200 steps to the studio!", "are", "200 steps = Mehrzahl → There are"),
    beGap("My friends in the crew ___ OK.", "are", "My friends = they → are"),
    beGap("Priya ___ our sound engineer.", "is", "Priya = she → is"),
    beGap("___ you happy in Port Lumen?", "Are", "Frage: Are you …?"),
    beGap("The answer ___ easy: yes, I am!", "is", "The answer = it → is"),
    C("Was fehlt?", "Are you ready? – Yes, I ___!", ["am", "'m", "are"], { rule: "In Kurzantworten mit Yes keine Kurzform: Yes, I am." }),
    shortGap("It ___ small and very loud.", ["'s", "'re", "'m"], "It → 's"),
    shortGap("I like our boss. She ___ funny.", ["'s", "'re", "'m"], "She → 's"),
    shortGap("Priya ___ at Lumen High. She's at Saltwater School.", ["isn't", "aren't", "'m not"], "Sie ist an einer anderen Schule: is not → isn't"),
    shortGap("Theo isn't in the studio. He ___ on the ferry.", ["'s", "'re", "'m"], "He → 's"),
    shortGap("There ___ a flamingo on the pier, too.", ["'s", "'re", "'m"], "a flamingo = Einzahl → There's"),
    shortGap("I ___ on the pier now.", ["'m", "'s", "'re"], "I → 'm"),
    shortGap("My friends ___ here. They're in the studio.", ["aren't", "isn't", "'m not"], "Sie sind im Studio, also nicht hier: are not → aren't"),
    shortGap("Quiet, please! They ___ on air.", ["'re", "'s", "'m"], "They → 're")] },
  { n: 2, items: [
    pronoun("Ms Hart → ___", "she", ["he", "it"], "eine Frau → she"),
    pronoun("three boys → ___", "they", ["he", "it"], "mehrere → they"),
    pronoun("a skateboard → ___", "it", ["she", "they"], "eine Sache → it"),
    pronoun("Zoe's posters → ___", "they", ["it", "she"], "mehrere → they"),
    pronoun("Theo's dad → ___", "he", ["she", "they"], "ein Mann → he"),
    pronoun("The lighthouse is our studio. ___'s very old.", "It", ["He", "They"], "lighthouse = Gegenstand → it"),
    pronoun("Priya is in the studio. ___'s the sound engineer.", "She", ["He", "It"], "Priya = weibliche Person → she"),
    pronoun("Zoe and Kai are on air. ___'re very funny.", "They", ["He", "It"], "Zoe and Kai = mehrere Personen → they"),
    pronoun("Arjun is Priya's brother. ___'s in Year 11.", "He", ["It", "They"], "Arjun = männliche Person → he"),
    pronoun("The new microphone is great. ___'s very small.", "It", ["They", "He"], "microphone = Gegenstand → it"),
    pronoun("I love these songs. ___'re great.", "They", ["It", "She"], "songs = mehrere Sachen → they"),
    pronoun("Ms Hart is our boss. ___'s nice.", "She", ["He", "It"], "Ms Hart = weibliche Person → she"),
    pronoun("Kai and Theo are at the beach. ___'re friends.", "They", ["He", "It"], "mehrere Personen → they"),
    pronoun("Priya and I are in the crew. ___'re both fourteen.", "We", ["They", "I"], "Priya and I → we"),
    pronoun("My name is Kai. ___'m thirteen.", "I", ["He", "We"], "von mir selbst → I"),
    pronoun("Hurry up, Theo. ___'re late!", "You", ["He", "I"], "Ich spreche mit Theo → you")] },
  { n: 3, rule: R.short, items: [
    B("Baue die Kurzform:", "They are fourteen.", "they|'re|fourteen", "'s|'m"),
    B("Baue die Kurzform:", "I am at Lumen High.", "I|'m|at Lumen High", "'s|'re"),
    B("Baue die Kurzform:", "He is from Leeds.", "he|'s|from Leeds", "'re|'m"),
    B("Baue die Kurzform:", "It is loud.", "it|'s|loud", "'re|'m"),
    B("Baue die Kurzform:", "We are on the pier.", "we|'re|on the pier", "'s|'m")] }] };

const s2 = { id: "s2", ico: "no", name: "isn't · aren't · I'm not", sub: "be verneinen", intro: "Aus Ja wird Nein: isn't, aren't und bei dir selbst I'm not.", groups: [
  { n: 6, rule: R.neg, items: [
    B(NEGATE, "He is from Port Lumen.", ["he|is|n't|from Port Lumen", "he|is|not|from Port Lumen"], "are"),
    B(NEGATE, "They are in the studio.", ["they|are|n't|in the studio", "they|are|not|in the studio"], "is"),
    B(NEGATE, "We are at Saltwater School.", ["we|are|n't|at Saltwater School", "we|are|not|at Saltwater School"], "is"),
    B(NEGATE, "I am from here.", ["I|'m|not|from here", "I|am|not|from here"], "n't", { rule: R.negI }),
    B(NEGATE, "She is in Year 11.", ["she|is|n't|in Year 11", "she|is|not|in Year 11"], "are"),
    B(NEGATE, "You are late.", ["you|are|n't|late", "you|are|not|late"], "is"),
    B(NEGATE, "I am tired.", ["I|'m|not|tired", "I|am|not|tired"], "n't", { rule: R.negI }),
    B(NEGATE, "The songs are new.", ["the songs|are|n't|new", "the songs|are|not|new"], "is"),
    B(NEGATE, "Theo's mum is in Port Lumen.", ["Theo's mum|is|n't|in Port Lumen", "Theo's mum|is|not|in Port Lumen"], "are")] }] };

const s3 = { id: "s3", ico: "qa", name: "Yes, she is.", sub: "Fragen und Kurzantworten", intro: "Nur Yes oder No klingt schnell unhöflich. Mit zwei Wörtern mehr klingt es richtig.", groups: [
  { n: 4, rule: R.ans, items: [
    B(SHORT, "Is Ms Hart the boss of the station?", "yes,|she|is", "no,|he|isn't", { scene: yes }),
    B(SHORT, "Is Theo late again?", "yes,|he|is", "no,|she|isn't", { scene: yes }),
    B(SHORT, "Is Zoe from Leeds?", "no,|she|isn't", "yes,|he|is", { scene: no }),
    B(SHORT, "Are Zoe and Priya at different schools?", "yes,|they|are", "no,|she|is", { scene: yes }),
    B(SHORT, "Are Kai and Theo in the crew?", "yes,|they|are", "no,|he|aren't", { scene: yes }),
    B(SHORT, "Is Theo's mum in Port Lumen?", "no,|she|isn't", "yes,|it|is", { scene: no }),
    B(SHORT, "Are you at the beach now?", "yes,|I|am", "no,|you|are", { scene: yes }),
    B(SHORT, "Are you a flamingo?", ["no,|I|'m|not", "no,|I|am|not"], "yes,|aren't", { rule: R.negI, scene: no }),
    B(SHORT, "Are you and your friends on air?", "yes,|we|are", "no,|I|am", { scene: yes }),
    B(SHORT, "Is Leeds in Germany?", "no,|it|isn't", "yes,|he|is", { scene: no })] },
  { n: 3, items: [
    B(ASK, "Wie heißt du?", "what|'s|your name", "are|you", { end: "?", rule: R.qw }),
    B(ASK, "Wo ist Theo?", "where|'s|Theo", "are|what", { end: "?", rule: R.qw }),
    B(ASK, "Wie spät ist es?", "what time|is|it", "are|where", { end: "?", rule: R.qw }),
    B(ASK, "Wann ist die Party?", "when|'s|the party", "are|where", { end: "?", rule: R.qw }),
    B(ASK, "Wer ist das?", "who|'s|that", "are|what", { end: "?", rule: R.qw }),
    B(TO_QUESTION, "Kai is from Leeds.", "is|Kai|from Leeds", "are|he", { end: "?", rule: R.qy }),
    B(TO_QUESTION, "They are ready.", "are|they|ready", "is|she", { end: "?", rule: R.qy }),
    B(TO_QUESTION, "You are in Year 8.", "are|you|in Year 8", "is|I", { end: "?", rule: R.qy })] }] };

const s4 = { id: "s4", ico: "post", name: "Open! Don't open!", sub: "Befehle, Verbote, Situationen", intro: "Schilder reden nicht drumherum. Du heute auch nicht.", groups: [
  { n: 6, rule: R.imp, items: [
    B(SIGN, "auf dem Boot Schuhe tragen", "don't|wear|shoes|on the boat", "wears|not", { scene: { k: "sign", e: "shoe", no: 1 } }),
    B(SIGN, "die Tür zumachen", "close|the door", "don't|closes", { scene: { k: "sign", e: "door" } }),
    B(SIGN, "während der Sendung reden", "don't|talk|during the show", "talks|not", { scene: { k: "sign", e: "talk", no: 1 } }),
    B(SIGN, "zu spät sein", "don't|be|late", "are|not", { scene: { k: "sign", e: "alarm", no: 1 } }),
    B(SIGN, "deine Notizen vergessen", "don't|forget|your notes", "forgets|not", { scene: { k: "sign", e: "books", no: 1 } }),
    B(SIGN, "auf den Plan schauen", "look|at the plan", "don't|looks", { scene: { k: "sign", e: "board" } }),
    B(SIGN, "zum Pier rennen", "run|to the pier", "don't|runs", { scene: { k: "sign", e: "run" } }),
    B(SIGN, "auf das Signal warten", "wait|for the signal", "don't|waits", { scene: { k: "sign", e: "glass" } }),
    B(SIGN, "das Krokodil füttern", "don't|feed|the crocodile", "feeds|not", { scene: { k: "sign", e: "croc", no: 1 } })] },
  { n: 3, items: [
    C("Was sagst du?", "Du kommst zu spät zum Treffen.", ["Sorry, I'm late.", "Sorry, I don't know.", "Hurry up, please."], { rule: "zu spät → Sorry, I'm late." }),
    C("Was sagst du?", "Jemand fragt dich etwas. Du weißt die Antwort nicht.", ["Sorry, I don't know.", "Sorry, I'm late.", "Sorry, it's closed."], { rule: "weiß nicht → Sorry, I don't know." }),
    C("Was sagst du?", "Du musst zur Toilette.", ["Can I go to the toilet, please?", "Can you go to the toilet, please?", "Can I open the window, please?"], { rule: "Du fragst für dich: Can I …?" }),
    C("Was sagst du?", "Du willst wissen, wie spät es ist.", ["What time is it, please?", "What day is it, please?", "Where is it, please?"], { rule: "Uhrzeit → What time is it?" }),
    C("Was sagst du?", "Du kennst das englische Wort für „Leuchtturm“ nicht.", ["What's “Leuchtturm” in English?", "Can you spell “Leuchtturm”?", "What's “lighthouse” in German?"], { rule: "Was heißt … auf Englisch? → What's … in English?" }),
    C("Was sagst du?", "Du suchst den Weg zum Pier.", ["Excuse me, where's the pier?", "Excuse me, when's the pier?", "Excuse me, who's on the pier?"], { rule: "wo? → where?" }),
    C("Was sagst du?", "Du brauchst einen Stift.", ["Can I have a pen, please?", "Can I open a pen, please?", "Can you spell “pen”?"], { rule: "etwas bekommen → Can I have …?" }),
    C("Was sagst du?", "Es ist warm. Du möchtest das Fenster öffnen.", ["Can I open the window?", "Can I open the door?", "Can I close the window?"], { rule: "Fenster → window · öffnen → open" }),
    C("Was sagst du?", "Du weißt nicht, wie man „Priya“ schreibt.", ["Can you spell “Priya”, please?", "Can you help Priya, please?", "Who is “Priya”, please?"], { rule: "buchstabieren → spell" }),
    C("Was heißt das?", "“Hurry up, please.”", ["Beeil dich bitte.", "Steh bitte auf.", "Warte bitte."], { rule: "Hurry up → Beeil dich" }),
    C("Was heißt das?", "“Look at the screen, please.”", ["Schau bitte auf den Bildschirm.", "Geh bitte zum Bildschirm.", "Mach bitte den Bildschirm aus."], { rule: "look at → anschauen · screen → Bildschirm" }),
    C("Was heißt das?", "“Come in, please.”", ["Komm bitte herein.", "Geh bitte hinaus.", "Setz dich bitte."], { rule: "Come in → Komm herein" }),
    C("Was sollst du tun?", "“Can you work with Kai today?”", ["heute mit Kai zusammenarbeiten", "heute auf Kai warten", "Kai heute anrufen"], { rule: "work with → zusammenarbeiten mit" }),
    C("Was sollst du NICHT tun?", "“Don't touch the microphone.”", ["das Mikrofon anfassen", "das Mikrofon holen", "ins Mikrofon sprechen"], { rule: "Don't touch → nicht anfassen" })] }] };

const s5 = { id: "s5", ico: "bolt", name: "can · can't", sub: "können und nicht können", intro: "can ist entspannt: gleiche Form für alle, kein s, nie.", groups: [
  { n: 6, rule: R.can, items: [
    B(SAY, "Robben können schnell schwimmen.", "seals|can|swim|fast", "can't|swims", { scene: { k: "card", e: "seal" } }),
    B(SAY, "Ich kann Theo nicht helfen.", "I|can't|help|Theo", "can|helps", { scene: { k: "card", e: "ring" } }),
    B(SAY, "Können wir zum Pier zurückgehen?", "can|we|go back|to the pier", "can't|goes back", { end: "?", rule: R.canq, scene: { k: "card", e: "back" } }),
    B(SAY, "Kai kann nicht schwimmen.", "Kai|can't|swim", "can|swims", { scene: { k: "card", e: "swim" } }),
    B(SAY, "Kannst du „lighthouse“ buchstabieren?", "can|you|spell|“lighthouse”", "can't|spells", { end: "?", rule: R.canq, scene: { k: "card", e: "abc" } }),
    B(SAY, "Theo kann das Studio nicht finden.", "Theo|can't|find|the studio", "can|finds", { scene: { k: "card", e: "compass" } }),
    B(SAY, "Kann ich das Fenster schließen?", "can|I|close|the window", "can't|closes", { end: "?", rule: R.canq, scene: { k: "card", e: "window" } }),
    B(SAY, "Das Krokodil kann surfen.", "the crocodile|can|surf", "can't|surfs", { scene: { k: "card", e: "croc" } })] }] };

const s6 = { id: "s6", ico: "lunch", name: "There is · There are", sub: "Schau genau hin und zähle", intro: "Eins oder mehrere? Zähl erst, dann antworte.", groups: [
  { n: 6, items: [
    C("Was passt?", "___ an apple in the box.", ["There is", "There are", "It is"], { rule: R.one, scene: { k: "box", e: "apple", n: 1 } }),
    C("Was passt?", "___ five computers in the studio.", ["There are", "There is", "They are"], { rule: R.many, scene: { k: "box", e: "pc", n: 5 } }),
    C("Was passt? (Frage)", "___ a map of the town?", ["Is there", "Are there", "There is"], { rule: R.thq, scene: { k: "box", e: "map", n: 1 } }),
    C("Was passt? (Frage)", "___ any pencils?", ["Are there", "Is there", "There are"], { rule: R.thq, scene: { k: "box", e: "pencil", n: 3 } }),
    C("Was passt? (verneint)", "___ a map in the box.", ["There isn't", "There aren't", "There not"], { rule: R.no1, scene: { k: "box", e: "map", n: 0 } }),
    C("Was passt? (verneint)", "___ any books here.", ["There aren't", "There isn't", "There are"], { rule: R.noM, scene: { k: "box", e: "books", n: 0 } }),
    C("Was passt?", "Is there a map? – Yes, ___.", ["there is", "it is", "there are"], { rule: "Echo: Is there …? → Yes, there is.", scene: { k: "box", e: "map", n: 1 } }),
    C("Was passt?", "Are there any pencils? – No, ___.", ["there aren't", "there isn't", "they aren't"], { rule: "Echo: Are there …? → No, there aren't.", scene: { k: "box", e: "pencil", n: 0 } }),
    C("Was passt?", "___ two crocodiles on the beach.", ["There are", "There is", "Is there"], { rule: R.many, scene: { k: "box", e: "croc", n: 2 } })] }] };

const s7 = { id: "s7", ico: "log", name: "a oder an?", sub: "Hör auf den ersten Klang", intro: "Es zählt, was du hörst, nicht, was du siehst.", groups: [
  { n: 10, rule: R.aan, items: [
    article("apple", "an"), article("elephant", "an"), article("orange light", "an", R.adj), article("English song", "an", R.adj), article("old radio", "an", R.adj), article("electric guitar", "an", R.adj), article("answer", "an"),
    article("hour", "an", "Das h ist stumm: „auer“ → an"),
    article("MP3 player", "an", "M klingt wie „em“ → an"),
    article("IT lesson", "an", "I klingt wie „ai“ → an"),
    article("uniform", "a", "uniform klingt wie „ju-“ → a"),
    article("hero", "a"), article("flamingo", "a"), article("yellow boat", "a", R.adj), article("microphone", "a"), article("DJ", "a", "D klingt wie „di“ → a"), article("new idea", "a", R.adj), article("hundred", "a"), article("skateboard", "a")] }] };

const s8 = { id: "s8", ico: "clock", name: "Zeit und Datum", sub: "Uhr, in · on · at, 1st 2nd 3rd", intro: "Die Sendung startet pünktlich. Wer die Uhr lesen kann, ist klar im Vorteil.", groups: [
  { n: 2, items: [clockRead(2, 30), clockRead(1, 45), clockRead(10, 15), clockRead(3, 55), clockRead(7, 20), clockRead(4, 0), clockRead(9, 30)] },
  { n: 2, items: [clockSet(2, 15), clockSet(6, 30), clockSet(8, 45), clockSet(5, 0), clockSet(11, 50), clockSet(3, 10)] },
  { n: 3, items: [
    prep("My birthday is ___ May.", "in"), prep("The beach party is ___ Saturday.", "on"), prep("The show is ___ 6 o'clock.", "at"),
    prep("The café is ___ 12 Harbour Street.", "at"), prep("Come ___ our beach party!", "to"), prep("The lighthouse is ___ Port Lumen.", "in"),
    prep("Zoe's birthday is ___ the third of August.", "on"), prep("The film is ___ half past eight.", "at")] },
  { n: 2, rule: R.ord, items: [
    ...[["5th", "fifth", "five → fifth: aus ve wird f"], ["12th", "twelfth", "twelve → twelfth: aus ve wird f"], ["3rd", "third", "three → third"], ["9th", "ninth", "nine → ninth: ohne e"], ["20th", "twentieth", "twenty → twentieth: aus y wird ie"],
      ["1st", "first", "one → first"], ["22nd", "twenty-second", "twenty bleibt, nur die letzte Zahl ändert sich: second"], ["8th", "eighth", "eight + h: nur ein t"]]
      .map(x => V("Schreibe die Ordnungszahl als Wort.", x[0], x[1], x[2])),
    C("Wie sagt man das Datum?", "2nd April", ["the second of April", "the two of April", "second the April"], { rule: "Du sagst: the … of …" })] }] };

const s9 = { id: "s9", ico: "abc", name: "Wortschatz", sub: "Wörter tippen und behalten", intro: "Hier wird getippt. Ein Wort, das du einmal richtig schreibst, sitzt besser als zehn, die du nur liest.", groups: [
  { n: 2, items: [   /* words that are often misspelled */
    word("Lieblings-", "favourite", "fav-our-ite: in der Mitte steckt „our“."),
    word("hundert", ["hundred", "a hundred", "one hundred"], "hund-red: am Ende steht „red“ (rot)."),
    word("Apfel", ["apple", "an apple"], "Zwei p, und am Ende -le (nicht -el)."),
    word("Bruder", ["brother", "a brother"], "bro-ther: mit th."),
    word("Deutschland", "Germany", "Ger-many: „many“ wie viele. Länder immer groß."),
    word("Englisch", "English", "Am Ende sh, nicht ch. Sprachen immer groß."),
    word("zwei", "two", "t-w-o: das w hört man nicht."),
    word("drei", "three", "th am Anfang, zwei e am Ende."),
    word("schwarz", "black", "Am Ende ck."),
    word("Krokodil", ["crocodile", "a crocodile"], "cro-co-dile: zweimal c, kein k."),
    word("Schule", ["school", "a school"], "s-c-h, dann zwei o: sch-oo-l."),
    word("dort", ["there", "over there"], "here mit t davor: t-here."),
    word("Katze", ["cat", "a cat"], "Mit c, nicht mit k."),
    word("Freund oder Freundin", ["friend", "a friend"], "fri-end: i vor e, am Ende steht „end“."),
    word("fünf", "five", "Mit v und einem e am Ende."),
    word("acht", "eight", "ei-ght: das gh hört man nicht."),
    word("neun", "nine", "Mit e am Ende."),
    word("dreizehn", "thirteen", "13 → -teen"),
    word("dreißig", "thirty", "30 → -ty"),
    word("vierzig", "forty", "four, aber forty: ohne u.")] },
  { n: 2, items: [   /* everyday life and harbour town */
    word("Stunde (60 Minuten)", ["hour", "an hour", "one hour"], "Das h wird nicht gesprochen: hour."),
    word("Mittagessen", "lunch", "Am Ende ch."), word("Pause (in der Schule)", ["break", "a break", "break time"], "Mit ea: br-ea-k."), word("Monat", ["month", "a month"], "Am Ende th."),
    word("wann?", "when?", "Mit wh am Anfang."),
    word("lernen", ["learn", "to learn", "study", "to study"], "Mit ea: l-ea-rn."), verb("schreiben", "write", "Das w wird nicht gesprochen: write."), verb("finden", "find", "Wie im Deutschen, nur ohne -en."), verb("buchstabieren", "spell", "Zwei l am Ende."),
    verb("arbeiten", "work", "Mit o, nicht mit u: w-o-rk."), verb("lesen", "read", "Mit ea: r-ea-d."), verb("schwimmen", "swim", "Nur ein m."), verb("essen", "eat", "Mit ea am Anfang."), verb("gewinnen", "win", "Nur ein n."), verb("warten", "wait", "Mit ai: w-ai-t."),
    word("Gewinner oder Gewinnerin", ["winner", "a winner"], "win + n + er: zwei n."),
    word("Hausaufgaben", "homework", "homework hat keinen Plural, also nie mit s."),
    word("Strand", ["beach", "a beach"], "Mit ea: b-ea-ch."), word("Leuchtturm", ["lighthouse", "a lighthouse"], "light + house, zusammengeschrieben."), word("Insel", ["island", "an island"], "Das s hört man nicht: is-land."),
    word("Brücke", ["bridge", "a bridge"], "Mit dg: bri-dge."), word("Boot", ["boat", "a boat"], "Mit oa: b-oa-t."), word("Straße (in der Stadt)", ["street", "a street", "road", "a road"], "Zwei e: str-ee-t."), word("Lied", ["song", "a song"], "Wie das deutsche Wort Song, nur klein."),
    word("heute", "today", "Ein Wort: to-day."), word("morgen (der nächste Tag)", "tomorrow", "Ein m, zwei r: to-mor-row."),
    word("Ich weiß es nicht.", ["I don't know.", "I do not know."], "know: Das k hört man nicht."),
    word("Kannst du mir helfen?", ["Can you help me?", "Could you help me?"], "Frage: Can ganz vorn."),
    word("Wie spät ist es?", ["What time is it?", "What's the time?", "What is the time?"], "Wörtlich: Welche Zeit ist es?"),
    word("auf Englisch", "in English", "Mit in, und English immer groß.")] },
  { n: 2, items: [   /* school subjects */
    word("Erdkunde (Schulfach)", ["Geography", "geography"], "Geo-gra-phy: mit ph."),
    word("Naturwissenschaften (Schulfach)", ["Science", "science"], "sci-ence: erst sc, dann i-e-n-c-e."),
    word("Geschichte (Schulfach)", ["History", "history"], "His-to-ry: am Ende y."),
    word("Mathe (Schulfach)", ["Maths", "maths", "Mathematics", "mathematics"], "Mit th und s: Maths."),
    word("Kunst (Schulfach)", ["Art", "art"], "Nur drei Buchstaben."),
    word("Sport (Schulfach, kurz)", ["PE", "P.E.", "Physical Education", "physical education"], "Zwei Buchstaben: PE für Physical Education."),
    word("Musik (Schulfach)", ["Music", "music"], "Mit c am Ende, nicht mit k."),
    word("Informatik (Schulfach)", ["ICT", "IT", "Computing", "computing", "Computer Science", "computer science", "Computer science"], "Kurz: ICT oder IT. Auch Computing ist richtig."),
    word("Französisch", "French", "Sprachen immer groß: French."),
    word("Deutsch", "German", "Sprachen immer groß: German."),
    word("Spanisch", "Spanish", "Sprachen immer groß, am Ende sh."),
    word("Theater (Schulfach)", ["Drama", "drama"], "Wie das deutsche Wort Drama."),
    word("Schulfach", ["subject", "a subject", "school subject"], "sub-ject: mit j und ct."),
    word("Stundenplan", ["timetable", "a timetable"], "time + table, zusammengeschrieben.")] },
  { n: 1, items: [   /* umbrella terms and odd one out */
    ...[["Monday, Friday and Sunday are ___.", ["days", "days of the week"], "Monday, Friday … → days"], ["May, June and October are ___.", ["months", "months of the year"], "May, June … → months"], ["Maths, Art and History are school ___.", "subjects", "Maths, Art … → subjects"],
      ["Black, grey and dark blue are ___.", ["colours", "colors"], "black, grey … → colours"], ["A seal, a dog and a flamingo are ___.", "animals", "seal, dog … → animals"], ["Thirteen, thirty and a hundred are ___.", "numbers", "thirteen, thirty … → numbers"],
      ["Your sister, brother, mum and dad are your ___.", ["family", "relatives"], "sister, brother, mum … → family"], ["Classrooms, a library and a gym are parts of a ___.", "school", "classroom, library, gym → school"],
      ["Trainers, boots and sandals are ___.", ["shoes", "footwear"], "trainers, boots … → shoes"]].map(x => V("Welches Wort passt für alle? Schreibe es.", x[0], x[1], x[2])),
    ...[["Monday – Tuesday – March – Friday", "March", "March ist ein Monat, kein Tag."], ["Maths – Science – Sunday – Art", "Sunday", "Sunday ist ein Tag, kein Fach."], ["June – July – Thursday – May", "Thursday", "Thursday ist ein Tag, kein Monat."],
      ["beach – pier – trainers – harbour", "trainers", "trainers sind Schuhe, kein Ort."], ["first – second – three – fourth", "three", "Die anderen sind Ordnungszahlen: three → third."], ["happy – sad – grey – angry", "grey", "grey ist eine Farbe, kein Gefühl."],
      ["sister – brother – teacher – mum", "teacher", "teacher gehört zur Schule, nicht zur Familie."]].map(x => V("Ein Wort passt nicht in die Reihe. Schreibe es.", x[0], x[1], x[2]))] },
  { n: 1, items: [   /* opposites and pairs */
    ...[["old", ["new", "young"], "neu → new · jung → young"], ["long", "short", "sh am Anfang."], ["right", ["wrong", "left"], "falsch → wrong (das w hört man nicht) · links → left"], ["with", "without", "with + out"],
      ["here", "there", "here mit t davor."], ["day", "night", "Das gh hört man nicht."], ["open", ["closed", "close", "shut"], "zu → closed · schließen → close"], ["Hello!", ["Goodbye!", "Good-bye!", "Bye!", "Bye-bye!", "See you!"], "Bye! mit y und e."]]
      .map(x => V("Schreibe das Gegenteil.", x[0] + " ↔ ___", x[1], x[2])),
    ...[["ask", ["answer", "reply"], "Das w in answer hört man nicht."], ["sister", "brother", "Mit th."], ["mum", ["dad", "father"], "Vorn und hinten d."]].map(x => V("Schreibe das Wort, das dazu passt.", x[0] + " ↔ ___", x[1], x[2])),
    V("Schreibe das Gegenteil.", "My hair isn't long. It's ___.", "short", "long → short"),
    V("Schreibe das Gegenteil.", "The answer isn't right. It's ___.", ["wrong", "false", "incorrect"], "right → wrong"),
    V("Schreibe das Gegenteil.", "My trainers aren't old. They're ___.", ["new", "brand new"], "old → new")] },
  { n: 2, items: [   /* days and months */
    ...[["Montag", "Monday", "Tage immer groß."], ["Dienstag", "Tuesday", "Tues-day: ue nach dem T. Tage immer groß."], ["Mittwoch", "Wednesday", "Sprich es beim Schreiben deutsch: Wed-nes-day."], ["Samstag", "Saturday", "Sat-ur-day, groß geschrieben."],
      ["März", "March", "Am Ende ch. Monate immer groß."], ["April", "April", "Wie im Deutschen. Monate immer groß."], ["Juni", "June", "Am Ende e. Monate immer groß."], ["August", "August", "Wie im Deutschen. Monate immer groß."],
      ["September", "September", "Wie im Deutschen. Monate immer groß."], ["Oktober", "October", "Mit c, groß geschrieben."], ["November", "November", "Wie im Deutschen. Monate immer groß."]].map(x => word(x[0], x[1], x[2])),
    ...[["Monday, Tuesday, ___", "Wednesday", "Tage immer groß: Wed-nes-day."], ["March, April, ___", "May", "Monate immer groß."], ["Friday, Saturday, ___", "Sunday", "Tage immer groß."], ["September, October, ___", "November", "October → November"]]
      .map(x => V("Wie geht es weiter?", x[0], x[1], x[2])),
    ...[["The day after Thursday is ___.", "Friday", "Thursday → Friday"], ["The day before Tuesday is ___.", "Monday", "Monday → Tuesday"], ["The day between Wednesday and Friday is ___.", "Thursday", "Thurs-day: mit ur. Tage immer groß."]].map(x => V("Welcher Tag ist es?", x[0], x[1], x[2])),
    ...[["The first month of the year is ___.", "January", "Jan-u-ary. Monate immer groß."], ["The month after January is ___.", "February", "Feb-ru-ary: das erste r nicht vergessen."], ["The third month of the year is ___.", "March", "3 → March"],
      ["The month between June and August is ___.", "July", "June → July → August"], ["The last month of the year is ___.", "December", "Mit c: De-cem-ber."]].map(x => V("Welcher Monat ist es?", x[0], x[1], x[2]))] }] };

const s10 = { id: "s10", ico: "lens", name: "Wer ist wer?", sub: "Die Crew von Lighthouse Radio", intro: "Port Lumen, alter Leuchtturm, Freitag um sechs: Das ist die Crew.", groups: [
  { n: 6, items: [
    who("Who is from Leeds?", ["Kai", "Theo", "Zoe"], "Kai is new. He's from Leeds."),
    who("Who is the host of the show?", ["Zoe", "Priya", "Ms Hart"], "Zoe is the host."),
    who("Who is always late?", ["Theo", "Kai", "Priya"], "Theo is the reporter. He's always late."),
    who("Where is Theo's mum?", ["in Canada", "in Leeds", "in Port Lumen"], "His mum is in Canada this year."),
    who("Priya is at …", ["Saltwater School", "Lumen High", "a school in Leeds"], "She isn't at Lumen High. She's at Saltwater School."),
    who("Who is the boss of the station?", ["Ms Hart", "Zoe", "Theo"], "Ms Hart is the boss of the station."),
    who("Who is Disco?", ["a flamingo", "a crocodile", "a reporter"], "Disco is a flamingo."),
    who("The studio is in …", ["an old lighthouse", "a school", "a shop"], "a small station in the old lighthouse"),
    who("When is the crew on air?", ["on Friday", "on Sunday", "every morning"], "The crew is on air every Friday at six."),
    who("What is Ms Hart's rule?", ["No food in the studio.", "No phones in the studio.", "No pets in the studio."], "Her rule: no food in the studio!"),
    who("Whose job are the beats?", ["Kai's", "Priya's", "Ms Hart's"], "Kai: The beats are his job."),
    who("Who can't sing?", ["Disco", "Zoe", "Theo"], "Disco can't sing, but he's on every poster.")] },
  { n: 3, items: [
    ["Ms Hart: Theo, please don't be ___ again!", "late", "zu spät → late"],
    ["Zoe: Can you ___ your name, please? – Guest: Yes. A, R, J, U, N.", "spell", "buchstabieren → spell"],
    ["Kai: When's Maths? – Zoe: Look at your ___.", "timetable", "Stundenplan → timetable"],
    ["Kai: I can't run in these boots. Where are my ___?", ["trainers", "running shoes", "shoes"], "Turnschuhe → trainers"],
    ["Priya: The show is at six. We can't ___ for Theo.", "wait", "warten → wait · Mit ai: w-ai-t."],
    ["Zoe and Priya: We're best ___.", "friends", "Freunde → friends · i vor e"],
    ["Zoe: My ___ is on the third of August. I'm fifteen then!", "birthday", "Geburtstag → birthday"],
    ["Zoe: At school we have lunch in the ___.", ["canteen", "cafeteria", "dining hall"], "Kantine, Mensa → canteen"],
    ["Theo: Let's ___ on the pier at 4:30.", ["meet", "meet up"], "sich treffen → meet · zwei e"],
    ["Priya: Put on your ___. Then you can hear the song.", ["headphones", "earphones"], "Kopfhörer → headphones"]].map(x => V(WORD_GAP, x[0], x[1], x[2])) }] };

const s11 = { id: "s11", ico: "ear", name: "Hör genau hin", sub: "Zahlen, Wörter, Uhrzeit", intro: "Ohren auf. Du kannst alles noch einmal hören, so oft du willst.", groups: [
  { n: 2, rule: R.teen, items: [
    hear("thirteen", ["13", "30"]), hear("thirty", ["30", "13"]), hear("fourteen", ["14", "40"]), hear("forty", ["40", "14"]), hear("fifteen", ["15", "50"]), hear("fifty", ["50", "15"]),
    hear("sixteen", ["16", "60"]), hear("seventy", ["70", "17"]), hear("eighteen", ["18", "80"]), hear("ninety", ["90", "19"])] },
  { n: 1, items: [
    hear("The letter E.", ["E", "A", "I"], "E klingt wie ein deutsches i · A klingt wie ej · I klingt wie ai"),
    hear("The letter A.", ["A", "E", "R"], "A klingt wie ej · E klingt wie i · R klingt wie ar"),
    hear("The letter I.", ["I", "E", "Y"], "I klingt wie ai · Y klingt wie wai"),
    hear("The letter G.", ["G", "J", "D"], "G klingt wie dschi · J klingt wie dschej"),
    hear("The letter J.", ["J", "G", "Y"], "J klingt wie dschej · G klingt wie dschi"),
    hear("The letter R.", ["R", "A", "E"], "R klingt wie ar · A klingt wie ej"),
    hear("The letter Y.", ["Y", "I", "U"], "Y klingt wie wai · U klingt wie ju"),
    hear("The letter W.", ["W", "V", "U"], "W = double-u · V klingt wie wi")] },
  { n: 1, items: [clockHear(1, 45), clockHear(2, 15), clockHear(2, 30), clockHear(11, 50), clockHear(7, 20), clockHear(9, 45), clockHear(4, 10)] },
  { n: 1, items: [
    hearName("Kai", "A klingt wie ej, I klingt wie ai."), hearName("Priya", "R klingt wie ar, I wie ai, Y wie wai."), hearName("Theo", "E klingt wie ein deutsches i."), hearName("Hart", "A klingt wie ej, R klingt wie ar."), hearName("Ivy", "I klingt wie ai, V wie wi, Y wie wai."),
    hearName("Marlow", "A klingt wie ej, R wie ar, W ist double-u."), hearName("Arjun", "A klingt wie ej, J wie dschej, U wie ju."), hearName("Reed", "Zweimal E: E klingt wie ein deutsches i."), hearName("Gina", "G klingt wie dschi, I wie ai, A wie ej.")] },
  { n: 1, items: [
    hearWord("lighthouse", "light + house"), hearWord("library", "li-bra-ry: zweimal r"), hearWord("Wednesday", "Wed-nes-day: das erste d hört man nicht. Tage immer groß."), hearWord("breakfast", "break + fast"), hearWord("Saturday", "Sat-ur-day. Tage immer groß."),
    hearWord("crocodile", "cro-co-dile: zweimal c, kein k"), hearWord("eleven", "Dreimal e."), hearWord("guitar", "gui-tar: Das u hört man nicht."), hearWord("window", "Am Ende ow."), hearWord("twelve", "Mit v und e am Ende."), hearWord("music", "Mit c am Ende.")] },
  { n: 1, rule: "Telefonnummern: Ziffer für Ziffer.", items: [hearNumber("742916", "742961", "742816"), hearNumber("508213", "580213", "508218"), hearNumber("661403", "616403", "661404"), hearNumber("230544", "235044", "230545"), hearNumber("819037", "891037", "819073")] },
  { n: 1, items: [
    hearPlace("Quiet, please. The microphone is on. We're on air in ten seconds.", "in the studio", "microphone, on air → studio"),
    hearPlace("Put on your headphones and check the microphone, please.", "in the studio", "headphones, microphone → studio"),
    hearPlace("Hello. Can I have two bottles of water, please? – Yes. That's three pounds. – Thank you. Bye!", "in a shop", "three pounds → shop"),
    hearPlace("Look, these sunglasses are only five pounds! – Cool. Can I pay by card?", "in a shop", "five pounds, pay → shop"),
    hearPlace("The water is cold today! – Come on, the waves are great. Don't forget your surfboard!", "at the beach", "waves, surfboard → beach"),
    hearPlace("Dad, I'm back! – Hi, Theo. Your dinner is in the kitchen.", "at home", "Dad, kitchen → at home")] },
  { n: 2, items: [
    hearCheck("It's Ivy's thirteenth birthday on Saturday.", "Ivy is 13 on Saturday.", "right", "thirteenth = 13th · thirtieth = 30th"),
    hearCheck("The beach party is on the thirtieth of June.", "The party is on 13th June.", "wrong", "thirtieth = 30th · thirteenth = 13th"),
    hearCheck("The house number is forty.", "The house number is 14.", "wrong", "forty = 40 · fourteen = 14"),
    hearCheck("My room number is fourteen.", "The room number is 14.", "right", "fourteen = 14 · forty = 40"),
    hearCheck("The telephone number is two, three, oh, five, double four.", "The number is 230544.", "right", "oh = 0 · double four = 44"),
    hearCheck("The telephone number is six, one, oh, four, eight, nine.", "The number is 601489.", "wrong", "oh = 0 · six, one, oh = 610"),
    hearCheck("The ferry is at four fifteen.", "The ferry is at 4:50.", "wrong", "fifteen = 15 · fifty = 50"),
    hearCheck("There's a train at seven twenty-five.", "The train is at 7:25.", "right", "seven twenty-five = 7:25"),
    hearCheck("The street is Reed Street. R, E, E, D.", "The street is R I I D Street.", "wrong", "E klingt wie i · I klingt wie ai"),
    hearCheck("Kai can't come to the party. He's in Leeds on Saturday.", "Kai can come to the party.", "wrong", "can't = kann nicht"),
    hearCheck("Priya's friends can come to the party, too.", "Priya's friends can't come to the party.", "wrong", "can = kann · can't = kann nicht")] },
  { n: 1, rule: "Erst die Stunde, dann die Minuten · five twenty-five = 5:25", items: [
    hear("The ferry is at five twenty-five.", ["5:25", "5:35", "2:55"]),
    hear("The show is at ten fifteen.", ["10:15", "10:50", "5:10"]),
    hear("The film is at four thirty.", ["4:30", "4:13", "3:40"]),
    hear("The party is at six forty-five.", ["6:45", "6:54", "5:46"]),
    hear("Let's meet at two fifty.", ["2:50", "2:15", "5:02"])] }] };

/* Writing island: no tasks, the app opens the text field described in write (see writing below). */
const s12 = { id: "s12", ico: "pencil", name: "Write about yourself", sub: "Fünf Sätze über dich", intro: "Jetzt du. Fünf Sätze reichen, aber sie müssen sitzen.", groups: [] };

/* ================= Mixed sentences (daily mix and exam part C) ================= */
/* tag is the topic, see TAGS. Vocabulary in here is type v as well. */
const TAGS = { word: "Wörter im Satz", shortf: "Kurzformen", pron: "Personalpronomen", be: "am · is · are", neg: "Verneinung", short: "Kurzantworten", question: "Fragen", imp: "Befehle", there: "there is / are", can: "can / can't", aan: "a oder an", prep: "in · on · at", time: "Uhrzeit", date: "Datum" };
const BE_WHICH = "am, is oder are?", BE_NOT = "Setze die verneinte Form von be ein.", ANSWER_YES = "Kurzantwort als ganzer Satz: ja", ANSWER_NO = "Kurzantwort als ganzer Satz: nein", ORDER = "Bringe die Wörter in die richtige Reihenfolge.", PREP_WHICH = "in, on, at oder to?";
const CMD = "Befehl: Was fehlt am Satzanfang?", BAN = "Verbot: Schreibe die fehlenden Wörter.";
const mix = [
  /* am · is · are */
  T(BE_WHICH, "Priya and her brother ___ from Port Lumen.", "are", { rule: "Priya and her brother = they → are", tag: "be" }),
  T(BE_WHICH, "My name ___ Kai.", "is", { rule: "my name = it → is", tag: "be" }),
  T(BE_WHICH, "Zoe's sister ___ in Year 7.", "is", { rule: "Zoe's sister = she → is", tag: "be" }),
  T(BE_WHICH, "Theo and I ___ in the crew.", "are", { rule: "Theo and I = we → are", tag: "be" }),
  T(BE_WHICH, "The neon lights ___ pink.", "are", { rule: "lights = they → are", tag: "be" }),
  T(BE_WHICH, "I ___ thirteen years old.", "am", { rule: "I → am", tag: "be" }),
  T(BE_WHICH, "Theo's trainers ___ old.", "are", { rule: "trainers = they → are", tag: "be" }),
  /* negative */
  T(BE_NOT, "Kai ___ from Port Lumen. He's from Leeds.", ["isn't", "is not", "'s not"], { rule: "Kai = he → isn't", tag: "neg" }),
  T(BE_NOT, "Zoe and Priya ___ sisters. They're friends.", ["aren't", "are not"], { rule: "Zoe and Priya = they → aren't", tag: "neg" }),
  T("Verneint: Was fehlt am Satzanfang?", "___ fourteen. I'm thirteen.", ["I'm not", "I am not"], { rule: "Bei I: I'm not", tag: "neg" }),
  T(BE_NOT, "Flamingos ___ fish. They're birds.", ["aren't", "are not"], { rule: "flamingos = they → aren't", tag: "neg" }),
  T(BE_NOT, "Ms Hart ___ a student. She's the boss.", ["isn't", "is not", "'s not"], { rule: "Ms Hart = she → isn't", tag: "neg" }),
  T(BE_NOT, "We ___ at school. We're on the pier.", ["aren't", "are not", "'re not"], { rule: "we → aren't", tag: "neg" }),
  /* short answers as full sentences */
  T(ANSWER_YES, "Is Priya at Saltwater School?", "Yes, she is.", { rule: "Is Priya …? → Yes, she is.", tag: "short" }),
  T(ANSWER_YES, "Are Zoe and Theo at Lumen High?", "Yes, they are.", { rule: "Are Zoe and Theo …? → Yes, they are.", tag: "short" }),
  T(ANSWER_NO, "Is Theo thirteen?", ["No, he isn't.", "No, he is not.", "No, he's not."], { rule: "Is Theo …? → No, he isn't.", tag: "short" }),
  T(ANSWER_NO, "Are you a reporter?", ["No, I'm not.", "No, I am not."], { rule: "Are you …? → No, I'm not.", tag: "short" }),
  T(ANSWER_YES, "Is Leeds in England?", "Yes, it is.", { rule: "Leeds = it → Yes, it is.", tag: "short" }),
  T(ANSWER_NO, "Are Zoe and Priya boys?", ["No, they aren't.", "No, they are not.", "No, they're not."], { rule: "Zoe and Priya = they → No, they aren't.", tag: "short" }),
  /* a · an */
  T("a oder an?", "This is ___ old map.", "an", { rule: "old: Vokal-Klang → an", tag: "aan" }),
  T("a oder an?", "There's ___ new DJ in town.", "a", { rule: "new: kein Vokal-Klang → a", tag: "aan" }),
  T("a oder an?", "Is there ___ orange in your bag?", "an", { rule: "orange: Vokal-Klang → an", tag: "aan" }),
  T("a oder an?", "Look! It's ___ angry crocodile.", "an", { rule: "Es zählt das Wort direkt dahinter: angry → an", tag: "aan" }),
  T("a oder an?", "Priya is at ___ school near the beach.", "a", { rule: "school: kein Vokal-Klang → a", tag: "aan" }),
  T("a oder an?", "The captain is in ___ uniform.", "a", { rule: "uniform klingt wie „ju-“ → a", tag: "aan" }),
  /* there is · there are */
  T("There is oder There are?", "___ a café on the pier.", ["There is", "There's"], { rule: "Nur eins → There is", tag: "there" }),
  T("There is oder There are?", "___ lots of people at the beach.", "There are", { rule: "Mehrere → There are", tag: "there" }),
  T("Verneint: There isn't oder There aren't?", "___ a lift in the lighthouse.", ["There isn't", "There is not", "There's not"], { rule: "a lift = einer → There isn't", tag: "there" }),
  T("Verneint: There isn't oder There aren't?", "___ any sharks here.", ["There aren't", "There are not"], { rule: "any sharks = mehrere → There aren't", tag: "there" }),
  T("Frage: Is there oder Are there?", "___ a cinema in your town? – Yes, there is.", "Is there", { rule: "Frage: umdrehen → Is there …?", tag: "there" }),
  T("Frage: Is there oder Are there?", "___ any computers in the café? – No, there aren't.", "Are there", { rule: "Frage: umdrehen → Are there …?", tag: "there" }),
  T("is oder are?", "In our crew there ___ four teenagers.", "are", { rule: "four teenagers → there are", tag: "there" }),
  T("is oder are?", "In my bag there ___ an old radio.", "is", { rule: "an old radio = eins → there is", tag: "there" }),
  /* can · can't */
  B(ORDER, "Ich kann meinen Namen buchstabieren.", "I|can|spell|my name", "can't|spells", { rule: "Das Verb steht direkt hinter can oder can't", tag: "can" }),
  B(ORDER, "Ivy kann die Tür nicht öffnen.", "Ivy|can't|open|the door", "can|opens", { rule: "nicht können → can't + Verb", tag: "can" }),
  B(ORDER, "Kannst du mir helfen?", "can|you|help|me", "helps|can't", { end: "?", rule: "Frage: Can ganz vorn", tag: "can" }),
  B(ORDER, "Können Flamingos fliegen?", "can|flamingos|fly", "flies|are", { end: "?", rule: "Frage: Can ganz vorn", tag: "can" }),
  B(ORDER, "Wir können nicht nach Hause gehen.", "we|can't|go|home", "can|goes", { rule: "nicht können → can't + Verb", tag: "can" }),
  T("can oder can't?", "Can you surf? – Yes, I ___.", "can", { rule: "Yes → can", tag: "can" }),
  T("can oder can't?", "Can Kai swim? – No, he ___.", ["can't", "cannot"], { rule: "No → can't", tag: "can" }),
  /* commands */
  T(CMD, "___ the window, please. (open)", "Open", { rule: "Befehl: nur das Verb", tag: "imp" }),
  T(BAN, "___ during the show! (not talk)", ["Don't talk", "Do not talk"], { rule: "Verbot: Don't + Verb", tag: "imp" }),
  T(BAN, "___ late for the show! (not be)", ["Don't be", "Do not be"], { rule: "Verbot: Don't + be", tag: "imp" }),
  T(CMD, "___ at the screen, please. (look)", "Look", { rule: "Befehl: nur das Verb", tag: "imp" }),
  T(BAN, "___ your headphones! (not forget)", ["Don't forget", "Do not forget"], { rule: "Verbot: Don't + Verb", tag: "imp" }),
  T(BAN, "___ shoes on the boat! (not wear)", ["Don't wear", "Do not wear"], { rule: "Verbot: Don't + Verb", tag: "imp" }),
  C("Was passt?", "Don't ___ late, Theo!", ["be", "are", "is"], { rule: "nach Don't: Grundform → be", tag: "imp" }),
  /* in · on · at · to */
  T(PREP_WHICH, "The night market is ___ Friday.", "on", { rule: PREP.on, tag: "prep" }),
  T(PREP_WHICH, "The lunch break is ___ 1:20.", "at", { rule: PREP.at, tag: "prep" }),
  T(PREP_WHICH, "Kai's birthday is ___ February.", "in", { rule: PREP.in, tag: "prep" }),
  T(PREP_WHICH, "Theo and his dad are ___ 7 Harbour Street.", "at", { rule: PREP.at, tag: "prep" }),
  T(PREP_WHICH, "Can I go ___ the toilet, please?", "to", { rule: PREP.to, tag: "prep" }),
  T(PREP_WHICH, "Theo's mum is ___ Vancouver.", "in", { rule: PREP.in, tag: "prep" }),
  T(PREP_WHICH, "The concert is ___ 13th March.", "on", { rule: PREP.on, tag: "prep" }),
  T(PREP_WHICH, "Welcome ___ Lighthouse Radio!", "to", { rule: "Welcome to … · to = wohin?", tag: "prep" }),
  /* past · to */
  T("past oder to?", "2:15 = quarter ___ two", "past", { rule: "rechte Seite der Uhr → past", tag: "time" }),
  T("past oder to?", "2:45 = quarter ___ three", "to", { rule: "linke Seite der Uhr → to", tag: "time" }),
  T("past oder to?", "8:20 = twenty ___ eight", "past", { rule: "rechte Seite der Uhr → past", tag: "time" }),
  T("past oder to?", "5:55 = five ___ six", "to", { rule: "linke Seite der Uhr → to", tag: "time" }),
  T("past oder to?", "4:10 = ten ___ four", "past", { rule: "rechte Seite der Uhr → past", tag: "time" }),
  T("past oder to?", "11:40 = twenty ___ twelve", "to", { rule: "linke Seite der Uhr → to", tag: "time" }),
  T("Welche Stunde fehlt? Schreibe sie als Wort.", "1:30 = half past ___", "one", { rule: "half past: die Stunde, die gerade läuft", tag: "time" }),
  T("Welche Stunde fehlt? Schreibe sie als Wort.", "6:45 = quarter to ___", "seven", { rule: "to → die nächste Stunde", tag: "time" }),
  /* vocabulary in sentences */
  ...[["Hurry up! Don't be ___ for the ferry.", "late", "zu spät → late"], ["Can you ___ “Leeds”, please? – L, E, E, D, S.", "spell", "buchstabieren → spell"], ["Is Maths on Monday? Look at the ___.", "timetable", "Stundenplan → timetable"],
    ["Don't run in your sandals. Wear ___.", ["trainers", "your trainers", "running shoes"], "Turnschuhe → trainers"], ["Please ___ for me at the bus stop.", "wait", "warten → wait"], ["Zoe and Priya are always together. They are best ___.", "friends", "Freunde → friends · i vor e"],
    ["Happy ___, Ivy! Thirteen today!", "birthday", "Geburtstag → birthday"], ["We have lunch at school. The ___ is next to the gym.", ["canteen", "cafeteria", "dining hall"], "Kantine, Mensa → canteen"], ["Hello, I'm Zoe. – Hi, Zoe. Nice to ___ you!", "meet", "Nice to meet you."],
    ["There's a new ___ on the radio. I like the guitar and the beats.", ["song", "track", "band"], "Lied → song"]].map(x => V(WORD_GAP, x[0], x[1], x[2], { tag: "word" })),
  /* short forms; strict: the long form does not count here */
  ...[["It ___ small and very loud.", "'s", "It → 's"], ["I like our boss. She ___ funny.", "'s", "She → 's"], ["Priya ___ at Lumen High. She's at Saltwater School.", ["isn't", "'s not"], "verneint: is not → isn't"], ["Theo isn't in the studio. He ___ on the ferry.", "'s", "He → 's"],
    ["There ___ a flamingo on the pier, too.", "'s", "a flamingo = Einzahl → There's"], ["I ___ on the pier now.", "'m", "I → 'm"], ["My friends ___ here. They're in the studio.", "aren't", "Sie sind im Studio, also nicht hier → aren't"], ["Quiet, please! They ___ on air.", "'re", "They → 're"],
    ["Zoe and Priya are friends. They ___ fourteen.", "'re", "They → 're"], ["Priya: Zoe is at Lumen High, but I ___ at Saltwater School.", "'m", "I → 'm"], ["Kai is new in town. He ___ from Leeds.", "'s", "He → 's"], ["Arjun isn't in the crew. He ___ Priya's brother.", "'s", "He → 's"],
    ["Zoe and Priya are fourteen. They ___ fifteen.", ["aren't", "'re not"], "verneint: are not → aren't"], ["Kai: I ___ from here. I'm from Leeds.", "'m not", "Bei I: I'm not"], ["Theo's mum is in Canada. She ___ in Port Lumen.", ["isn't", "'s not"], "verneint: is not → isn't"],
    ["Zoe: We're in the lighthouse. We ___ on the pier.", ["aren't", "'re not"], "verneint: are not → aren't"]].map(x => T("Ergänze die Kurzform.", x[0], x[1], { rule: x[2], tag: "shortf", strict: true })),
  /* can and can't with a verb */
  ...[["Disco ___ on one leg. (✓ stand)", "can stand"], ["Kai ___. (✗ swim)", ["can't swim", "cannot swim"]], ["Disco ___. (✗ sing)", ["can't sing", "cannot sing"]], ["Zoe ___ “engineer”. (✓ spell)", "can spell"], ["Theo ___ his phone. (✗ find)", ["can't find", "cannot find"]]]
    .map(x => T("can ✓ oder can't ✗ + Verb", x[0], x[1], { rule: R.can, tag: "can" })),
  ...[["___ me your number, please. (give)", "Give"], ["___ your bag on the chair, please. (put)", "Put"], ["___ your ticket. You need it! (forget)", ["Don't forget", "Do not forget"]], ["___ late. We can't wait for you. (be)", ["Don't be", "Do not be"]], ["___ to me now. I'm on air! (talk)", ["Don't talk", "Do not talk"]]]
    .map(x => T("Befehlsform: mit oder ohne don't?", x[0], x[1], { rule: R.imp, tag: "imp" })),
  ...[["any shops / street? → ___ in your street?", "Are there any shops", R.thq], ["cinema / town? → ___ in your town?", "Is there a cinema", R.thq], ["any boats / harbour? → ___ in the harbour?", "Are there any boats", R.thq], ["lift / lighthouse? → ___ in the lighthouse?", "Is there a lift", R.thq],
    ["Is there a lift in the lighthouse? – No, ___.", ["there isn't", "there is not", "there's not"], "Kurzantwort: No, there isn't."], ["Are there any shops on the pier? – Yes, ___.", "there are", "Kurzantwort: Yes, there are."], ["Are there any sharks in the harbour? – No, ___.", ["there aren't", "there are not"], "Kurzantwort: No, there aren't."]]
    .map(x => T("Is there a …? / Are there any …?", x[0], x[1], { rule: x[2], tag: "there" })),
  ...[["Priya and I are in the crew. ___ are both fourteen.", "We", "Priya and I → we"], ["My name is Kai. ___ am thirteen.", "I", "von mir selbst → I · I immer groß"], ["Arjun is Priya's brother. ___ is in Year 11.", "He", "männliche Person → he"], ["The new microphone is great. ___ is very small.", "It", "Gegenstand → it"],
    ["I love these songs. ___ are great.", "They", "mehrere Sachen → they"], ["Zoe is the host of the show. ___ is from Port Lumen.", "She", "weibliche Person → she"]].map(x => T("Welches Personalpronomen fehlt?", x[0], x[1], { rule: x[2], tag: "pron" })),
  ...[["2:15 – It's ___.", "two fifteen"], ["10:45 – It's ___.", "ten forty-five"], ["9:30 – It's ___.", "nine thirty"]].map(x => T("Schreibe die Uhrzeit in Worten, so wie auf dem Handy (1:45 = one forty-five).", x[0], x[1], { rule: "Erst die Stunde, dann die Minuten", tag: "time" }))
];

/* ================= Reading texts ================= */
const claim = (q, right, rule) => C("Right or wrong?", q, right ? ["right", "wrong"] : ["wrong", "right"], { rule, topic: "Reading" });
const reading = [
  { title: "Ten to six", text: "It's Friday, ten to six. The show is at six and Theo is late. He's on the stairs now.\nMs Hart: Hurry up, Theo!\nTheo: Sorry! Is it Room 8 today?\nMs Hart: No, it isn't. It's Room 9, on the third floor. Wait … is that a burger?\nTheo: Yes, it is. It's my dinner.\nMs Hart: You can't eat in the studio. Please eat it here.\nTheo: OK. Can I take my water with me?\nMs Hart: Yes, you can. But don't put it on the computer!",
    items: [
      claim("It's 5:50.", true, "It's Friday, ten to six."),
      claim("The show is at seven.", false, "The show is at six."),
      claim("Theo is late.", true, "The show is at six and Theo is late."),
      claim("The show is in Room 8.", false, "It's Room 9, on the third floor."),
      claim("Food is OK in the studio.", false, "You can't eat in the studio."),
      claim("Theo can take his water with him.", true, "Can I take my water with me? – Yes, you can.")] },
  { title: "A call from Canada", text: "It's Sunday. It's five past seven and Theo is at home in Harbour Street. His dad is in the kitchen. Theo is on a video call with his mum. She's the captain of a big ship. The ship is in Vancouver in Canada now.\nMum: Hi, Theo! How are you?\nTheo: I'm fine. The radio show is great. Kai is new in the crew. He's from Leeds and his beats are really good.\nMum: Nice! Are there any other new faces?\nTheo: Yes, there's a flamingo on the pier! His name is Disco.\nMum: A flamingo? Can you send me a photo?\nTheo: Yes, I can. Bye, Mum!",
    items: [
      claim("Theo is in the studio.", false, "Theo is at home in Harbour Street."),
      claim("It's 7:05.", true, "It's five past seven …"),
      claim("Theo's dad is on a ship.", false, "His dad is in the kitchen."),
      claim("Theo's mum is in Canada.", true, "The ship is in Vancouver in Canada now."),
      claim("Kai is from Canada.", false, "He's from Leeds …"),
      claim("There's a flamingo on the pier.", true, "Yes, there's a flamingo on the pier!")] }
];
reading.forEach(r => r.items.forEach(it => { it.scene = { k: "read", title: r.title, text: r.text }; }));

/* ================= Exam, part C Language ================= */
const BE_RIGHT = "Setze die richtige Form von be ein.", MAKE_NEG = "Verneine den Satz.", MAKE_Q = "Mach eine Frage daraus.", MAKE_BAN = "Mach ein Verbot daraus.", TIME_WORDS = "Schreibe die Uhrzeit in Worten.", DATE_WORDS = "Schreibe das Datum, wie man es spricht.";
const bans = s => ["Don't " + s + ".", "Do not " + s + ".", "Don't " + s + "!", "Do not " + s + "!"];
/* spoken("first", "May") → "the first of May", also "May the first" */
const spoken = (day, month) => ["the " + day + " of " + month, "The " + day + " of " + month, month + " the " + day];
const language = [
  T(BE_RIGHT, "Ivy ___ Zoe's little sister.", "is", { rule: "Ivy = she → is", tag: "be" }),
  T(BE_RIGHT, "Kai and Theo ___ in the studio.", "are", { rule: "Kai and Theo = they → are", tag: "be" }),
  T(BE_RIGHT, "___ you in Year 5? – Yes, I am.", "Are", { rule: "you → are · Satzanfang groß", tag: "be" }),
  T(BE_RIGHT, "Where ___ my headphones?", "are", { rule: "headphones = they → are", tag: "be" }),
  T(BE_RIGHT, "My favourite subjects ___ Art and PE.", "are", { rule: "zwei Fächer = they → are", tag: "be" }),
  T(BE_RIGHT, "Where ___ Zoe and Priya?", "are", { rule: "Zoe and Priya = they → are", tag: "be" }),
  T(MAKE_NEG, "Kai is from Port Lumen. → ___", ["Kai isn't from Port Lumen.", "Kai is not from Port Lumen.", "Kai's not from Port Lumen."], { rule: "is → isn't", tag: "neg" }),
  T(MAKE_NEG, "We are late. → ___", ["We aren't late.", "We are not late.", "We're not late."], { rule: "are → aren't", tag: "neg" }),
  T(MAKE_NEG, "I am in the studio. → ___", ["I'm not in the studio.", "I am not in the studio."], { rule: "Bei I: I'm not", tag: "neg" }),
  T(ANSWER_YES, "Is Ms Hart the boss?", "Yes, she is.", { rule: "Ms Hart = she → Yes, she is.", tag: "short" }),
  T(ANSWER_YES, "Are flamingos birds?", "Yes, they are.", { rule: "flamingos = they → Yes, they are.", tag: "short" }),
  T(ANSWER_NO, "Is Priya's brother at Lumen High?", ["No, he isn't.", "No, he is not.", "No, he's not."], { rule: "Priya's brother = he → No, he isn't.", tag: "short" }),
  T(ANSWER_NO, "Are you and your friends in Canada?", ["No, we aren't.", "No, we are not.", "No, we're not."], { rule: "you and your friends → we", tag: "short" }),
  T(ANSWER_YES, "Can Zoe swim?", "Yes, she can.", { rule: "Can Zoe …? → Yes, she can.", tag: "short" }),
  T("Ergänze die Kurzantwort.", "Is there a café on the pier? – Yes, ___.", "there is", { rule: "Is there …? → Yes, there is.", tag: "short" }),
  B(MAKE_Q, "Theo is late.", "is|Theo|late", "are|am", { end: "?", rule: "Frage: is springt nach vorn", tag: "question" }),
  B(MAKE_Q, "The songs are new.", "are|the songs|new", "is|am", { end: "?", rule: "Frage: are springt nach vorn", tag: "question" }),
  B(MAKE_Q, "There is a café on the pier.", "is|there|a café|on the pier", "are|it", { end: "?", rule: "There is … → Is there …?", tag: "question" }),
  B(MAKE_Q, "Priya can surf.", "can|Priya|surf", "surfs|is", { end: "?", rule: "Frage: Can ganz vorn", tag: "question" }),
  B(MAKE_Q, "You are Zoe's sister.", "are|you|Zoe's sister", "is|am", { end: "?", rule: "Frage: are springt nach vorn", tag: "question" }),
  T(MAKE_Q, "They are in the lighthouse. → ___", "Are they in the lighthouse?", { rule: "They are … → Are they …?", tag: "question" }),
  T(MAKE_Q, "Zoe is fourteen. → ___", "Is Zoe fourteen?", { rule: "Zoe is … → Is Zoe …?", tag: "question" }),
  T(MAKE_BAN, "Open the window. → ___", bans("open the window"), { rule: "Verbot: Don't + Verb", tag: "imp" }),
  T(MAKE_BAN, "Wait for Theo. → ___", bans("wait for Theo"), { rule: "Verbot: Don't + Verb", tag: "imp" }),
  B(SAY, "Fass mein Skateboard nicht an.", "don't|touch|my skateboard", "touches|not", { rule: "Verbot: Don't + Verb", tag: "imp" }),
  T("is oder are?", "There ___ seven days in a week.", "are", { rule: "seven days → there are", tag: "there" }),
  T("is oder are?", "There ___ a short break at eleven o'clock.", "is", { rule: "a break = eine → there is", tag: "there" }),
  T("Frage: Is there oder Are there?", "___ any pets in the studio? – No, there aren't.", "Are there", { rule: "any pets = mehrere → Are there", tag: "there" }),
  T("Verneint: isn't oder aren't?", "There ___ any lessons on Sunday.", ["aren't", "are not"], { rule: "any lessons = mehrere → aren't", tag: "there" }),
  B(SAY, "Ich kann das Wort nicht buchstabieren.", "I|can't|spell|the word", "can|spells", { rule: "nicht können → can't + Verb", tag: "can" }),
  B(SAY, "Kann ich dein Mikrofon haben?", "can|I|have|your microphone", "has|can't", { end: "?", rule: "Frage: Can ganz vorn", tag: "can" }),
  T("a oder an?", "A seal is ___ animal.", "an", { rule: "animal: Vokal-Klang → an", tag: "aan" }),
  T("a oder an?", "Port Lumen is ___ small town.", "a", { rule: "Es zählt das Wort direkt dahinter: small → a", tag: "aan" }),
  T("a oder an?", "It's ___ old lighthouse.", "an", { rule: "Es zählt das Wort direkt dahinter: old → an", tag: "aan" }),
  T(PREP_WHICH, "The next ferry is ___ ten o'clock.", "at", { rule: PREP.at, tag: "prep" }),
  T(PREP_WHICH, "The party is ___ Saturday, 13th March.", "on", { rule: PREP.on, tag: "prep" }),
  T(PREP_WHICH, "There are thirty-one days ___ January.", "in", { rule: PREP.in, tag: "prep" }),
  T(PREP_WHICH, "Hurry up, Ivy! It's time to go ___ the beach.", "to", { rule: PREP.to, tag: "prep" }),
  T(TIME_WORDS, "10:15 – It's ___.", ["quarter past ten", "a quarter past ten", "ten fifteen"], { rule: "15 Minuten → quarter · rechte Seite → past", tag: "time" }),
  T(TIME_WORDS, "3:45 – It's ___.", ["quarter to four", "a quarter to four", "three forty-five"], { rule: "linke Seite → to · nächste Stunde → four", tag: "time" }),
  T(TIME_WORDS, "7:30 – It's ___.", ["half past seven", "seven thirty"], { rule: "half past + Stunde, die läuft → seven", tag: "time" }),
  T(TIME_WORDS, "12:00 – It's ___.", ["twelve o'clock", "twelve", "noon", "midday", "midnight"], { rule: "volle Stunde → o'clock", tag: "time" }),
  T(TIME_WORDS, "9:50 – It's ___.", ["ten to ten", "nine fifty"], { rule: "noch 10 Minuten → ten to · nächste Stunde", tag: "time" }),
  T(TIME_WORDS, "6:20 – It's ___.", ["twenty past six", "six twenty"], { rule: "20 Minuten · rechte Seite → past", tag: "time" }),
  T(DATE_WORDS, "1st May – ___", spoken("first", "May"), { rule: "Du sagst: the … of … · 1st → first", tag: "date" }),
  T(DATE_WORDS, "3rd October – ___", spoken("third", "October"), { rule: "Du sagst: the … of … · 3rd → third", tag: "date" }),
  T(DATE_WORDS, "12th February – ___", spoken("twelfth", "February"), { rule: "12th → twelfth · Feb-ru-ary", tag: "date" }),
  T(DATE_WORDS, "21st June – ___", spoken("twenty-first", "June"), { rule: "21st → twenty-first", tag: "date" }),
  T(DATE_WORDS, "30th November – ___", spoken("thirtieth", "November"), { rule: "30th → thirtieth", tag: "date" })
];
for (const it of mix.concat(language)) it.topic = TAGS[it.tag];

/* ================= Writing task ================= */
/* march and may are missing on purpose: both are also ordinary words. */
const CAPS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "january", "february", "april", "june", "july", "august", "september", "october", "november", "december", "english", "german", "germany", "england", "french", "spanish", "london"];
const FIX = { germeny: "Germany", favouriete: "favourite", favourit: "favourite", favorit: "favourite", favorite: "favourite", broter: "brother", bruder: "brother", krokodil: "crocodile", krokodayl: "crocodile", sience: "science", wensday: "Wednesday", wensdey: "Wednesday", englich: "English", appel: "apple", shool: "school", skool: "school", frend: "friend", frends: "friends", yers: "years", jears: "years", im: "I'm", dont: "don't", isnt: "isn't", cant: "can't", arent: "aren't", hav: "have", tow: "two", tre: "three", kat: "cat", blac: "black", feburary: "February" };
/* Checks a text for length, punctuation, capital letters, common misspellings and content.
   Returns a list of { k: topic, msg: hint } in German; empty means nothing was found. Grammar is not checked. */
export function checkText(text, min) {
  min = min || 5;
  const out = [], add = (k, msg) => out.push({ k, msg }), known = w => Object.prototype.hasOwnProperty.call(FIX, w.toLowerCase());
  const txt = String(text).replace(/[‘’´`]/g, "'").trim(), words = txt.match(/[A-Za-zÀ-ÿ']+/g) || [];
  const sentences = (txt.match(/[^.!?]+[.!?]*/g) || []).map(x => x.trim()).filter(x => /[A-Za-z]/.test(x));
  if (sentences.length < min) add("Länge", "Du hast " + sentences.length + (sentences.length === 1 ? " Satz" : " Sätze") + ". Schreibe mindestens " + min + " und setze nach jedem Satz einen Punkt.");
  if (txt && !/[.!?]$/.test(txt)) add("Satzzeichen", "Am Ende fehlt ein Punkt.");
  const low = sentences.filter(x => /^[a-zäöü]/.test(x)).map(x => x.split(/\s+/)[0]);
  if (low.length) add("Satzanfang", "Satzanfang groß: " + [...new Set(low)].join(", "));
  if (/(^|[^A-Za-z'])i('m|'ve|'ll|'d)?(?=[^A-Za-z']|$)/.test(txt)) add("Das Wort I", "I schreibt man immer groß: I, I'm");
  const caps = [...new Set(words.filter(w => CAPS.includes(w.toLowerCase()) && /^[a-z]/.test(w)))];
  if (caps.length) add("Großschreibung", "Groß schreiben: " + caps.map(w => w + " → " + w[0].toUpperCase() + w.slice(1)).join(", "));
  const fixes = [...new Set(words.filter(w => known(w)).map(w => w + " → " + FIX[w.toLowerCase()]))];
  if (fixes.length) add("Schreibweise", "Schreibweise: " + fixes.join(", "));
  const missing = [[/my name is|my name's|i'm |i am /i, "Name (My name is …)"], [/years old/i, "Alter (I'm … years old.)"], [/\bfrom\b/i, "Wohnort (I'm from …)"], [/\b(like|love)\b/i, "was du magst (I like …)"], [/favou?rite/i, "Lieblings-… (My favourite … is …)"]].filter(n => !n[0].test(txt)).map(n => n[1]);
  if (missing.length > 1) add("Inhalt", "Es fehlt noch: " + missing.join(" · "));
  return out;
}
/* hint, template and checks are shown above and below the text field, check judges the text. */
const writing = {
  min: 5, hint: "Schreibe mindestens 5 Sätze über dich.",
  template: "My name is … · I'm … years old. · I'm from … · I have … · I like … · My favourite … is …", placeholder: "Hi! My name is …",
  checks: ["Jeder Satz beginnt groß.", "Nach jedem Satz steht ein Punkt.", "I ist immer groß (I, I'm).", "Wochentage, Monate und Länder sind groß."],
  check: checkText
};
const writingExam = { min: 6, hint: "Lighthouse Radio sucht neue Stimmen. Write an email to Zoe: Schreibe mindestens 6 Sätze über dich.", placeholder: "Hi Zoe! …", check: checkText };

/* ================= World ================= */
export const world = worldWithIds({
  id: "en-w1", name: "Lighthouse Radio", sub: "be, can, Zeit und Wortschatz",
  theme: { mood: "sunset", neon: ["cyan", "orange"], landmark: "lighthouse", emblem: "mast", layout: "wave" },
  levels: [
    { name: "Hafen: Wer bist du?", islands: [s1, s2, s3, s4] },
    { name: "Riff: Was geht, was gibt es?", islands: [s5, s6, s7, s8] },
    { name: "Skyline: Wörter, Hören, Schreiben", islands: [s9, s10, s11, { ...s12, write: writing }] }],
  finale: { id: "fin", ico: "crown", name: "Probearbeit", sub: "Reading · Words · Language · Writing", minutes: 45, build, grade, write: writingExam }
});
withIds(mix, "mix");
withIds(language, "exl");
reading.forEach((r, i) => withIds(r.items, "read" + i));

/* Parts A to C, shuffled anew on every call. Part D is the writing task (finale.write). Without speech output: build({ listening: false }). */
function build(o) {
  const itemsOf = st => st.groups.flatMap(g => g.items.map(it => ({ topic: st.name, ...it, rule: it.rule || g.rule })));
  const lang = [], count = {}, text = reading[Math.floor(Math.random() * reading.length)];
  for (const it of shuffle(language.concat(mix.filter(x => x.t !== "v")))) { count[it.tag] = (count[it.tag] || 0) + 1; if (count[it.tag] <= 2 && lang.length < 16) lang.push(it); }
  const out = [{ name: "A Reading", items: text.items }];
  if (!o || o.listening !== false) out.push({ name: "A Listening", items: shuffle(itemsOf(s11)).slice(0, 4) });
  out.push({ name: "B Words", items: shuffle(itemsOf(s9).concat(mix.filter(x => x.t === "v"))).slice(0, 8) }, { name: "C Language", items: lang });
  return out.map(s => ({ name: s.name, items: s.items.map(it => ({ ...it })) }));
}

export const extras = {
  crew: CREW, reading, mix, language, writing, checkText, tags: TAGS,
  clock: { phrase, clockSteps, station: "s8", intro: { title: "Der Uhr-Trick in 3 Schritten", h: 1, m: 45, q: "It's quarter to two.", text: "Rechte Seite: past + die Stunde, die gerade läuft. Linke Seite: to + die nächste Stunde." } },
  /* Exam sections with the island to practise */
  sections: [{ name: "A Reading", sid: "s10" }, { name: "A Listening", sid: "s11" }, { name: "B Words", sid: "s9" }, { name: "C Language", sid: "mix" }],
  /* Islands of the previous app that no longer exist on their own → where their topics live now */
  legacy: { s13: "s9", s14: "s10" }
};
