/* English, world 1: be, can, there is, time and date, vocabulary, listening, writing.
   Every task practises words and rules of the class material, see docs/adr/0020. Do not add words that are missing in test/fixtures/en-w1-words.json.
   Player texts are German, code is English. */
import {
  V,
  B,
  T,
  C,
  clockRead,
  clockSet,
  clockHear,
  phrase,
  clockSteps,
  grade,
  shuffle,
  withIds,
  worldWithIds,
} from "./kit.js";
import { textCheck } from "./text-check.js";

/* ================= Names ================= */
/* The only place where names of people and places are set. They are the ones of the class material, because pupils meet them in class and in tests. */
export const NAMES = {
  girl: "Lucy",
  girlFamily: "Pascoe",
  friend: "Maya",
  friendFamily: "Sen",
  brother: "Mukesh",
  newBoy: "Sam",
  newFamily: "Bennett",
  sister: "Lily",
  late: "Justin",
  lateFamily: "Skinner",
  teacher: "Miss Bell",
  teacherFamily: "Bell",
  seal: "Silky",
  pet: "Morph",
  rabbit: "Joe",
  pupil: "Dan",
  pupilSister: "Gemma",
  girl2: "Nina",
  boy2: "Nick",
  guest: "Emily",
  spelled: "Leigh",
  town: "Plymouth",
  townSpelled: "P-L-Y-M-O-U-T-H",
  farCity: "Boston",
  school: "Plymstock",
  otherSchool: "Coombe Dean",
  form: "7EB",
  room: "HU9",
  wrongRoom: "HU3",
  street: "Dean Street",
  streetName: "Dean",
  partyStreet: "Hill Street",
  shops: "Broadway",
};
const N = NAMES;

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
  teen: "-teen: lang und hinten betont · -ty: kurz",
};
const PREP = {
  in: "in = Monat oder Stadt",
  on: "on = Tag oder Datum",
  at: "at = Uhrzeit oder Adresse",
  to: "to = wohin?",
};

/* ================= Builders for this world ================= */
const WRITE_WORD = "Schreibe es auf Englisch.",
  WORD_GAP = "Welches Wort fehlt?",
  LISTEN = "Hör genau hin.";
const word = (de, ans, tip) => V(WRITE_WORD, de, ans, tip);
const verb = (de, w, tip) => word(de, [w, "to " + w], tip);
const beGap = (q, right, rule) =>
  C("Was fehlt?", q, [right].concat(["am", "is", "are"].filter((x) => x !== right)), { rule });
const pronoun = (q, right, others, rule) => C("Welches Pronomen passt?", q, [right].concat(others), { rule });
const article = (w, right, rule) =>
  C("a oder an?", "___ " + w, ["a", "an"], Object.assign({ fix: right, scene: { k: "log", w } }, rule ? { rule } : {}));
const prep = (q, right) => C("Welches Wörtchen passt?", q, ["in", "on", "at", "to"], { fix: right, rule: PREP[right] });
const hear = (say, opts, rule) =>
  C(LISTEN, "Was hörst du?", opts, Object.assign({ scene: { k: "hear", say } }, rule ? { rule } : {}));
const letters = (name) => name.toUpperCase().split("").join(", ");
const hearName = (name, tip) =>
  V(LISTEN, "Schreibe den Namen.", [name, name.toUpperCase()], tip, { scene: { k: "hear", say: letters(name) + "." } });
const hearNumber = (a, b, c) =>
  C(LISTEN, "Welche Nummer ist es?", [a, b, c], { scene: { k: "hear", say: a.split("").join(" ") } });
const PLACES = ["at home", "in the gym", "in a shop", "in the classroom"];
const hearPlace = (say, place, rule) =>
  C(LISTEN, "Wo sind sie?", [place].concat(PLACES.filter((x) => x !== place)), { scene: { k: "hear", say }, rule });
const hearCheck = (say, q, right, rule) =>
  C("Hör zu. Right or wrong?", q, ["right", "wrong"], { fix: right, scene: { k: "hear", say }, rule });

/* ================= Islands ================= */
const s1 = {
  id: "s1",
  ico: "bricks",
  name: "am · is · are",
  sub: "be und die Kurzformen",
  intro: "am, is oder are? Schau zuerst, wer gemeint ist. Der Rest geht fast von allein.",
  groups: [
    {
      n: 3,
      items: [
        beGap(`${N.girl} and ${N.friend} ___ best friends.`, "are", "zwei Personen = they → are"),
        beGap("I ___ from London.", "am", "I → am"),
        beGap(`${N.newBoy} ___ new in ${N.town}.`, "is", `${N.newBoy} = he → is`),
        beGap("The trainers ___ cool.", "are", "mehrere Schuhe = they → are"),
        beGap("You ___ late!", "are", "you → are"),
        beGap(`${N.seal} ___ a grey seal.`, "is", `${N.seal} = she → is`),
        beGap("We ___ in Year 5.", "are", "we → are"),
      ],
    },
    {
      n: 2,
      items: [
        pronoun(`${N.teacher} → ___`, "she", ["he", "it"], "eine Frau → she"),
        pronoun("three boys → ___", "they", ["he", "it"], "mehrere → they"),
        pronoun("a giraffe → ___", "it", ["she", "they"], "Tier ohne Namen → it"),
        pronoun(`${N.girl}'s rabbits → ___`, "they", ["it", "she"], "mehrere → they"),
        pronoun(`${N.newBoy}'s dad → ___`, "he", ["she", "they"], "ein Mann → he"),
      ],
    },
    {
      n: 3,
      rule: R.short,
      items: [
        B("Baue die Kurzform:", "They are eleven.", "they|'re|eleven", "'s|'m"),
        B("Baue die Kurzform:", `I am at ${N.otherSchool}.`, `I|'m|at ${N.otherSchool}`, "'s|'re"),
        B("Baue die Kurzform:", "He is from London.", "he|'s|from London", "'re|'m"),
        B("Baue die Kurzform:", "It is sad.", "it|'s|sad", "'re|'m"),
        B("Baue die Kurzform:", `We are at ${N.school}.`, `we|'re|at ${N.school}`, "'s|'m"),
      ],
    },
  ],
};

const s2 = {
  id: "s2",
  ico: "no",
  name: "isn't · aren't · I'm not",
  sub: "be verneinen",
  intro: "Aus Ja wird Nein: isn't, aren't und bei dir selbst I'm not.",
  groups: [
    {
      n: 6,
      rule: R.neg,
      items: [
        B(
          "Mach das Gegenteil (verneint):",
          `He is from ${N.town}.`,
          [`he|is|n't|from ${N.town}`, `he|is|not|from ${N.town}`],
          "are",
        ),
        B("Mach das Gegenteil (verneint):", "They are twelve.", ["they|are|n't|twelve", "they|are|not|twelve"], "is"),
        B(
          "Mach das Gegenteil (verneint):",
          `We are at ${N.otherSchool}.`,
          [`we|are|n't|at ${N.otherSchool}`, `we|are|not|at ${N.otherSchool}`],
          "is",
        ),
        B("Mach das Gegenteil (verneint):", "I am from here.", ["I|'m|not|from here", "I|am|not|from here"], "n't", {
          rule: R.negI,
        }),
        B(
          "Mach das Gegenteil (verneint):",
          "She is in Year 9.",
          ["she|is|n't|in Year 9", "she|is|not|in Year 9"],
          "are",
        ),
        B("Mach das Gegenteil (verneint):", "You are late.", ["you|are|n't|late", "you|are|not|late"], "is"),
        B("Mach das Gegenteil (verneint):", "I am three.", ["I|'m|not|three", "I|am|not|three"], "n't", {
          rule: R.negI,
        }),
        B(
          "Mach das Gegenteil (verneint):",
          "The students are twelve.",
          ["the students|are|n't|twelve", "the students|are|not|twelve"],
          "is",
        ),
        B(
          "Mach das Gegenteil (verneint):",
          `${N.late}'s dad is in ${N.town}.`,
          [`${N.late}'s dad|is|n't|in ${N.town}`, `${N.late}'s dad|is|not|in ${N.town}`],
          "are",
        ),
      ],
    },
  ],
};

const s3 = {
  id: "s3",
  ico: "qa",
  name: "Yes, she is.",
  sub: "Fragen und Kurzantworten",
  intro: "Nur Yes oder No klingt schnell unhöflich. Mit zwei Wörtern mehr klingt es richtig.",
  groups: [
    {
      n: 4,
      rule: R.ans,
      items: [
        B("Antworte kurz:", `Is ${N.teacher} the class teacher?`, "yes,|she|is", "no,|he|isn't", {
          scene: { k: "echo", y: 1 },
        }),
        B("Antworte kurz:", `Is ${N.late} late on the first day?`, "yes,|he|is", "no,|she|isn't", {
          scene: { k: "echo", y: 1 },
        }),
        B("Antworte kurz:", `Is ${N.girl} from London?`, "no,|she|isn't", "yes,|he|is", { scene: { k: "echo", y: 0 } }),
        B("Antworte kurz:", `Are ${N.friend} and ${N.girl} at different schools?`, "yes,|they|are", "no,|she|is", {
          scene: { k: "echo", y: 1 },
        }),
        B("Antworte kurz:", `Are ${N.newBoy}'s mum and dad in the navy?`, "yes,|they|are", "no,|he|aren't", {
          scene: { k: "echo", y: 1 },
        }),
        B("Antworte kurz:", `Is ${N.late}'s dad in ${N.town}?`, "no,|he|isn't", "yes,|it|is", {
          scene: { k: "echo", y: 0 },
        }),
        B("Antworte kurz:", "Are you at a new school now?", "yes,|I|am", "no,|you|are", { scene: { k: "echo", y: 1 } }),
        B("Antworte kurz:", "Are you a crocodile?", ["no,|I|'m|not", "no,|I|am|not"], "yes,|aren't", {
          rule: R.negI,
          scene: { k: "echo", y: 0 },
        }),
        B("Antworte kurz:", "Are you and your friends in Year 5?", "yes,|we|are", "no,|I|am", {
          scene: { k: "echo", y: 1 },
        }),
        B("Antworte kurz:", `Is ${N.town} in Germany?`, "no,|it|isn't", "yes,|he|is", { scene: { k: "echo", y: 0 } }),
      ],
    },
    {
      n: 3,
      items: [
        B("Stelle die Frage auf Englisch:", "Wie heißt du?", "what|'s|your name", "are|you", { end: "?", rule: R.qw }),
        B("Stelle die Frage auf Englisch:", `Wo ist ${N.late}?`, `where|'s|${N.late}`, "are|what", {
          end: "?",
          rule: R.qw,
        }),
        B("Stelle die Frage auf Englisch:", "Wie spät ist es?", "what time|is|it", "are|where", {
          end: "?",
          rule: R.qw,
        }),
        B("Stelle die Frage auf Englisch:", "Wann ist dein Geburtstag?", "when|'s|your birthday", "are|where", {
          end: "?",
          rule: R.qw,
        }),
        B("Stelle die Frage auf Englisch:", "Wer ist das?", "who|'s|that", "are|what", { end: "?", rule: R.qw }),
        B("Mach eine Frage daraus:", `${N.newBoy} is from London.`, `is|${N.newBoy}|from London`, "are|he", {
          end: "?",
          rule: R.qy,
        }),
        B("Mach eine Frage daraus:", "They are friends.", "are|they|friends", "is|she", { end: "?", rule: R.qy }),
        B("Mach eine Frage daraus:", "You are in Year 5.", "are|you|in Year 5", "is|I", { end: "?", rule: R.qy }),
      ],
    },
  ],
};

const s4 = {
  id: "s4",
  ico: "post",
  name: "Open! Don't open!",
  sub: "Befehle und Verbote",
  intro: "Schilder reden nicht drumherum. Du heute auch nicht.",
  groups: [
    {
      n: 6,
      rule: R.imp,
      items: [
        B("Was sagt das Schild?", "Turnschuhe tragen", "don't|wear|trainers", "wears|not", {
          scene: { k: "sign", e: "shoe", no: 1 },
        }),
        B("Was sagt das Schild?", "die Tür öffnen", "open|the door", "don't|opens", {
          scene: { k: "sign", e: "door" },
        }),
        B("Was sagt das Schild?", "im Unterricht reden", "don't|talk|in class", "talks|not", {
          scene: { k: "sign", e: "talk", no: 1 },
        }),
        B("Was sagt das Schild?", "zu spät sein", "don't|be|late", "are|not", {
          scene: { k: "sign", e: "alarm", no: 1 },
        }),
        B("Was sagt das Schild?", "deine Bücher vergessen", "don't|forget|your books", "forgets|not", {
          scene: { k: "sign", e: "books", no: 1 },
        }),
        B("Was sagt das Schild?", "zur Tafel schauen", "look|at the board", "don't|looks", {
          scene: { k: "sign", e: "board" },
        }),
        B("Was sagt das Schild?", "sich beeilen", "hurry|up", "don't|hurries", { scene: { k: "sign", e: "run" } }),
        B("Was sagt das Schild?", "eine Minute warten", "wait|a minute", "don't|waits", {
          scene: { k: "sign", e: "glass" },
        }),
        B("Was sagt das Schild?", "das Krokodil anfassen", "don't|touch|the crocodile", "touches|not", {
          scene: { k: "sign", e: "croc", no: 1 },
        }),
      ],
    },
  ],
};

const s5 = {
  id: "s5",
  ico: "bolt",
  name: "can · can't",
  sub: "können und nicht können",
  intro: "can ist entspannt: gleiche Form für alle, kein s, nie.",
  groups: [
    {
      n: 6,
      rule: R.can,
      items: [
        B("Sag es auf Englisch:", `${N.seal} kann Fische fangen.`, `${N.seal}|can|catch|fish`, "can't|catches", {
          scene: { k: "card", e: "seal" },
        }),
        B("Sag es auf Englisch:", "Ich kann dir nicht helfen.", "I|can't|help|you", "can|helps", {
          scene: { k: "card", e: "ring" },
        }),
        B("Sag es auf Englisch:", "Können wir jetzt zurückgehen?", "can|we|go back|now", "can't|goes back", {
          end: "?",
          rule: R.canq,
          scene: { k: "card", e: "back" },
        }),
        B("Sag es auf Englisch:", "Mädchen können schwimmen.", "girls|can|swim", "can't|swims", {
          scene: { k: "card", e: "swim" },
        }),
        B("Sag es auf Englisch:", `Kannst du „${N.town}“ buchstabieren?`, `can|you|spell|${N.town}`, "can't|spells", {
          end: "?",
          rule: R.canq,
          scene: { k: "card", e: "abc" },
        }),
        B(
          "Sag es auf Englisch:",
          `${N.late} kann den Raum nicht finden.`,
          `${N.late}|can't|find|the room`,
          "can|finds",
          { scene: { k: "card", e: "compass" } },
        ),
        B("Sag es auf Englisch:", "Kann ich das Fenster öffnen?", "can|I|open|the window", "can't|opens", {
          end: "?",
          rule: R.canq,
          scene: { k: "card", e: "window" },
        }),
        B("Sag es auf Englisch:", "Das Krokodil kann schwimmen.", "the crocodile|can|swim", "can't|swims", {
          scene: { k: "card", e: "croc" },
        }),
      ],
    },
  ],
};

const s6 = {
  id: "s6",
  ico: "lunch",
  name: "There is · There are",
  sub: "Schau genau hin und zähle",
  intro: "Eins oder mehrere? Zähl erst, dann antworte.",
  groups: [
    {
      n: 6,
      items: [
        C("Was passt?", "___ an apple in the lunchbox.", ["There is", "There are", "It is"], {
          rule: R.one,
          scene: { k: "box", e: "apple", n: 1 },
        }),
        C("Was passt?", "___ lots of computers.", ["There are", "There is", "They are"], {
          rule: R.many,
          scene: { k: "box", e: "pc", n: 5 },
        }),
        C("Was passt? (Frage)", "___ a map in the room?", ["Is there", "Are there", "There is"], {
          rule: R.thq,
          scene: { k: "box", e: "map", n: 1 },
        }),
        C("Was passt? (Frage)", "___ any pens?", ["Are there", "Is there", "There are"], {
          rule: R.thq,
          scene: { k: "box", e: "pencil", n: 3 },
        }),
        C("Was passt?", "___ a map.", ["There isn't", "There aren't", "There not"], {
          rule: R.no1,
          scene: { k: "box", e: "map", n: 0 },
        }),
        C("Was passt?", "___ any books.", ["There aren't", "There isn't", "There are"], {
          rule: R.noM,
          scene: { k: "box", e: "books", n: 0 },
        }),
        C("Was passt?", "Is there a map? – Yes, ___.", ["there is", "it is", "there are"], {
          rule: "Echo: Is there …? → Yes, there is.",
          scene: { k: "box", e: "map", n: 1 },
        }),
        C("Was passt?", "Are there any pens? – No, ___.", ["there aren't", "there isn't", "they aren't"], {
          rule: "Echo: Are there …? → No, there aren't.",
          scene: { k: "box", e: "pencil", n: 0 },
        }),
        C("Was passt?", "___ two crocodiles in the river.", ["There are", "There is", "Is there"], {
          rule: R.many,
          scene: { k: "box", e: "croc", n: 2 },
        }),
      ],
    },
  ],
};

const s7 = {
  id: "s7",
  ico: "log",
  name: "a oder an?",
  sub: "Hör auf den ersten Klang",
  intro: "Es zählt, was du hörst, nicht, was du siehst.",
  groups: [
    {
      n: 10,
      rule: R.aan,
      items: [
        article("apple", "an"),
        article("elephant", "an"),
        article("orange pen", "an", R.adj),
        article("English book", "an", R.adj),
        article("exercise book", "an", R.adj),
        article("art lesson", "an", R.adj),
        article("answer", "an"),
        article("hour", "an", "Das h ist stumm: „auer“ → an"),
        article("MP3 player", "an", "M klingt wie „em“ → an"),
        article("ICT teacher", "an", "I klingt wie „ai“ → an"),
        article("uniform", "a", "uniform klingt wie „ju-“ → a"),
        article("horse", "a"),
        article("giraffe", "a"),
        article("yellow pen", "a", R.adj),
        article("map", "a"),
        article("DVD", "a"),
        article("new word", "a", R.adj),
        article("hundred", "a"),
        article("football", "a"),
      ],
    },
  ],
};

const s8 = {
  id: "s8",
  ico: "clock",
  name: "Zeit und Datum",
  sub: "Uhr, in · on · at, 1st 2nd 3rd",
  intro: "Wer die Uhr lesen kann, ist klar im Vorteil.",
  groups: [
    {
      n: 2,
      items: [
        clockRead(2, 30),
        clockRead(1, 45),
        clockRead(10, 15),
        clockRead(3, 55),
        clockRead(7, 20),
        clockRead(4, 0),
        clockRead(9, 30),
      ],
    },
    {
      n: 2,
      items: [clockSet(2, 15), clockSet(6, 30), clockSet(8, 45), clockSet(5, 0), clockSet(11, 50), clockSet(3, 10)],
    },
    {
      n: 3,
      items: [
        prep("My birthday is ___ May.", "in"),
        prep("The party is ___ Saturday.", "on"),
        prep("The first lesson is ___ 9 o'clock.", "at"),
        prep(`The party is ___ 19 ${N.partyStreet}.`, "at"),
        prep("Come ___ my party!", "to"),
        prep(`${N.school} School is ___ ${N.town}.`, "in"),
        prep("My birthday is ___ the ninth of July.", "on"),
        prep("The lesson is ___ half past ten.", "at"),
      ],
    },
    {
      n: 2,
      rule: R.ord,
      items: [
        ...[
          ["5th", "fifth", "five: aus ve wird f, dann th."],
          ["12th", "twelfth", "twelve: aus ve wird f, dann th."],
          ["3rd", "third", "thi…, mit rd am Ende."],
          ["9th", "ninth", "nine + th, ohne e."],
          ["20th", "twentieth", "twenty: aus y wird ie, dann th."],
          ["1st", "first", "Beginnt mit f. Nicht aus one gebildet."],
          ["22nd", "twenty-second", "twenty bleibt, nur die letzte Zahl ändert sich: second"],
          ["8th", "eighth", "eight + h: nur ein t"],
        ].map((x) => V("Schreibe die Ordnungszahl als Wort.", x[0], x[1], x[2])),
        C("Wie sagt man das Datum?", "2nd April", ["the second of April", "the two of April", "second the April"], {
          rule: "Du sagst: the … of …",
        }),
      ],
    },
  ],
};

/* ================= Words (island s9) ================= */
const noun = (de, w, tip, more) => word(de, [w, (/^[aeio]|^hour/.test(w) ? "an " : "a ") + w].concat(more || []), tip);
const MONTH = "Monatsnamen werden immer großgeschrieben.",
  DAY = "Tage immer groß";
/* Spelling words of the class */
const spelling = [
  word("Mittwoch", "Wednesday", "Sprich es beim Schreiben deutsch: Wed-nes-day."),
  word("Naturwissenschaft (Fach)", ["science", "Science"], "sci-ence: erst sc, dann i-e-n-c-e."),
  word("Februar", "February", "Feb-ru-ary: das erste r nicht vergessen."),
  word("Lieblings-", "favourite", "fav-our-ite: in der Mitte steckt „our“."),
  word("hundert", ["hundred", "a hundred", "one hundred"], "hund-red: am Ende steht „red“ (rot)."),
  noun("Apfel", "apple", "Zwei p, und am Ende -le (nicht -el)."),
  noun("Bruder", "brother", "bro-ther: mit th."),
  word("Deutschland", "Germany", "Ger-many: „many“ wie viele."),
  word("Englisch", "English", "Am Ende sh, nicht ch."),
  word("zwei", "two", "t-w-o: das w hört man nicht."),
  word("drei", "three", "th am Anfang, zwei e am Ende."),
  word("schwarz", "black", "Am Ende ck."),
  noun("Krokodil", "crocodile", "cro-co-dile: zweimal c, kein k."),
  word("Samstag", "Saturday", "Sat-ur-day, groß geschrieben."),
  word("Oktober", "October", "Mit c, groß geschrieben."),
  noun("Schule", "school", "s-c-h, dann zwei o: sch-oo-l."),
  word("dort", ["there", "over there"], "here mit t davor: t-here."),
  noun("Katze", "cat", "Mit c, nicht mit k."),
];
const spellingMore = [
  word("Montag", "Monday", DAY),
  word("Dienstag", "Tuesday", DAY),
  word("Freitag", "Friday", DAY),
  word("März", "March", MONTH),
  word("April", "April", MONTH),
  word("Juni", "June", MONTH),
  word("August", "August", MONTH),
  word("September", "September", MONTH),
  word("November", "November", MONTH),
  word("Mathe", ["maths", "Maths", "mathematics", "Mathematics"], "Mit th und s."),
  word("fünf", "five", "Mit v und einem e am Ende."),
  word("acht", "eight", "ei-ght"),
  word("neun", "nine", "Mit e am Ende."),
  word("dreizehn", "thirteen", "13 → -teen"),
  word("dreißig", "thirty", "30 → -ty"),
  word("fünfte(r)", ["fifth", "the fifth"], "five: aus ve wird f, dann th."),
  word("neunte(r)", ["ninth", "the ninth"], "nine + th, ohne e."),
];
/* Vocabulary of the unit */
const vocabulary = [
  noun("Schulfach", "subject", "sub-ject: mit j und ct.", ["school subject", "a school subject"]),
  noun("Stunde", "hour", "Das h wird nicht gesprochen: hour", ["lesson", "a lesson"]),
  word("Mittagessen", "lunch", "Am Ende ch."),
  noun("Pause", "break", "Mit ea: br-ea-k."),
  verb("lernen", "learn", "Mit ea: l-ea-rn."),
  noun("Monat", "month", "Am Ende th."),
  word("wann?", "when?", "Mit wh am Anfang."),
  verb("schreiben", "write", "Das w wird nicht gesprochen: write"),
  verb("finden", "find", "Wie im Deutschen, nur ohne -en."),
  verb("buchstabieren", "spell", "Zwei l am Ende."),
  verb("arbeiten", "work", "Mit o, nicht mit u: w-o-rk."),
  verb("lesen", "read", "Mit ea: r-ea-d."),
  verb("sich etwas anschauen; beobachten", "watch", "Am Ende tch."),
  verb("einschlafen", "fall asleep", "Zwei Wörter. Das zweite beginnt mit a und hat zwei e."),
  noun("Ort, Platz, Stelle", "place", "Mit c: pla-ce."),
  verb("essen", "eat", "Mit ea am Anfang."),
  noun("Kantine, (Schul-)Mensa", "canteen", "Mit c am Anfang und zwei e: can-teen.", ["cafeteria"]),
  noun("Turnhalle", "gym", "Nur drei Buchstaben, mit y."),
  word("zurück", "back", "Am Ende ck."),
  verb("gewinnen", "win", "Nur ein n."),
  noun("Gewinner/in, Sieger/in", "winner", "win + n + er: zwei n."),
  noun("Arbeitsheft", "workbook", "work + book, zusammengeschrieben."),
  noun("Seite", "page", "Mit g: pa-ge."),
  noun("Toilette", "toilet", "toi-let: nur ein t am Ende, kein e danach."),
  word("Hausaufgabe(n)", "homework", "homework hat keinen Plural"),
  word("Ich weiß (es) nicht.", ["I don't know.", "I do not know."], "know: Das k hört man nicht."),
  word(
    "Wir sind fertig.",
    ["We're finished.", "We are finished.", "We're done.", "We are done."],
    "Kurzform von We are am Anfang, am Ende -ed.",
  ),
  word(
    "Was haben wir als Hausaufgabe auf?",
    ["What's for homework?", "What is for homework?"],
    "Kurzform von What is, dann for.",
  ),
  word("Auf welcher Seite sind wir?", ["What page are we on?", "Which page are we on?"], "Das on steht ganz am Ende."),
  word("auf Englisch", "in English", "Mit in, und English immer groß."),
];
/* The last words of the unit, printed at the top of the next word list, with the example sentences beside them.
   test/fixtures/en-w1-vocabulary.json is the list to check against. */
const lastWords = [
  word("hinunter, herunter, nach unten", ["down", "downwards"], "Vier Buchstaben, mit ow."),
  word("vielleicht", ["maybe", "perhaps"], "Ein Wort. Vorn steckt ein Monat drin."),
  word("sein Name, ihr Name (bei einem Tier)", "its name", "Zwei Wörter. Das erste hat hier keinen Apostroph."),
  verb("springen", "jump", "Vorn ein j, in der Mitte ein u."),
  word("auf das Boot (hinauf)", ["onto the boat", "on to the boat"], "Drei Wörter. Das erste hat vier Buchstaben."),
  noun("Polizist/in", "police officer", "Zwei Wörter: das erste mit c, das zweite mit zwei f.", [
    "policeman",
    "a policeman",
    "policewoman",
    "a policewoman",
  ]),
  verb("glücklich aussehen", "look happy", "Zwei Wörter: das erste mit zwei o, das zweite mit zwei p."),
  word("besorgt, beunruhigt", "worried", "Mit zwei r, am Ende -ied."),
  word("Haar, Haare", "hair", "Mit ai. Kein s am Ende."),
  word("Kleidung, Kleidungsstücke", "clothes", "Mit th und am Ende -es. Immer Mehrzahl."),
  word("Jeans", ["jeans", "a pair of jeans"], "Wie im Deutschen, aber klein. Immer Mehrzahl."),
  word("warum?", "why?", "Mit wh am Anfang, am Ende y."),
  word("nie, niemals", "never", "Das Gegenteil von always. Es beginnt mit n."),
  word(
    "in Schwierigkeiten sein, Ärger kriegen",
    [
      "be in trouble",
      "to be in trouble",
      "get in trouble",
      "to get in trouble",
      "get into trouble",
      "to get into trouble",
    ],
    "Drei Wörter. Das letzte mit ou und zwei b.",
  ),
  noun("Geschichte, Erzählung", "story", "Am Ende y."),
  V("Wie heißt die Mehrzahl?", "one story – two ___", "stories", "Aus y wird ie, dann s."),
  word(
    "es zeigt, dass …",
    ["it shows that", "it shows that …", "it shows that ..."],
    "Drei Wörter. Das Verb bekommt ein s.",
  ),
];
/* [sentence, word, German, tip]. The sentences are quoted word for word. */
const lastSentences = [
  [`This is my rabbit. ___ name is ${N.rabbit}.`, "Its", "sein", "Drei Buchstaben, ohne Apostroph."],
  ["Can you ___ onto your desk?", "jump", "springen", "Vorn ein j, in der Mitte ein u."],
  ["Can you jump ___ your desk?", "onto", "auf (hinauf)", "Vier Buchstaben, vorn und hinten ein o."],
  [`___, ${N.newBoy}. There's a seagull.`, "Look", "Schau mal", "Mit zwei o."],
  ["___ at the pictures.", "Look", "Sieh an", "Mit zwei o."],
  ["Your school uniform ___ great.", "looks", "sieht aus", "Mit zwei o. Bei he, she, it kommt ein s dazu."],
  ["Your ___ is too long.", "hair", "Haare", "Mit ai. Kein s am Ende."],
  ["All her ___ are red.", "clothes", "Kleidung", "Mit th und am Ende -es."],
  ["My ___ are blue. They're new.", "jeans", "Jeans", "Wie im Deutschen, aber klein."],
  [`${N.girl} is sad. – ___? – ${N.friend} goes to a different school.`, "Why", "Warum", "Mit wh am Anfang."],
  ["My brother ___ feeds our dog. I always feed it.", "never", "nie", "Das Gegenteil von always."],
].map(([q, ans, de, tip]) => V(`${WORD_GAP} „${de}“`, q, ans, tip));
const SUBJECT = "Schreibe das Fach auf Englisch.",
  IN_GERMAN = "Was ist das auf Deutsch?",
  UMBRELLA = "Welches Wort passt für alle? Schreibe es.",
  ODD = "Which word is wrong in the group? Schreibe es.";
const OPPOSITE = "Schreibe das Gegenteil.",
  PARTNER = "Schreibe das Wort, das dazu passt.",
  GO_ON = "Wie geht es weiter?",
  WHICH_DAY = "Welcher Tag ist es?",
  WHICH_MONTH = "Welcher Monat ist es?";
const YOU_SAY = "Was sagst du?",
  MEANING = "Was heißt das?";
/* Also the pool for the exam section B Words */
const schoolWords = [
  {
    n: 1,
    items: [
      /* school subjects */ V(SUBJECT, "Geografie (Erdkunde)", ["Geography", "geography"], "Am Ende -phy: mit ph."),
      V(SUBJECT, "Naturwissenschaften", ["Science", "science"], "sci-ence: erst sc, dann i-e-n-c-e."),
      V(SUBJECT, "Geschichte", ["History", "history"], "Am Ende y."),
      V(SUBJECT, "Mathe", ["Maths", "maths", "Mathematics", "mathematics"], "Mit th und s."),
      V(SUBJECT, "Kunst", ["Art", "art"], "Nur drei Buchstaben."),
      V(
        SUBJECT,
        "Sport",
        ["PE", "P.E.", "Physical Education", "physical education"],
        "Eine Abkürzung mit zwei Buchstaben.",
      ),
      V(SUBJECT, "Musik", ["Music", "music"], "Mit c am Ende."),
      V(
        SUBJECT,
        "Informatik (Computer)",
        ["ICT", "IT", "Computing", "computing", "Computer Science", "computer science"],
        "Eine Abkürzung mit drei Buchstaben.",
      ),
      V(SUBJECT, "Französisch", "French", "Sprachen immer groß."),
      V(SUBJECT, "Deutsch", "German", "Sprachen immer groß."),
      V(
        SUBJECT,
        "Werken und Technik",
        ["Design and Technology", "design and technology", "Design & Technology", "DT", "D&T"],
        "Drei Wörter mit and in der Mitte: … and Tech-no-lo-gy.",
      ),
      C(IN_GERMAN, "PE", ["Sport", "Kunst", "Informatik"], { rule: "PE → Sport" }),
      C(IN_GERMAN, "Geography", ["Erdkunde", "Geschichte", "Naturwissenschaften"], { rule: "Geography → Erdkunde" }),
      C(IN_GERMAN, "History", ["Geschichte", "Erdkunde", "Religion"], { rule: "History → Geschichte" }),
    ],
  },
  {
    n: 1,
    items: [
      /* umbrella terms and odd one out */
      V(UMBRELLA, "Monday, Friday and Sunday are ___.", ["days", "days of the week"], "Tage"),
      V(UMBRELLA, "May, June and October are ___.", ["months", "months of the year"], "Monate · am Ende -ths"),
      V(UMBRELLA, "Maths, Art and History are school ___.", "subjects", "Schulfächer · mit j und ct"),
      V(UMBRELLA, "Black, grey and dark blue are ___.", ["colours", "colors"], "Farben · mit our"),
      V(UMBRELLA, "A rabbit, a dog and a giraffe are ___.", "animals", "Tiere"),
      V(UMBRELLA, "Thirteen, thirty and a hundred are ___.", "numbers", "Zahlen"),
      V(UMBRELLA, "Sister, brother, mum and dad are your ___.", ["family", "relatives"], "Familie · am Ende y"),
      V(UMBRELLA, "The library, the canteen and the gym are rooms in a ___.", "school", "Schule · s-c-h, dann zwei o"),
      V(UMBRELLA, "Trainers are ___.", "shoes", "Schuhe · mit sh"),
      V(ODD, "Monday – Tuesday – March – Friday", "March", "Ein Monat steht zwischen den Tagen."),
      V(ODD, "Maths – Science – Sunday – Art", "Sunday", "Ein Tag steht zwischen den Fächern."),
      V(ODD, "June – July – Thursday – May", "Thursday", "Ein Tag steht zwischen den Monaten."),
      V(ODD, "library – canteen – trainers – gym", "trainers", "Drei sind Räume, eins sind Schuhe."),
      V(ODD, "first – second – three – fourth", "three", "Drei sind Ordnungszahlen."),
      V(ODD, "happy – sad – grey – angry", "grey", "Drei sind Gefühle, eins ist eine Farbe."),
      V(ODD, "sister – brother – teacher – mum", "teacher", "Drei gehören zur Familie, eins zur Schule."),
    ],
  },
  {
    n: 1,
    items: [
      /* opposites and pairs */ V(OPPOSITE, "old ↔ ___", ["new", "young"], "alt ↔ neu"),
      V(OPPOSITE, "long ↔ ___", "short", "lang ↔ kurz · mit sh"),
      V(OPPOSITE, "right ↔ ___", ["wrong", "left"], "richtig ↔ falsch · Das w am Anfang hört man nicht."),
      V(OPPOSITE, "with ↔ ___", "without", "mit ↔ ohne · with bleibt vorn stehen."),
      V(PARTNER, "ask ↔ ___", ["answer", "reply"], "fragen ↔ antworten · Das w hört man nicht."),
      V(OPPOSITE, "catch ↔ ___", "throw", "fangen ↔ werfen · am Ende ow"),
      V(OPPOSITE, "here ↔ ___", "there", "hier ↔ dort · here mit t davor"),
      V(OPPOSITE, "Hello! ↔ ___", ["Bye!", "Goodbye!", "Good-bye!", "Bye-bye!"], "Hallo! ↔ Tschüs! · mit y und e"),
      V(PARTNER, "sister ↔ ___", "brother", "Schwester ↔ Bruder · mit th"),
      V(OPPOSITE, "My pencil isn't long. It's ___.", "short", "lang ↔ kurz · mit sh"),
      V(
        OPPOSITE,
        "The answer isn't right. It's ___.",
        ["wrong", "false", "incorrect"],
        "richtig ↔ falsch · Das w am Anfang hört man nicht.",
      ),
      V(OPPOSITE, "My trainers aren't old. They're ___.", ["new", "brand new"], "alt ↔ neu"),
    ],
  },
  {
    n: 1,
    items: [
      /* days and months in order */ V(GO_ON, "Monday, Tuesday, ___", "Wednesday", "Tage immer groß · Wed-nes-day"),
      V(GO_ON, "March, April, ___", "May", "Monate immer groß"),
      V(WHICH_DAY, "The day after Thursday is ___.", "Friday", DAY),
      V(WHICH_DAY, "The day before Tuesday is ___.", "Monday", DAY),
      V(WHICH_MONTH, "The first month is ___.", "January", "Monate immer groß · Jan-u-ary"),
      V(WHICH_MONTH, "The month after January is ___.", "February", "Feb-ru-ary · Monate immer groß"),
      V(WHICH_MONTH, "The third month is ___.", "March", "Monate immer groß · am Ende ch"),
      V(WHICH_MONTH, "The second month is ___.", "February", "Feb-ru-ary · Monate immer groß"),
      V(GO_ON, "Friday, Saturday, ___", "Sunday", DAY),
      V(WHICH_MONTH, "The twelfth month is ___.", "December", "Monate immer groß · mit c"),
      V(GO_ON, "September, October, ___", "November", "Monate immer groß"),
      V("Welcher Monat fehlt?", "June, ___, August", "July", "Monate immer groß · am Ende y"),
      V("Welcher Tag fehlt?", "Wednesday, ___, Friday", "Thursday", "Tage immer groß · Thurs-day"),
      V(
        WHICH_DAY,
        "The first day of the school week is ___.",
        "Monday",
        "Schulwoche: fünf Tage, am Ende steht Friday.",
      ),
    ],
  },
  {
    n: 1,
    items: [
      /* classroom English */
      C(
        YOU_SAY,
        "Du kommst zu spät in die Klasse.",
        ["Sorry, I'm late.", "Sorry, I don't know.", "Hurry up, please."],
        { rule: "zu spät → Sorry, I'm late." },
      ),
      C(YOU_SAY, "Du weißt die Antwort nicht.", ["Sorry, I don't know.", "Sorry, I'm late.", "What page are we on?"], {
        rule: "weiß nicht → Sorry, I don't know.",
      }),
      C(
        YOU_SAY,
        "Du musst zur Toilette.",
        ["Can I go to the toilet, please?", "Can you go to the toilet, please?", "Can I open the window?"],
        { rule: "Du fragst für dich: Can I …?" },
      ),
      C(
        YOU_SAY,
        "Du willst wissen, was ihr aufhabt.",
        ["What's for homework?", "What page are we on?", "What time is it, please?"],
        { rule: "Hausaufgabe → What's for homework?" },
      ),
      C(
        YOU_SAY,
        "Du kennst das englische Wort für „Kleber“ nicht.",
        ["What's “Kleber” in English?", "Can you spell “Kleber”?", "What's “glue” in German?"],
        { rule: "What's … in English?" },
      ),
      C(
        YOU_SAY,
        "Du weißt nicht, auf welcher Seite ihr seid.",
        ["What page are we on?", "What's for homework?", "Where's the board?"],
        { rule: "Seite → What page are we on?" },
      ),
      C(
        YOU_SAY,
        "Du brauchst einen Anspitzer.",
        ["Can I have your sharpener?", "Can I open your sharpener?", "Can you spell “sharpener”?"],
        { rule: "etwas bekommen → Can I have …?" },
      ),
      C(
        YOU_SAY,
        "Es ist warm. Du möchtest das Fenster öffnen.",
        ["Can I open the window?", "Can I open the door?", "Can you spell “window”?"],
        { rule: "Fenster → window · Tür → door" },
      ),
      C(
        YOU_SAY,
        `Du weißt nicht, wie man „${N.town}“ schreibt.`,
        [`Can you spell “${N.town}”, please?`, `Can you help ${N.town}, please?`, `What's “${N.town}” in English?`],
        { rule: "buchstabieren → spell" },
      ),
      C(MEANING, `${N.teacher}: “Hurry up, please.”`, ["Beeil dich bitte.", "Steh bitte auf.", "Warte bitte."], {
        rule: "Hurry up → Beeil dich",
      }),
      C(
        MEANING,
        `${N.teacher}: “Look at the board, please.”`,
        ["Schau bitte an die Tafel.", "Geh bitte an die Tafel.", "Schau bitte ins Buch."],
        { rule: "look at → anschauen · board → Tafel" },
      ),
      C(MEANING, `${N.teacher}: “Come in, please.”`, ["Komm bitte herein.", "Geh bitte hinaus.", "Setz dich bitte."], {
        rule: "Come in → Komm herein",
      }),
      C(
        "Was sollst du tun?",
        `${N.teacher}: “Can you work with ${N.newBoy}?”`,
        [`mit ${N.newBoy} zusammenarbeiten`, `${N.newBoy}s Namen buchstabieren`, `auf ${N.newBoy} warten`],
        { rule: "work with → zusammenarbeiten mit" },
      ),
      C(
        "Was sollst du NICHT tun?",
        `${N.teacher}: “Don't talk to your friends in class.”`,
        ["im Unterricht mit Freunden reden", "im Unterricht zuhören", "Freunden helfen"],
        { rule: "Don't talk → nicht reden" },
      ),
    ],
  },
  { n: 2, items: vocabulary },
  { n: 2, items: lastWords },
  { n: 1, items: lastSentences },
];
const s9 = {
  id: "s9",
  ico: "abc",
  name: "Wortschatz",
  sub: "Wörter tippen und behalten",
  intro: "Hier wird getippt. Ein Wort, das du einmal richtig schreibst, sitzt besser als zehn, die du nur liest.",
  groups: [{ n: 2, items: spelling }, { n: 2, items: spellingMore }, ...schoolWords],
};

/* ================= Who is who (island s10) ================= */
/* Everything the quiz asks is written here and shown above every question. Nobody has to remember the characters. */
const PROFILES = {
  k: "read",
  title: "Steckbriefe",
  text: [
    `${N.girl} ${N.girlFamily} is eleven. She's from ${N.town}. She's at ${N.school} School. Her best friend is ${N.friend}.`,
    `${N.friend} ${N.friendFamily} is eleven too. She is at ${N.otherSchool} School. The ${N.otherSchool} uniform is black.`,
    `${N.newBoy} ${N.newFamily} is new. He is from London. His mum and dad are in the navy. ${N.sister} is his little sister. ${N.newBoy} says: “Girls can't swim like boys.”`,
    `${N.late} ${N.lateFamily} is twelve. He's late for ${N.teacher}'s lesson. His shoes are trainers. They aren't school shoes. His dad is in ${N.farCity}.`,
    `${N.teacher} is the class teacher of ${N.form}.`,
    `${N.pet} is at home in the school library.`,
  ].join("\n"),
};
const who = (q, opts, rule) => C("Quiz", q, opts, { scene: PROFILES, rule });
/* [sentence, answer, tip] */
const wordGaps = [
  ["Mum: Don't be ___ on your first day at school!", "late", "zu spät"],
  [`${N.teacher}: Can you ___ 'cupboard', please?`, "spell", "buchstabieren · zwei l"],
  [`${N.girl}: When's French? – ${N.newBoy}: Look at your ___.`, "timetable", "Stundenplan · ein Wort: time + …"],
  [`${N.late}: I don't like school shoes. I like my old ___!`, "trainers", "Turnschuhe · mit ai"],
  [`${N.newBoy}: Hurry up, ${N.late}. We can't ___ for you.`, "wait", "warten · mit ai"],
  [`${N.girl} and ${N.friend}: We're best ___.`, "friends", "Freunde · i vor e"],
  [`${N.newBoy}: My ___ is in September.`, "birthday", "Geburtstag · mit th"],
  [`${N.girl}: The chairs in the ___ are red and yellow.`, "canteen", "Kantine, (Schul-)Mensa · zwei e"],
  [`${N.friend}: Let's ___ in the ${N.shops} at 4:30.`, "meet", "sich treffen · zwei e"],
  [
    `${N.teacher}: Don't write in your student's book. Write in your ___, please.`,
    "exercise book",
    "Heft · zwei Wörter",
  ],
];
/* [sentence, options, rule, is a short form]. The short forms come back in the daily mix, typed. */
const beGaps = [
  ["This ___ a photo of my new school.", ["is", "are", "am"], "This → is"],
  ["It ___ cool, big too.", ["'s", "'re", "'m"], "It → 's", 1],
  ["There ___ 1,600 students!", ["are", "is", "am"], "1,600 students = Mehrzahl → There are"],
  ["My classmates ___ OK.", ["are", "is", "am"], "My classmates = they → are"],
  ["I like our class teacher. She ___ nice.", ["'s", "'re", "'m"], "She → 's", 1],
  [`${N.newBoy} ___ a new friend.`, ["is", "are", "am"], `${N.newBoy} = he → is`],
  [`He ___ from ${N.town}. He's from London.`, ["isn't", "is", "aren't"], `${N.newBoy} ist aus London → isn't`, 1],
  [`${N.newBoy} isn't from ${N.town}. He ___ from London.`, ["'s", "'re", "'m"], "He → 's", 1],
  [`There ___ a nice girl too, ${N.girl}.`, ["'s", "'re", "'m"], "a nice girl = Einzahl → There's", 1],
  ["I ___ at home now.", ["'m", "'s", "'re"], "I → 'm", 1],
  [
    `My friends ___ here. They're in the ${N.shops}.`,
    ["aren't", "are", "isn't"],
    `Sie sind in the ${N.shops}, also nicht hier → aren't`,
    1,
  ],
  [`They ___ in the ${N.shops}.`, ["'re", "'s", "'m"], "They → 're", 1],
  ["___ you happy at your new school?", ["Are", "Is", "Am"], "Frage: Are you …?"],
  ["The answer ___: Yes, I am!", ["is", "are", "am"], "The answer = it → is"],
  ["Are you happy? – Yes, I ___!", ["am", "'m", "are"], "In Kurzantworten mit Yes keine Kurzform: Yes, I am."],
];
const s10 = {
  id: "s10",
  ico: "lens",
  name: "Wer ist wer?",
  sub: "Personen, Wörter, Pronomen, be",
  intro: "Lies die Steckbriefe. Alles, was du wissen musst, steht dort.",
  groups: [
    {
      n: 4,
      items: [
        who("Who is from London?", [N.newBoy, N.late, N.friend], "He is from London."),
        who(`Who is ${N.girl}'s best friend?`, [N.friend, N.sister, N.teacher], `Her best friend is ${N.friend}.`),
        who(
          `Who is late for ${N.teacher}'s lesson?`,
          [N.late, N.newBoy, N.girl],
          `He's late for ${N.teacher}'s lesson.`,
        ),
        who(
          `Where is ${N.late}'s dad?`,
          [`in ${N.farCity}`, "in London", `in ${N.town}`],
          `His dad is in ${N.farCity}.`,
        ),
        who(
          `${N.friend} is at …`,
          [`${N.otherSchool} School`, `${N.school} School`, "a school in London"],
          `She is at ${N.otherSchool} School.`,
        ),
        who(
          `Who is the class teacher of ${N.form}?`,
          [N.teacher, `${N.girl} ${N.girlFamily}`, `${N.late} ${N.lateFamily}`],
          `${N.teacher} is the class teacher of ${N.form}.`,
        ),
        who(
          `Who is ${N.sister}?`,
          [`${N.newBoy}'s little sister`, `${N.girl}'s sister`, `${N.friend}'s friend`],
          `${N.sister} is his little sister.`,
        ),
        who(
          `The ${N.otherSchool} uniform is …`,
          ["black", "dark blue and grey", "red"],
          `The ${N.otherSchool} uniform is black.`,
        ),
        who(
          `${N.newBoy}'s mum and dad are …`,
          ["in the navy", "teachers", `in ${N.farCity}`],
          "His mum and dad are in the navy.",
        ),
        who(
          `What is wrong with ${N.late}'s shoes?`,
          ["They're trainers.", "They're black.", "They're new."],
          "His shoes are trainers. They aren't school shoes.",
        ),
        who(
          "Who says: “Girls can't swim like boys”?",
          [N.newBoy, N.late, N.friend],
          `${N.newBoy} says: “Girls can't swim like boys.”`,
        ),
        who(
          "Who is at home in the school library?",
          [N.pet, N.seal, N.sister],
          `${N.pet} is at home in the school library.`,
        ),
      ],
    },
    { n: 3, items: wordGaps.map((x) => V(WORD_GAP, x[0], x[1], x[2])) },
    {
      n: 2,
      items: [
        pronoun(`${N.school} is our new school. ___'s big.`, "It", ["He", "They"], "school = Gegenstand → it"),
        pronoun(
          `${N.girl} is at ${N.school}. ___'s in Year 7.`,
          "She",
          ["He", "It"],
          `${N.girl} = weibliche Person → she`,
        ),
        pronoun(
          `${N.girl} and ${N.newBoy} like their new classmates. ___'re nice.`,
          "They",
          ["He", "It"],
          "classmates = mehrere Personen → they",
        ),
        pronoun(
          `${N.brother} is ${N.friend}'s brother. ___'s in Year 9.`,
          "He",
          ["It", "They"],
          `${N.brother} = männliche Person → he`,
        ),
        pronoun(
          "The students like their new timetable. ___'s OK.",
          "It",
          ["They", "He"],
          "timetable = Gegenstand → it",
        ),
        pronoun(
          "They like their new English books too. ___'re cool.",
          "They",
          ["It", "She"],
          "books = mehrere Gegenstände → they",
        ),
        pronoun(
          `${N.teacher} is our teacher. ___'s nice.`,
          "She",
          ["He", "It"],
          `${N.teacher} = weibliche Person → she`,
        ),
        pronoun(
          `${N.newBoy} and ${N.late} are in ${N.form}. ___'re friends.`,
          "They",
          ["He", "It"],
          "mehrere Personen → they",
        ),
        pronoun(`${N.friend} and I are friends. ___'re eleven.`, "We", ["They", "I"], `${N.friend} and I → we`),
        pronoun(`My name is ${N.pupil}. ___'m twelve.`, "I", ["He", "We"], "von mir selbst → I"),
        pronoun(`Hurry up, ${N.late}. ___'re late!`, "You", ["He", "I"], `Ich spreche mit ${N.late} → you`),
      ],
    },
    { n: 2, items: beGaps.map((x) => C("Was fehlt?", x[0], x[1], { rule: x[2] })) },
  ],
};

/* ================= Listening (island s11) and writing (s12) ================= */
const s11 = {
  id: "s11",
  ico: "ear",
  name: "Hör genau hin",
  sub: "Zahlen, Buchstaben, Uhrzeit",
  intro: "Ohren auf. Du kannst alles noch einmal hören, so oft du willst.",
  groups: [
    {
      n: 2,
      rule: "-teen: lang und hinten betont · -ty: kurz",
      items: [
        hear("thirteen", ["13", "30"]),
        hear("thirty", ["30", "13"]),
        hear("fourteen", ["14", "40"]),
        hear("forty", ["40", "14"]),
        hear("fifteen", ["15", "50"]),
        hear("fifty", ["50", "15"]),
        hear("sixteen", ["16", "60"]),
        hear("seventy", ["70", "17"]),
        hear("eighteen", ["18", "80"]),
        hear("ninety", ["90", "19"]),
      ],
    },
    {
      n: 2,
      items: [
        hear("The letter E.", ["E", "A", "I"], "E klingt wie ein deutsches i · A klingt wie ej · I klingt wie ai"),
        hear("The letter A.", ["A", "E", "R"], "A klingt wie ej · E klingt wie i · R klingt wie ar"),
        hear("The letter I.", ["I", "E", "Y"], "I klingt wie ai · Y klingt wie wai"),
        hear("The letter G.", ["G", "J", "D"], "G klingt wie dschi · J klingt wie dschej"),
        hear("The letter J.", ["J", "G", "Y"], "J klingt wie dschej · G klingt wie dschi"),
        hear("The letter R.", ["R", "A", "E"], "R klingt wie ar · A klingt wie ej"),
        hear("The letter Y.", ["Y", "I", "U"], "Y klingt wie wai · U klingt wie ju"),
        hear("The letter W.", ["W", "V", "U"], "W = double-u · V klingt wie wi"),
      ],
    },
    {
      n: 1,
      items: [
        clockHear(1, 45),
        clockHear(2, 15),
        clockHear(2, 30),
        clockHear(11, 50),
        clockHear(7, 20),
        clockHear(9, 45),
        clockHear(4, 10),
      ],
    },
    {
      n: 1,
      rule: "Buchstabe für Buchstabe mitschreiben.",
      items: [
        hearName(N.teacherFamily, "A klingt wie ej, R klingt wie ar."),
        hearName(N.friendFamily, "A klingt wie ej, R wie ar, O wie ou."),
        hearName(N.girl, "E klingt wie ein deutsches i, O wie ou. Z klingt wie sed."),
        hearName(N.lateFamily, "G klingt wie dschi, A wie ej, R wie ar, E wie i."),
        hearName(N.girlFamily, "A klingt wie ej, R wie ar, W ist double-u."),
        hearName(N.friend, "R klingt wie ar, I wie ai, Y wie wai, A wie ej."),
        hearName(N.spelled, "J klingt wie dschej, A wie ej, E wie i."),
        hearName(N.girl2, "I klingt wie ai, A wie ej."),
        hearName(N.streetName, "Zweimal E: E klingt wie ein deutsches i."),
      ],
    },
    {
      n: 1,
      rule: "Telefonnummern: Ziffer für Ziffer.",
      items: [
        hearNumber("843916", "843961", "843816"),
        hearNumber("507213", "570213", "507218"),
        hearNumber("661902", "616902", "661903"),
        hearNumber("240533", "245033", "240535"),
        hearNumber("314089", "341089", "314098"),
      ],
    },
    {
      n: 1,
      rule: "Achte auf die Schlüsselwörter.",
      items: [
        hearPlace(
          "Come in, please. Open your books and look at the board.",
          "in the classroom",
          "books, board → classroom",
        ),
        hearPlace(`Good morning, ${N.form}. I'm your class teacher.`, "in the classroom", "class teacher → classroom"),
        hearPlace(
          "Hello. Can I have two apples, please? – Yes. – Thank you. Bye!",
          "in a shop",
          "Can I have two apples → shop",
        ),
        hearPlace(
          `Look, ${N.sister}! Yoghurt and apples. – Don't touch the yoghurt, ${N.sister}!`,
          "in a shop",
          "yoghurt, apples → shop",
        ),
        hearPlace(
          `Catch the ball, ${N.boy2}! Throw it to me! This is a cool PE lesson.`,
          "in the gym",
          "ball, PE → gym",
        ),
        hearPlace(
          `Mum, I'm back from school! – Hello, ${N.pupil}. Your sister is in her room.`,
          "at home",
          "Mum, her room → at home",
        ),
      ],
    },
    {
      n: 2,
      items: [
        hearCheck(
          `It's ${N.guest}'s thirteenth birthday on Saturday.`,
          `${N.guest} is 13 on Saturday.`,
          "right",
          "thirteenth = 13th · thirtieth = 30th",
        ),
        hearCheck(
          "The party is on the thirtieth of October.",
          "The party is on 13th October.",
          "wrong",
          "thirtieth = 30th · thirteenth = 13th",
        ),
        hearCheck(
          `${N.guest}'s house number is forty.`,
          "The house number is 14.",
          "wrong",
          "forty = 40 · fourteen = 14",
        ),
        hearCheck("My house number is fourteen.", "The house number is 14.", "right", "fourteen = 14 · forty = 40"),
        hearCheck(
          "The telephone number is two, four, five, oh, three, three.",
          "The number is 245033.",
          "right",
          "oh = 0 · Ziffer für Ziffer · double three = 33",
        ),
        hearCheck(
          "The telephone number is seven, one, oh, four, eight, nine.",
          "The number is 701489.",
          "wrong",
          "oh = 0 · seven, one, oh = 710",
        ),
        hearCheck("The bus is at four fifteen.", "The bus is at 4:50.", "wrong", "fifteen = 15 · fifty = 50"),
        hearCheck("There's a bus at three thirty-five.", "The bus is at 3:35.", "right", "three thirty-five = 3:35"),
        hearCheck(
          `The street is ${N.street}. ${letters(N.streetName)}.`,
          "The street is R I I D Street.",
          "wrong",
          "E klingt wie i · I klingt wie ai",
        ),
        hearCheck(
          `${N.pupil} can't go to the party. His football training is on Saturday.`,
          `${N.pupil} can go to the party.`,
          "wrong",
          "can't = kann nicht",
        ),
        hearCheck(
          `${N.girl2}'s friends can go to the party too.`,
          `${N.girl2}'s friends can't go to the party.`,
          "wrong",
          "can = kann · can't = kann nicht",
        ),
      ],
    },
    {
      n: 1,
      rule: "Erst die Stunde, dann die Minuten · three thirty-five = 3:35",
      items: [
        hear("The bus is at three thirty-five.", ["3:35", "3:25", "5:33"]),
        hear("The lesson is at ten fifteen.", ["10:15", "10:50", "5:10"]),
        hear("The film is at four thirty.", ["4:30", "4:13", "3:40"]),
        hear("The party is at six forty-five.", ["6:45", "6:54", "5:46"]),
        hear("Let's meet at two fifty.", ["2:50", "2:15", "5:02"]),
      ],
    },
  ],
};

/* Writing island: no tasks, the app opens the text field described in write (see writing below). */
const s12 = {
  id: "s12",
  ico: "pencil",
  name: "Write about yourself",
  sub: "Fünf Sätze über dich",
  intro: "Jetzt du. Fünf Sätze reichen, aber sie müssen sitzen.",
  groups: [],
};

/* ================= Mixed sentences (daily mix and exam part C) ================= */
/* tag is the topic, see TAGS. Vocabulary in here is type v as well. */
const TAGS = {
  word: "Wörter im Satz",
  shortf: "Kurzformen",
  pron: "Personalpronomen",
  be: "am · is · are",
  neg: "Verneinung",
  short: "Kurzantworten",
  question: "Fragen",
  imp: "Befehle",
  there: "there is / are",
  can: "can / can't",
  aan: "a oder an",
  prep: "in · on · at",
  time: "Uhrzeit",
  date: "Datum",
};
/* In short-form gaps "'s not" is as right as "isn't". */
const SHORT_FORM = "Finish with the short form. (Kurzform)";
const alsoNot = (x) => (x === "isn't" ? [x, "'s not"] : x === "aren't" ? [x, "'re not"] : x);
const mix = [
  /* am · is · are */
  T("am, is oder are?", `${N.friend} and her brother ___ from ${N.town}.`, ["are"], {
    rule: `${N.friend} and her brother = they → are`,
    tag: "be",
  }),
  T("am, is oder are?", `My name ___ ${N.pupil}.`, ["is"], { rule: "my name = it → is", tag: "be" }),
  T("am, is oder are?", `${N.girl}'s sister ___ in Year 9.`, ["is"], {
    rule: `${N.girl}'s sister = she → is`,
    tag: "be",
  }),
  T("am, is oder are?", `${N.newBoy} and I ___ in ${N.form}.`, ["are"], {
    rule: `${N.newBoy} and I = we → are`,
    tag: "be",
  }),
  T("am, is oder are?", "The school shoes ___ black.", ["are"], { rule: "shoes = they → are", tag: "be" }),
  T("am, is oder are?", "I ___ eleven years old.", ["am"], { rule: "I → am", tag: "be" }),
  T("am, is oder are?", `${N.late}'s trainers ___ old.`, ["are"], { rule: "trainers = they → are", tag: "be" }),
  /* Verneinung */
  T("Setze die verneinte Form von be ein.", `${N.newBoy} ___ from ${N.town}. He's from London.`, ["isn't", "is not"], {
    rule: `${N.newBoy} = he → isn't`,
    tag: "neg",
  }),
  T(
    "Setze die verneinte Form von be ein.",
    `${N.girl} and ${N.friend} ___ sisters. They're friends.`,
    ["aren't", "are not"],
    { rule: `${N.girl} and ${N.friend} = they → aren't`, tag: "neg" },
  ),
  T("Verneint: Was fehlt am Satzanfang?", "___ twelve. I'm eleven.", ["I'm not", "I am not"], {
    rule: "Bei I: I'm not",
    tag: "neg",
  }),
  T("Setze die verneinte Form von be ein.", "Trainers ___ school shoes.", ["aren't", "are not"], {
    rule: "trainers = they → aren't",
    tag: "neg",
  }),
  T("Setze die verneinte Form von be ein.", `${N.teacher} ___ a student. She's a teacher.`, ["isn't", "is not"], {
    rule: `${N.teacher} = she → isn't`,
    tag: "neg",
  }),
  T("Setze die verneinte Form von be ein.", "We ___ in Year 7. We're in Year 5.", ["aren't", "are not", "'re not"], {
    rule: "we → aren't",
    tag: "neg",
  }),
  /* Kurzantworten als ganzer Satz */
  T("Kurzantwort als ganzer Satz: ja", `Is ${N.friend} at ${N.otherSchool} School?`, ["Yes, she is."], {
    rule: `Is ${N.friend} …? → Yes, she is.`,
    tag: "short",
  }),
  T("Kurzantwort als ganzer Satz: ja", `Are ${N.girl} and ${N.newBoy} in ${N.form}?`, ["Yes, they are."], {
    rule: `Are ${N.girl} and ${N.newBoy} …? → Yes, they are.`,
    tag: "short",
  }),
  T("Kurzantwort als ganzer Satz: nein", `Is ${N.late} eleven?`, ["No, he isn't.", "No, he is not.", "No, he's not."], {
    rule: `Is ${N.late} …? → No, he isn't.`,
    tag: "short",
  }),
  T("Kurzantwort als ganzer Satz: nein", "Are you a teacher?", ["No, I'm not.", "No, I am not."], {
    rule: "Are you …? → No, I'm not.",
    tag: "short",
  }),
  T("Kurzantwort als ganzer Satz: ja", `Is ${N.town} in England?`, ["Yes, it is."], {
    rule: `${N.town} = it → Yes, it is.`,
    tag: "short",
  }),
  T(
    "Kurzantwort als ganzer Satz: nein",
    `Are ${N.newBoy} and ${N.late} girls?`,
    ["No, they aren't.", "No, they are not.", "No, they're not."],
    { rule: `${N.newBoy} and ${N.late} = they → No, they aren't.`, tag: "short" },
  ),
  /* a · an */
  T("a oder an?", "This is ___ old map.", ["an"], { rule: "old: Vokal-Klang → an", tag: "aan" }),
  T("a oder an?", `There's ___ new student in ${N.form}.`, ["a"], { rule: "new: kein Vokal-Klang → a", tag: "aan" }),
  T("a oder an?", "Is there ___ orange in your lunchbox?", ["an"], { rule: "orange: Vokal-Klang → an", tag: "aan" }),
  T("a oder an?", "Look! It's ___ angry crocodile.", ["an"], {
    rule: "Es zählt das Wort direkt dahinter: angry → an",
    tag: "aan",
  }),
  T("a oder an?", `${N.friend} is at ___ school with a black uniform.`, ["a"], {
    rule: "school: kein Vokal-Klang → a",
    tag: "aan",
  }),
  T("a oder an?", `${N.newBoy} is in ___ uniform.`, ["a"], { rule: "uniform klingt wie „ju-“ → a", tag: "aan" }),
  /* there is · there are */
  T("There is oder There are?", `___ a library at ${N.school} School.`, ["There is", "There's"], {
    rule: "Nur eine → There is",
    tag: "there",
  }),
  T("There is oder There are?", "___ lots of students in the canteen.", ["There are"], {
    rule: "Mehrere → There are",
    tag: "there",
  }),
  T("Verneint: There isn't oder There aren't?", "___ a computer in the gym.", ["There isn't", "There is not"], {
    rule: "a computer = einer → There isn't",
    tag: "there",
  }),
  T("Verneint: There isn't oder There aren't?", "___ any maps in the canteen.", ["There aren't", "There are not"], {
    rule: "any maps = mehrere → There aren't",
    tag: "there",
  }),
  T("Frage: Is there oder Are there?", "___ a canteen at your school? – Yes, there is.", ["Is there"], {
    rule: "Frage: umdrehen → Is there …?",
    tag: "there",
  }),
  T("Frage: Is there oder Are there?", "___ any computers in the library? – No, there aren't.", ["Are there"], {
    rule: "Frage: umdrehen → Are there …?",
    tag: "there",
  }),
  T("is oder are?", "In my classroom there ___ twenty-five students.", ["are"], {
    rule: "twenty-five students → there are",
    tag: "there",
  }),
  T("is oder are?", "In my bag there ___ an exercise book.", ["is"], {
    rule: "an exercise book = eins → there is",
    tag: "there",
  }),
  /* can · can't */
  B(
    "Bringe die Wörter in die richtige Reihenfolge.",
    "Ich kann meinen Namen buchstabieren.",
    "I|can|spell|my name",
    "can't|spells",
    { rule: "Das Verb steht direkt hinter can oder can't", tag: "can" },
  ),
  B(
    "Bringe die Wörter in die richtige Reihenfolge.",
    `${N.sister} kann die Tür nicht öffnen.`,
    `${N.sister}|can't|open|the door`,
    "can|opens",
    { rule: "nicht können → can't + Verb", tag: "can" },
  ),
  B("Bringe die Wörter in die richtige Reihenfolge.", "Kannst du mir helfen?", "can|you|help|me", "helps|can't", {
    end: "?",
    rule: "Frage: Can ganz vorn",
    tag: "can",
  }),
  B("Bringe die Wörter in die richtige Reihenfolge.", "Können Robben schwimmen?", "can|seals|swim", "swims|are", {
    end: "?",
    rule: "Frage: Can ganz vorn",
    tag: "can",
  }),
  B(
    "Bringe die Wörter in die richtige Reihenfolge.",
    "Wir können nicht nach Hause gehen.",
    "we|can't|go|home",
    "can|goes",
    { rule: "nicht können → can't + Verb", tag: "can" },
  ),
  T("can oder can't?", "Can you swim? – Yes, I ___.", ["can"], { rule: "Yes → can", tag: "can" }),
  T("can oder can't?", "Can a seal spell words? – No, it ___.", ["can't", "cannot"], {
    rule: "No → can't",
    tag: "can",
  }),
  /* Imperativ */
  T("Befehl: Schreibe das Wort am Satzanfang.", "___ your book, please. (open)", ["Open"], {
    rule: "Befehl: nur das Verb",
    tag: "imp",
  }),
  T("Verbot: Schreibe die fehlenden Wörter.", "___ in class! (not talk)", ["Don't talk", "Do not talk"], {
    rule: "Verbot: Don't + Verb",
    tag: "imp",
  }),
  T("Verbot: Schreibe die fehlenden Wörter.", "___ late for school! (not be)", ["Don't be", "Do not be"], {
    rule: "Verbot: Don't + be",
    tag: "imp",
  }),
  T("Befehl: Schreibe das Wort am Satzanfang.", "___ at the board, please. (look)", ["Look"], {
    rule: "Befehl: nur das Verb",
    tag: "imp",
  }),
  T("Verbot: Schreibe die fehlenden Wörter.", "___ your homework! (not forget)", ["Don't forget", "Do not forget"], {
    rule: "Verbot: Don't + Verb",
    tag: "imp",
  }),
  T("Verbot: Schreibe die fehlenden Wörter.", "___ trainers at school! (not wear)", ["Don't wear", "Do not wear"], {
    rule: "Verbot: Don't + Verb",
    tag: "imp",
  }),
  C("Was passt?", `Don't ___ late, ${N.newBoy}!`, ["be", "are", "is"], {
    rule: "nach Don't: Grundform → be",
    tag: "imp",
  }),
  /* in · on · at · to */
  T("in, on, at oder to?", "The Art lesson is ___ Tuesday.", ["on"], { rule: "on = Tag oder Datum", tag: "prep" }),
  T("in, on, at oder to?", "The lunch break is ___ 1:20.", ["at"], { rule: "at = Uhrzeit oder Adresse", tag: "prep" }),
  T("in, on, at oder to?", `${N.newBoy}'s birthday is ___ September.`, ["in"], {
    rule: "in = Monat oder Stadt",
    tag: "prep",
  }),
  T("in, on, at oder to?", `${N.late} and his mum are ___ 14 ${N.street}.`, ["at"], {
    rule: "at = Uhrzeit oder Adresse",
    tag: "prep",
  }),
  T("in, on, at oder to?", "Can I go ___ the toilet, please?", ["to"], { rule: "to = wohin?", tag: "prep" }),
  T("in, on, at oder to?", `${N.late}'s dad is ___ ${N.farCity}.`, ["in"], {
    rule: "in = Monat oder Stadt",
    tag: "prep",
  }),
  T("in, on, at oder to?", "The party is ___ 13th March.", ["on"], { rule: "on = Tag oder Datum", tag: "prep" }),
  T("in, on, at oder to?", `Welcome ___ ${N.school} School!`, ["to"], {
    rule: "Welcome to … · to = wohin?",
    tag: "prep",
  }),
  /* past · to bei Uhrzeiten */
  T("past oder to?", "2:15 = quarter ___ two", ["past"], { rule: "rechte Seite der Uhr → past", tag: "time" }),
  T("past oder to?", "2:45 = quarter ___ three", ["to"], { rule: "linke Seite der Uhr → to", tag: "time" }),
  T("past oder to?", "8:20 = twenty ___ eight", ["past"], { rule: "rechte Seite der Uhr → past", tag: "time" }),
  T("past oder to?", "5:55 = five ___ six", ["to"], { rule: "linke Seite der Uhr → to", tag: "time" }),
  T("past oder to?", "4:10 = ten ___ four", ["past"], { rule: "rechte Seite der Uhr → past", tag: "time" }),
  T("past oder to?", "11:40 = twenty ___ twelve", ["to"], { rule: "linke Seite der Uhr → to", tag: "time" }),
  T("Welche Stunde fehlt? Schreibe sie als Wort.", "1:30 = half past ___", ["one"], {
    rule: "half past: die Stunde, die gerade läuft",
    tag: "time",
  }),
  T("Welche Stunde fehlt? Schreibe sie als Wort.", "6:45 = quarter to ___", ["seven"], {
    rule: "to → die nächste Stunde",
    tag: "time",
  }),
  /* vocabulary in sentences */
  ...[
    ["Hurry up! Don't be ___ for school.", "late", "zu spät"],
    [`Can you ___ '${N.town}', please? – ${N.townSpelled}.`, "spell", "buchstabieren · zwei l"],
    ["Is Maths on Monday? Look at the ___.", "timetable", "Stundenplan · ein Wort: time + …"],
    ["Don't wear ___ at school. Wear black shoes.", "trainers", "Turnschuhe · mit ai"],
    ["Please ___ for me at the door.", "wait", "warten · mit ai"],
    [`${N.girl} is ${N.friend}'s best friend. They are best ___.`, "friends", "Freunde · i vor e"],
    ["My ___ is on the ninth of July.", "birthday", "Geburtstag · mit th"],
    ["We eat in the ___.", "canteen", "Kantine, (Schul-)Mensa · zwei e"],
    [`Hello, I'm ${N.girl}. – Nice to ___ you!`, "meet", "sich treffen, kennenlernen · zwei e"],
    ["Write the words in your ___.", "exercise book", "Heft · zwei Wörter"],
  ].map((x) => V(WORD_GAP, x[0], x[1], x[2], { tag: "word" })),
  /* short forms; strict: the long form does not count here */
  ...beGaps
    .filter((x) => x[3])
    .map((x) => T(SHORT_FORM, x[0], alsoNot(x[1][0]), { rule: x[2], tag: "shortf", strict: true })),
  ...[
    [`${N.girl} and ${N.friend} are best friends. They ___ eleven.`, "'re", "They → 're"],
    [`${N.friend}: ${N.girl} is at ${N.school} but I ___ at ${N.otherSchool}.`, "'m", "I → 'm"],
    [`${N.newBoy} is new in ${N.town}. He ___ from London.`, "'s", "He → 's"],
    [`${N.seal} is from ${N.town}. She ___ a grey seal.`, "'s", "She → 's"],
    ["The students are eleven. They ___ twelve.", "aren't", "verneint: are not → aren't"],
    [`${N.newBoy}: I ___ from here. I'm from London.`, "'m not", "Bei I: I'm not"],
    [`${N.late}'s dad is in ${N.farCity}. He ___ in ${N.town}.`, "isn't", "verneint: is not → isn't"],
    [`${N.girl}: We're at ${N.school}. We ___ at ${N.otherSchool}.`, "aren't", "verneint: are not → aren't"],
  ].map((x) => T(SHORT_FORM, x[0], alsoNot(x[1]), { rule: x[2], tag: "shortf", strict: true })),
  /* can, commands, there is, pronouns, time */
  ...[
    [`${N.seal} ___ her friends every day. (✓ see)`, "can see"],
    [`${N.girl2} ___ German. (✗ speak)`, "can't speak"],
    [`${N.pupil} ___ songs. (✗ sing)`, "can't sing"],
    [`${N.girl2} ___ 'technology'. (✓ spell)`, "can spell"],
    [`${N.boy2} ___ his pencil case. (✗ find)`, "can't find"],
  ].map((x) => T("can ✓ oder can't ✗ + Verb", x[0], x[1], { rule: R.can, tag: "can" })),
  ...[
    ["___ me your exercise books, please. (give)", "Give"],
    ["___ your English book on your desk, please. (put)", "Put"],
    ["___ your books. (forget)", "Don't forget"],
    ["___ late for your lessons. (be)", "Don't be"],
    ["___ to your friends in class. (talk)", "Don't talk"],
  ].map((x) => T("Befehlsform: mit oder ohne don't?", x[0], x[1], { rule: R.imp, tag: "imp" })),
  ...[
    ["any shops / street? → ___ in your street?", "Are there any shops", R.thq],
    ["canteen / school? → ___ at your school?", "Is there a canteen", R.thq],
    ["any computers / classroom? → ___ in your classroom?", "Are there any computers", R.thq],
    ["zoo / town? → ___ in your town?", "Is there a zoo", R.thq],
    ["Is there a canteen at your school? – No, ___.", ["there isn't", "there's not"], "Kurzantwort: No, there isn't."],
    ["Are there any shops in your street? – Yes, ___.", "there are", "Kurzantwort: Yes, there are."],
    ["Are there any computers in your classroom? – No, ___.", "there aren't", "Kurzantwort: No, there aren't."],
  ].map((x) => T("Is there a …? / Are there any …?", x[0], x[1], { rule: x[2], tag: "there", strict: true })),
  ...[
    [`${N.friend} and I are friends. ___ are eleven.`, "We", `${N.friend} and I → we`],
    [`My name is ${N.pupil}. ___ am twelve.`, "I", "von mir selbst → I · I immer groß"],
    [`${N.brother} is ${N.friend}'s brother. ___ is in Year 9.`, "He", "männliche Person → he"],
    ["The students like their new timetable. ___ is OK.", "It", "Gegenstand → it"],
    [`${N.girl} and ${N.newBoy} like their new classmates. ___ are nice.`, "They", "mehrere Personen → they"],
    [`${N.girl} is at ${N.school}. ___ is in Year 7.`, "She", "weibliche Person → she"],
  ].map((x) => T("Welches Personalpronomen fehlt?", x[0], x[1], { rule: x[2], tag: "pron" })),
  ...[
    ["2:15 – It's ___. (wie auf dem Handy: one forty-five)", "two fifteen"],
    ["10:45 – It's ___. (wie auf dem Handy: one forty-five)", "ten forty-five"],
    ["9:30 – It's ___. (wie auf dem Handy: one forty-five)", "nine thirty"],
  ].map((x) =>
    T("Schreibe die Uhrzeit in Worten.", x[0], x[1], { rule: "Erst die Stunde, dann die Minuten", tag: "time" }),
  ),
];

/* ================= Reading texts ================= */
const claim = (q, right, rule) =>
  C("Right or wrong?", q, right ? ["right", "wrong"] : ["wrong", "right"], { rule, topic: "Reading" });
const reading = [
  {
    title: "At school",
    text: `${N.late} is late. He is at ${N.school} School now.\n${N.late}: I'm ${N.late} ${N.lateFamily}.\nWoman: ${N.lateFamily}? Wait a minute … Yes, you're in class ${N.form}. That's room ${N.room}. Hurry up, you're late.\nWoman: Oh, and your shoes, ${N.late}. They're trainers. They aren't school shoes. Please don't forget: wear black shoes. That's the school uniform.`,
    items: [
      claim(`${N.late} is late.`, true, "Hurry up, you're late."),
      claim(`${N.late}'s family name is ${N.newFamily}.`, false, `I'm ${N.late} ${N.lateFamily}.`),
      claim(`${N.late} is in class ${N.form}.`, true, `Yes, you're in class ${N.form}.`),
      claim(`${N.late}'s room is ${N.wrongRoom}.`, false, `That's room ${N.room}.`),
      claim(`${N.late}'s shoes are school shoes.`, false, "They're trainers. They aren't school shoes."),
      claim("Black shoes are the school uniform.", true, "Wear black shoes. That's the school uniform."),
    ],
  },
  {
    title: `${N.late} and his dad`,
    text: `It's Friday. It's five to four and ${N.late} is at home in ${N.street}. His mum is at home too. ${N.late} is on Skype with his dad. His dad is in ${N.farCity} in the USA.\nDad: Hello, ${N.late}! Are you OK?\n${N.late}: Yes, I am. My new school is great. ${N.teacher} is my class teacher. She's nice.\nDad: Are there any nice kids in your class?\n${N.late}: Yes, there are. ${N.newBoy} is new. He's from London.\nDad: Cool! Don't forget your homework!`,
    items: [
      claim(`${N.late} is at school.`, false, `${N.late} is at home in ${N.street}.`),
      claim("It's 3:55.", true, "It's five to four …"),
      claim(`${N.late}'s mum is at the corner shop.`, false, "His mum is at home too."),
      claim(`${N.late}'s dad is in the USA.`, true, `His dad is in ${N.farCity} in the USA.`),
      claim(`${N.teacher} is ${N.late}'s class teacher.`, true, `${N.teacher} is my class teacher.`),
      claim(`${N.newBoy} is from ${N.farCity}.`, false, `${N.newBoy} is new. He's from London.`),
    ],
  },
];
reading.forEach((r) =>
  r.items.forEach((it) => {
    it.scene = { k: "read", title: r.title, text: r.text };
  }),
);

/* ================= Exam, part C Language ================= */
/* spoken("first", "May") → "the first of May", also "May the first" */
const spoken = (day, month) => ["the " + day + " of " + month, "The " + day + " of " + month, month + " the " + day];
const language = [
  /* be */
  T("Setze die richtige Form von be ein.", `${N.sister} ___ ${N.newBoy}'s little sister.`, ["is"], {
    rule: `${N.sister} = she → is`,
    tag: "be",
  }),
  T("Setze die richtige Form von be ein.", `${N.pupil} and ${N.pupilSister} ___ from ${N.town}.`, ["are"], {
    rule: `${N.pupil} and ${N.pupilSister} = they → are`,
    tag: "be",
  }),
  T("Setze die richtige Form von be ein.", "___ you in Year 5? – Yes, I am.", ["Are"], {
    rule: "you → are · Satzanfang groß",
    tag: "be",
  }),
  T("Setze die richtige Form von be ein.", "Where ___ my trainers?", ["are"], {
    rule: "trainers = they → are",
    tag: "be",
  }),
  T("Setze die richtige Form von be ein.", "My favourite subjects ___ Art and PE.", ["are"], {
    rule: "zwei Fächer = they → are",
    tag: "be",
  }),
  T("Setze die richtige Form von be ein.", `Where ___ ${N.girl} and ${N.friend}?`, ["are"], {
    rule: `${N.girl} and ${N.friend} = they → are`,
    tag: "be",
  }),
  /* Verneinung als ganzer Satz */
  T(
    "Verneine den Satz.",
    `${N.newBoy} is from ${N.town}. → ___`,
    [`${N.newBoy} isn't from ${N.town}.`, `${N.newBoy} is not from ${N.town}.`],
    { rule: "is → isn't", tag: "neg" },
  ),
  T("Verneine den Satz.", "We are late. → ___", ["We aren't late.", "We are not late.", "We're not late."], {
    rule: "are → aren't",
    tag: "neg",
  }),
  T("Verneine den Satz.", "I am in Year 7. → ___", ["I'm not in Year 7.", "I am not in Year 7."], {
    rule: "Bei I: I'm not",
    tag: "neg",
  }),
  /* Kurzantworten */
  T("Kurzantwort als ganzer Satz: ja", `Is ${N.teacher} a teacher?`, ["Yes, she is."], {
    rule: `${N.teacher} = she → Yes, she is.`,
    tag: "short",
  }),
  T("Kurzantwort als ganzer Satz: ja", `Are ${N.girl}'s favourite animals rabbits?`, ["Yes, they are."], {
    rule: "animals = they → Yes, they are.",
    tag: "short",
  }),
  T(
    "Kurzantwort als ganzer Satz: nein",
    `Is ${N.friend}'s brother at ${N.otherSchool} School?`,
    ["No, he isn't.", "No, he is not.", "No, he's not."],
    { rule: `${N.friend}'s brother = he → No, he isn't.`, tag: "short" },
  ),
  T(
    "Kurzantwort als ganzer Satz: nein",
    `Are you and your classmates in ${N.town}?`,
    ["No, we aren't.", "No, we are not.", "No, we're not."],
    { rule: "you and your classmates → we", tag: "short" },
  ),
  T("Kurzantwort als ganzer Satz: ja", `Can ${N.seal} catch fish?`, ["Yes, she can."], {
    rule: `Can ${N.seal} …? → Yes, she can.`,
    tag: "short",
  }),
  T("Ergänze die Kurzantwort.", `Is there a canteen at ${N.school} School? – Yes, ___.`, ["there is"], {
    rule: "Is there …? → Yes, there is.",
    tag: "short",
  }),
  /* Fragen bilden */
  B("Mach eine Frage daraus.", `${N.late} is late.`, `is|${N.late}|late`, "are|am", {
    end: "?",
    rule: "Frage: is springt nach vorn",
    tag: "question",
  }),
  B("Mach eine Frage daraus.", "The trainers are new.", "are|the trainers|new", "is|am", {
    end: "?",
    rule: "Frage: are springt nach vorn",
    tag: "question",
  }),
  B("Mach eine Frage daraus.", "There is a gym at the school.", "is|there|a gym|at the school", "are|it", {
    end: "?",
    rule: "There is … → Is there …?",
    tag: "question",
  }),
  B("Mach eine Frage daraus.", `${N.friend} can swim.`, `can|${N.friend}|swim`, "swims|is", {
    end: "?",
    rule: "Frage: Can ganz vorn",
    tag: "question",
  }),
  B("Mach eine Frage daraus.", `You are ${N.newBoy}'s sister.`, `are|you|${N.newBoy}'s sister`, "is|am", {
    end: "?",
    rule: "Frage: are springt nach vorn",
    tag: "question",
  }),
  T("Mach eine Frage daraus.", "They are in the library. → ___", ["Are they in the library?"], {
    rule: "They are … → Are they …?",
    tag: "question",
  }),
  T("Mach eine Frage daraus.", `${N.girl} is eleven. → ___`, [`Is ${N.girl} eleven?`], {
    rule: `${N.girl} is … → Is ${N.girl} …?`,
    tag: "question",
  }),
  /* Verbote bilden */
  T(
    "Mach ein Verbot daraus.",
    "Open the window. → ___",
    ["Don't open the window.", "Do not open the window.", "Don't open the window!", "Do not open the window!"],
    { rule: "Verbot: Don't + Verb", tag: "imp" },
  ),
  T(
    "Mach ein Verbot daraus.",
    `Talk to ${N.newBoy}. → ___`,
    [
      `Don't talk to ${N.newBoy}.`,
      `Do not talk to ${N.newBoy}.`,
      `Don't talk to ${N.newBoy}!`,
      `Do not talk to ${N.newBoy}!`,
    ],
    { rule: "Verbot: Don't + Verb", tag: "imp" },
  ),
  B("Sag es auf Englisch:", "Fass meinen Ball nicht an.", "don't|touch|my ball", "touches|not", {
    rule: "Verbot: Don't + Verb",
    tag: "imp",
  }),
  /* there is · there are */
  T("is oder are?", "There ___ seven days in a week.", ["are"], { rule: "seven days → there are", tag: "there" }),
  T("is oder are?", "There ___ a short break at eleven o'clock.", ["is"], {
    rule: "a break = eine → there is",
    tag: "there",
  }),
  T("Frage: Is there oder Are there?", "___ any rabbits in the classroom? – No, there aren't.", ["Are there"], {
    rule: "any rabbits = mehrere → Are there",
    tag: "there",
  }),
  T("Verneint: isn't oder aren't?", "There ___ any lessons on Sunday.", ["aren't", "are not"], {
    rule: "any lessons = mehrere → aren't",
    tag: "there",
  }),
  /* can */
  B("Sag es auf Englisch:", "Ich kann das Wort nicht buchstabieren.", "I|can't|spell|the word", "can|spells", {
    rule: "nicht können → can't + Verb",
    tag: "can",
  }),
  B("Sag es auf Englisch:", "Kann ich deinen Anspitzer haben?", "can|I|have|your sharpener", "has|can't", {
    end: "?",
    rule: "Frage: Can ganz vorn",
    tag: "can",
  }),
  /* a · an */
  T("a oder an?", "A monkey is ___ animal.", ["an"], { rule: "animal: Vokal-Klang → an", tag: "aan" }),
  T("a oder an?", `${N.school} is ___ big school.`, ["a"], {
    rule: "Es zählt das Wort direkt dahinter: big → a",
    tag: "aan",
  }),
  T("a oder an?", "It's ___ old uniform.", ["an"], { rule: "Es zählt das Wort direkt dahinter: old → an", tag: "aan" }),
  /* Präpositionen */
  T("in, on, at oder to?", "The Geography lesson is ___ ten o'clock.", ["at"], {
    rule: "at = Uhrzeit oder Adresse",
    tag: "prep",
  }),
  T("in, on, at oder to?", "The party is ___ Saturday, 13th March.", ["on"], {
    rule: "on = Tag oder Datum",
    tag: "prep",
  }),
  T("in, on, at oder to?", "There are thirty-one days ___ January.", ["in"], {
    rule: "in = Monat oder Stadt",
    tag: "prep",
  }),
  T("in, on, at oder to?", `Hurry up, ${N.sister}! It's time to go ___ the corner shop.`, ["to"], {
    rule: "to = wohin?",
    tag: "prep",
  }),
  /* Uhrzeit */
  T("Schreibe die Uhrzeit in Worten.", "10:15 – It's ___.", ["quarter past ten", "a quarter past ten", "ten fifteen"], {
    rule: "15 Minuten → quarter · rechte Seite → past",
    tag: "time",
  }),
  T(
    "Schreibe die Uhrzeit in Worten.",
    "3:45 – It's ___.",
    ["quarter to four", "a quarter to four", "three forty-five"],
    { rule: "linke Seite → to · nächste Stunde → four", tag: "time" },
  ),
  T("Schreibe die Uhrzeit in Worten.", "7:30 – It's ___.", ["half past seven", "seven thirty"], {
    rule: "half past + Stunde, die läuft → seven",
    tag: "time",
  }),
  T(
    "Schreibe die Uhrzeit in Worten.",
    "12:00 – It's ___.",
    ["twelve o'clock", "twelve", "noon", "midday", "midnight"],
    { rule: "volle Stunde → o'clock", tag: "time" },
  ),
  T("Schreibe die Uhrzeit in Worten.", "9:50 – It's ___.", ["ten to ten", "nine fifty"], {
    rule: "noch 10 Minuten → ten to · nächste Stunde",
    tag: "time",
  }),
  T("Schreibe die Uhrzeit in Worten.", "6:20 – It's ___.", ["twenty past six", "six twenty"], {
    rule: "20 Minuten · rechte Seite → past",
    tag: "time",
  }),
  /* Datum */
  T("Schreibe das Datum, wie man es spricht.", "1st May – ___", spoken("first", "May"), {
    rule: "Du sagst: the … of … · 1st → first",
    tag: "date",
  }),
  T("Schreibe das Datum, wie man es spricht.", "3rd October – ___", spoken("third", "October"), {
    rule: "Du sagst: the … of … · 3rd → third",
    tag: "date",
  }),
  T("Schreibe das Datum, wie man es spricht.", "12th February – ___", spoken("twelfth", "February"), {
    rule: "12th → twelfth · Feb-ru-ary",
    tag: "date",
  }),
  T("Schreibe das Datum, wie man es spricht.", "21st June – ___", spoken("twenty-first", "June"), {
    rule: "21st → twenty-first",
    tag: "date",
  }),
  T("Schreibe das Datum, wie man es spricht.", "30th November – ___", spoken("thirtieth", "November"), {
    rule: "30th → thirtieth",
    tag: "date",
  }),
];
for (const it of mix.concat(language)) it.topic = TAGS[it.tag];

/* ================= Writing task ================= */
/* march and may are missing on purpose: both are also ordinary words. */
const CAPS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
  "january",
  "february",
  "april",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
  "english",
  "german",
  "germany",
  "england",
  "french",
  "london",
];
const FIX = {
  germeny: "Germany",
  favouriete: "favourite",
  favourit: "favourite",
  favorit: "favourite",
  favorite: "favourite",
  broter: "brother",
  bruder: "brother",
  krokodil: "crocodile",
  krokodayl: "crocodile",
  sience: "science",
  wensday: "Wednesday",
  wensdey: "Wednesday",
  englich: "English",
  appel: "apple",
  shool: "school",
  skool: "school",
  frend: "friend",
  frends: "friends",
  yers: "years",
  jears: "years",
  im: "I'm",
  dont: "don't",
  isnt: "isn't",
  cant: "can't",
  arent: "aren't",
  hav: "have",
  tow: "two",
  tre: "three",
  kat: "cat",
  blac: "black",
  feburary: "February",
};
const checkText = textCheck({
  caps: CAPS,
  fix: FIX,
  wanted: [
    [/my name is|my name's|i'm |i am /i, "Name (My name is …)"],
    [/years old/i, "Alter (I'm … years old.)"],
    [/\bfrom\b/i, "Wohnort (I'm from …)"],
    [/\b(like|love)\b/i, "was du magst (I like …)"],
    [/favou?rite/i, "Lieblings-… (My favourite … is …)"],
  ],
});
/* hint, template and checks are shown above and below the text field, check judges the text. */
const writing = {
  min: 5,
  hint: "Schreibe mindestens 5 Sätze über dich.",
  template: "My name is … · I'm … years old. · I'm from … · I have … · I like … · My favourite … is …",
  placeholder: "Hi! My name is …",
  checks: [
    "Jeder Satz beginnt groß.",
    "Nach jedem Satz steht ein Punkt.",
    "I ist immer groß (I, I'm).",
    "Wochentage, Monate und Länder sind groß.",
  ],
  check: checkText,
};
const writingExam = {
  min: 6,
  hint: `Write an email to ${N.pupil}. Schreibe mindestens 6 Sätze über dich.`,
  placeholder: "Hi! My name is …",
  check: checkText,
};

/* ================= Ids of saved progress ================= */
/* Task ids are derived from the text with the names taken out, so NAMES can change without losing progress.
   SAVED maps such an id to the one the previous app used for the same task: "derived:previous", grouped by prefix. Imported progress stays valid. */
const PLAIN = Object.entries(NAMES)
  .flatMap(([role, name]) => [
    [name, role],
    [letters(name), role + "*"],
  ])
  .sort((a, b) => b[0].length - a[0].length);
const plain = (text) =>
  PLAIN.reduce(
    (t, [name, role]) => t.replace(new RegExp("(^|[^A-Za-z])" + name + "(?![a-z])", "g"), "$1{" + role + "}"),
    text,
  ); // whole words only
const SAVED = {
  s1: "1ok82kh:n3yf74 48je9c:1w2x0rr 1u7kh31:wmlngs uhw4nz:1vgfqdi 1oepyzw:1dit7gj 38a9d3:1suvixo 1iyfcl5:btgknj 1dapnz:158nemz",
  s2: "144mo62:bhk7q6 z1if3q:1jlsk3w tqgmdk:1l8tz8q",
  s3: "ohdero:1n0bmjv 997zki:1c76edt srluk6:1yl1qzx 1uw90rj:1ay5yry 2vh7au:tq9iln 120ru6v:ek5lbs 14s3bcp:x8etp7 1c95pkw:1aefqda fc4zkk:hnoboe",
  s5: "1u43ou1:sveb9z obt9m1:1600kh9 1fr018d:1dqdjdn",
  s8: "1k66smq:1mjvcdv bx0z5u:oimukq ox84q9:1ezjl4u 1675zak:xshspl 1o0w4nn:f23j34 yl9mkl:1onl2z6 1prhb6x:1wxh9li 1sg7zyn:jhfee4 1tr03rt:1snexza 1nr054s:1vi5isp",
  s9: "1vu0d0i:188tuxa 96nfwo:j1w01g 1bx1z06:1oxwfhe 1bqy4i2:26wq46 v036sz:1ndn5wf 1f04zt:rrr8ol 12z34jt:5e8b79 1jj8ws1:1mgixjx x5fssm:1a6a99u 3abr7s:18k7xx0 1o8dthn:19yps3b 1ogljvy:1rqxye2 1aset4y:n78b1q 1llf564:1ym9lnc 1p5oh5f:ii4e9r 1lgipq3:1oqv487 1pmarls:1bcmq7g 112sg1y:1dk5jn6 cnhazl:ceqtcp 1c7lzg8:jsy0ud 3qim1k:1stgjdc v8uwnv:30c7oo 8ai94b:f41obn 1tudr18:2261qh 1nq4f09:vc18dt 110tf7n:1ms5iq8 1exs7w6:x3vhgu 1l4o661:1amjik1 tkf3v5:qonzy bficil:6934a2 ya4nbl:v7lg7y d3bpu:emdyog crlac6:gyjksj 1j9w8fv:12xiuug 3k0o7z:wgnne4 l2wq52:xp2bs3 sbtghw:q0e53l 1q0dcvw:qm20w9 1o3s9vo:1ixd1n5 te1fgu:qbi8d7 1xrr94d:1up820q rfuiuw:nr1zwl 1tya91w:1qvr1y9 112wiup:ozklxa 1dvi5kv:l1rppo 1mh7cix:1fpbs6f m9kbkw:dbu1fx 1mlnt7v:gcbgfd 1se2enk:1rah8v1 1ubu6y7:137vm7h 1skb80n:1hro5d0 19f2n3w:ib42d6 13mtyba:su6vnn 5dy174:10chx5a fwvoqt:fl8toj 174wn6o:11yhey5 1sm3yrc:zsdiw5 ifdv5b:8vf08d bgdsxa:12p1bl8 1sl75qy:1pinynb 1wsr2tr:1tq7vq4 wc3ndr:15lj31 13tzwy1:35hy4n 1woq0df:vhw0c0 vkfxcp:3iuzxi yitkjo:1qyafnm 2xx99u:1bl6ka8 c6qo7r:13bhtfo i3nf5f:1snuve9 1qpaly3:vishnd 7q87nz:10mv6u4 kqvjqx:1d6m8vx hywt9x:1lptxz0 1x8vt3l:1oqeo6w 1u51zjb:yuv29a 13soey4:z4013x 1ic1bg0:d3tv5j 1fnkc0:1xz49yg 1mez9ds:1j7dg6w 1x4ixn1:1l19d1h gdevzm:2e0kx6 i142jp:3c2vx 161eus4:284vws txhuwj:cgaxnv 1fah7l9:te35yd 1d7n0xw:vr2kak 1iutkvi:pdr4me zco50c:fygpas p7qbxe:klilne 1ahx6h9:bwxrid 13y5w6g:t1dlls o1lkwl:142ow3x 1wpvcrr:1o4wmov 1o7r438:2v1f8s b3eu8b:tymdab hhk9xn:1bx38sj usdme0:19rt4i8 aq96d4:67h9dc soi4zy:1cwhdza 1t62dc6:hvo9ku 1fbzdwq:19o3o4i as2r3q:cnvs8e gju6ee:nizljy 521vw0:bpjqqw 1gyrhtt:1j5dq9l 18fdj7z:rx57pj 1mw1oe1:1sa3gkx dcvjb1:4wreet jgisd:w0b9n9 1q3jmvk:21qljc 1su6p13:mvms6n 1gex57j:yhxmzb awma3b:14gsz7z 6x3ddt:lh3j09 k9fh8d:1389ph1 lx8h2j:1utvi8z 1fygqnv:jkutyr 96p24v:65epjb ufzg9s:6wzom0 th0hbj:il3r6v 1du7gdn:1dj1uar 17th8ti:20xk0u lj1tyq:1576wdm 12zoc6a:128chzu",
  s10: "1l1mchb:1waf19g xao6e3:1e6ljmy 1amx79u:z7qzso 1scnfv8:1nqtqu6 apmljh:13l39tc 1xge26l:19n8pvq 1dsfls5:1jjqg5e 1y0szry:1j8one1 8nvxdt:1u3gsnq r0zo64:f4xuvv 1jh3fco:1cr9nwt 17mfnd:16ghu9q 6n4s8e:ty29ga 1awba98:ws77vj 1qwk4bo:12pi5j0 12wy00y:ga2zjh 16kk4ih:19a71eh cvx3dc:cxx0qz oc6shj:1tghg48 odzhil:tys0s0 bn9yup:1alg4w9 4oly89:vh214t dld75u:15pdvag 39k0rp:3ab6si hzk8bw:vj5biw kvyfl3:1g967um 1n4a5ao:mm4b3r r0vnv4:1alsxx2 t1cabh:ahrmqd 15nfta:1upxafz 1z0cbki:1etgchd f1c7de:pc4ds7 1s006sg:1bfp476 1tgn8rj:39wrrq 1scmn63:p5psua 1926ue8:yk0a1g 1rw9fi4:1qnkads",
  s11: "glqzjg:wug75w 1uwibok:86e5mu 1wxkjd8:4loips g8ha8:1idryce q9kh1s:vy42ac tg48kg:5fr8qe 19gqayq:zttfms 19u0qr4:15bimcy 14gopsw:1bnanh2 1d5fer4:l31qde 1i1wo1e:52dwsi bbl5g5:1tzvi1y 1guzfq5:se5fy 182o9ap:q8lu1d 5hgkx7:16pnfhn 1kenk2r:1u03o9l 11srs4j:14djv1h fqxsg4:1oso14w",
  mix: "e21jss:k9vjqu gtq18d:ygnxbi 1pbt1db:nmphae arc97f:9sxky 2q6c27:1nra6i6 iga75c:14bj0pz 1vz8f1c:1mzb94f 1mc2ozi:xpkrol 1xitaou:170y24h pz19jd:u9ggxz rk6jbi:1u85qi5 2s3zh8:vz5uda xc7u6s:1ojahoo 15g2g0v:u11ey9 17delek:7qz7xw 175kd5k:mb33hp id62pr:1471x8l 1lsrk6c:1x7yf3o b0ruj:15l0q9c 1pmumvj:y3wc90 krfst:1w1f2yk 40j046:1esk2ow xasvb6:10dw88 p97r76:sg6d68 pfop08:fmoz70 8al921:6knms7 sgf86e:1qqmh0k 14v7ei4:mjdcdm 1gi939h:1e7z382 1t3dj8r:sevkfd ykktxi:1ltgadg 1hxjwij:f82ui8 h6aqke:1qh7fng ai35:15f6ohf 1jlu568:1nnohjb 1v3iz7g:3dj5yr 3xyrrl:r9qwth zc48zx:17la1dt 1m94ugn:1pwgibq jff9mg:tdgdrs 9wk0s4:vxznfv uqjyne:1vtsauz 605g31:wa9jtu 70ipl9:o41lax qq6jm1:1spaxkh 1m4xpaw:19lo15z 1nyy0uf:19hnsvp ulb2m3:bafhn0 170d1zk:1vlbhj2 12m65em:wsemkv 2aiug:1hvw1kw 1qy5v95:16gzeju 1sstfbu:5cu65t 1sk3n87:1kkdi77 15o5z4o:u7mv2t",
  exl: "1llw850:klw9n5 j464qd:3q258z 8w7jgl:5dwsgk 1s5l75l:valcp3 nwxe5c:1q2o3bb 1s9a9vm:1udz4l5 16kenww:oawgcz b9h3ha:k9oikg u494sl:1dy4xkk wdxeaz:hy8stt 9zwrt4:10vjwdi 1b44570:sa8ubg 1w4jktu:1d94gqk 1u4tx6z:14cys9l 10s914a:shtlkk 15a8kof:205tdh yafc58:172f91g",
  read0: "1597dag:1vk9h53 lbt64y:7dv8hp 1ix6b7f:fij0mk 3flzje:17bytfb d0ohgz:1grnknm",
  read1: "ij4rji:1dqtdxp j1b6nn:1lz9lgy ehhosm:2lfvid lr51tu:m1xwlk 1i8jbst:11ofa9p",
};
export const saved = Object.fromEntries(
  Object.entries(SAVED).flatMap(([prefix, list]) =>
    list
      .split(" ")
      .filter(Boolean)
      .map((x) => x.split(":").map((h) => prefix + "." + h)),
  ),
);
const ids = { plain, saved };

/* ================= World ================= */
export const world = worldWithIds(
  {
    id: "en-w1",
    name: "Lighthouse Radio",
    sub: "be, can, Zeit und Wortschatz",
    theme: { mood: "sunset", neon: ["cyan", "orange"], landmark: "lighthouse", emblem: "mast", layout: "wave" },
    levels: [
      { name: "Hafen: Wer bist du?", islands: [s1, s2, s3, s4] },
      { name: "Riff: Was geht, was gibt es?", islands: [s5, s6, s7, s8] },
      { name: "Skyline: Wörter, Hören, Schreiben", islands: [s9, s10, s11, { ...s12, write: writing }] },
    ],
    finale: {
      id: "fin",
      ico: "crown",
      name: "Probearbeit",
      sub: "Reading · Words · Language · Writing",
      minutes: 45,
      build,
      grade,
      write: writingExam,
    },
  },
  ids,
);
withIds(mix, "mix", ids);
withIds(language, "exl", ids);
reading.forEach((r, i) => withIds(r.items, "read" + i, ids));

/* Parts A to C, shuffled anew on every call. Part D is the writing task (finale.write). Without speech output: build({ listening: false }). */
function build(o) {
  const itemsOf = (st) =>
    st.groups.flatMap((g) => g.items.map((it) => ({ topic: st.name, ...it, rule: it.rule || g.rule })));
  const lang = [],
    count = {},
    text = reading[Math.floor(Math.random() * reading.length)];
  for (const it of shuffle(language.concat(mix))) {
    count[it.tag] = (count[it.tag] || 0) + 1;
    if (count[it.tag] <= 2 && lang.length < 16) lang.push(it);
  }
  const out = [{ name: "A Reading", items: text.items }];
  if (!o || o.listening !== false) out.push({ name: "A Listening", items: shuffle(itemsOf(s11)).slice(0, 4) });
  out.push(
    { name: "B Words", items: shuffle(itemsOf({ name: s9.name, groups: schoolWords })).slice(0, 8) },
    { name: "C Language", items: lang },
  );
  return out.map((s) => ({ name: s.name, items: s.items.map((it) => ({ ...it })) }));
}

export const extras = {
  reading,
  mix,
  language,
  writing,
  checkText,
  tags: TAGS,
  clock: {
    phrase,
    clockSteps,
    station: "s8",
    intro: {
      title: "Der Uhr-Trick in 3 Schritten",
      h: 1,
      m: 45,
      q: "It's quarter to two.",
      text: "Rechte Seite: past + die Stunde, die gerade läuft. Linke Seite: to + die nächste Stunde.",
    },
  },
  /* Exam sections with the island to practise */
  sections: [
    { name: "A Reading", sid: "s10" },
    { name: "A Listening", sid: "s11" },
    { name: "B Words", sid: "s9" },
    { name: "C Language", sid: "mix" },
  ],
  /* Islands of the previous app that no longer exist on their own → where their topics live now */
  legacy: { s13: "s9", s14: "s10" },
};
