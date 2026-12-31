/* English, world 2: clubs and hobbies, questions with do and does, how often, a ghost story.
   Words, sentences and texts are taken from the class material as they are, see docs/adr/0020. The vocabulary is in en-w2-words.js.
   Player texts are German, code is English. */
import { V, B, T, C, grade, shuffle, withIds, worldWithIds } from "./kit.js";
import { textCheck } from "./text-check.js";
import { clubs, canteen, sports, skype, hoe, ghost } from "./en-w2-words.js";
import * as text from "./en-w2-texts.js";

/* ================= Vocabulary ================= */
const forms = (word) => [
  ...new Set(
    word.split("|").flatMap((w) => {
      const [, small, rest] = /^(to|an?) (.+)$/.exec(w) || [];
      const both = small ? [rest, w] : [w];
      // "sb" and "sth" without the full stop, "4pm" without the space
      return both.flatMap((x) => [x, x.replace(/\b(sb|sth)\./g, "$1"), x.replace(/(\d) (?=[ap]\.?m)/g, "$1")]);
    }),
  ),
];
/* The word as the list prints it: verbs with "to", nouns without an article. */
const shown = (word) => word.split("|")[0].replace(/^an? /, "");
/* The card that shows a word before it is asked: the word, and its printed sentences with the word in [ ]. */
const words = (rows) =>
  rows.map(([word, de, tip, ...list]) =>
    V("Schreibe es auf Englisch.", de, forms(word), tip, {
      card: { en: shown(word), ex: list.map((entry) => [].concat(entry)[0].replace(/\|[^\]]*\]/, "]")) },
    }),
  );
export const SENTENCE = "Welches Wort fehlt?";
/* The printed example sentences: the learned word is typed into the sentence. of: the word whose card shows it. */
const sentences = (rows) =>
  rows.flatMap(([word, german, hint, ...list]) =>
    list.map((entry) => {
      const [s, de = german, tip = hint] = [].concat(entry);
      const [, before, gap, after] = /^(.*)\[(.+)\](.*)$/.exec(s);
      return V(
        gap.includes(" ") ? "Welche Wörter fehlen? „" + de + "“" : SENTENCE + " „" + de + "“",
        before + "___" + after,
        gap.split("|"),
        tip,
        {
          printed: true,
          of: shown(word),
        },
      );
    }),
  );
const plural = (q, ans, tip) => V("Wie heißt die Mehrzahl?", q, ans, tip);
const order = (de, tiles, x, end, more = []) =>
  B("Bringe die Wörter in die richtige Reihenfolge.", de, [tiles, ...more], x, end ? { end } : {});
/* Dictation of a printed sentence */
const dictate = (say) => T("Hör genau hin.", "Schreibe den Satz, den du hörst.", say, { scene: { k: "hear", say } });
const vocabulary = (rows, more = []) => [
  { n: 6, items: words(rows).concat(more) },
  { n: 4, items: sentences(rows) },
];
const build = (items) => ({ n: 1, rule: "Ein Satz aus der Wortliste. Lerne ihn ganz.", items });
const listen = (list) => ({
  n: 1,
  rule: "Am Anfang groß · Am Ende ein Punkt oder ein Fragezeichen",
  items: list.map(dictate),
});
const read = (scene, items) => items.map((it) => ({ ...it, scene: { k: "read", ...scene } }));
const Q = (q, opts, rule) => C("Lies den Text.", q, opts, { rule });
const RW = (q, right, rule) =>
  C("Richtig oder falsch?", q, ["right", "wrong"], { fix: right ? "right" : "wrong", rule });
const DE = (q, opts, rule) => C("Beantworte die Frage auf Deutsch.", q, opts, { rule });

/* ================= Level 1 ================= */
const en2s1 = {
  id: "en2s1",
  ico: "board",
  name: "Clubs",
  sub: "Wörter und Sätze",
  intro: "Am schwarzen Brett hängen alle Clubs der Schule.",
  learn: true,
  groups: [
    ...vocabulary(clubs, [plural("one hobby – two ___", "hobbies", "Aus y wird ie, dann s.")]),
    build([
      order("Tritt unserem Basketball-Club bei!", "join|our|basketball club", "meets|go", "!"),
      order("Hier sind die Informationen über unseren Club.", "here's|the information|about|our club", "are|is"),
      order(
        "Wir können uns mittags in der Kantine treffen.",
        "we|can|meet|in the canteen|at lunchtime",
        "meets|on lunchtime",
        "",
        ["we|can|meet|at lunchtime|in the canteen", "at lunchtime|we|can|meet|in the canteen"],
      ),
      order("Ich wohne in einer Gegend mit vielen Läden.", "I|live|in an area|with|lots of shops", "lives|on"),
      order(
        "Es gibt ein paar Sandwiches für dich auf dem Tisch.",
        "there are|some sandwiches|for you|on the table",
        "there is|in the table",
        "",
        ["there are|some sandwiches|on the table|for you", "on the table|there are|some sandwiches|for you"],
      ),
    ]),
    listen([
      "And there's some milk too.",
      "Here's the information about our club.",
      "We can meet in the canteen at lunchtime.",
    ]),
    {
      n: 2,
      items: [
        ...read(text.board, [
          Q("Where does the Film Making Club meet?", ["TE9", "Gym", "Library"], "Film Making: Where: TE9"),
          Q(
            "When does the Gardening Club meet?",
            ["Wed after school", "Mon lunchtime", "Thur 3–4 pm"],
            "Gardening Club: When: Wed after school",
          ),
          Q(
            "What do you learn in the Film Making Club?",
            ["how you edit videos", "how you grow fruit", "how you play an instrument"],
            "In our club you learn how you edit videos on the computer.",
          ),
          Q("Where does the Samba Club meet?", ["Music area", "School garden", "Gym"], "Samba Club: Where: Music area"),
          Q(
            "Which club meets in the library?",
            ["Quiet Reading", "Samba Club", "Basketball"],
            "Quiet Reading: Where: Library",
          ),
          Q(
            "What do they sell in the Gardening Club?",
            ["fruit and vegetables", "books", "milk"],
            "We grow fruit and vegetables and sell them.",
          ),
          Q(
            "Which club is for you? You like basketball.",
            ["the club with Miss Taylor", "the club with Mr Wood", "the club with Mrs Hobbs"],
            "Basketball: With Miss Taylor",
          ),
        ]),
        ...text.wrongNames.map(([body, ...opts]) =>
          C("Welcher Club ist das?", "The name of the club is …", opts, {
            scene: { k: "read", title: "School club", text: body },
            rule: "Suche die wichtigen Wörter im Text.",
          }),
        ),
      ],
    },
  ],
};

const en2s2 = {
  id: "en2s2",
  ico: "talk",
  name: "In the canteen",
  sub: "Wörter und Sätze",
  intro: "Sam erzählt Witze. Hinterher weißt du, warum Lucy so schnell weg muss.",
  learn: true,
  groups: [
    ...vocabulary(canteen),
    build([
      order("Mit einem Regenschirm kannst du nicht nass werden.", "with an umbrella,|you|can't|get|wet", "gets|can"),
      order("Mum kommt manchmal sehr spät nach Hause.", "Mum|sometimes|comes|home|very late", "come|always", "", [
        "sometimes|Mum|comes|home|very late",
      ]),
      order("Können wir Grandma am Sonntag besuchen?", "can|we|visit|Grandma|on Sunday", "visits|in Sunday", "?"),
      order("Jeder weiß, dass London in England ist.", "everyone|knows|that|London|is|in England", "know|are"),
      order("Unser Mathelehrer ist wirklich nett.", "our Maths teacher|is|really|nice", "are|sometimes"),
    ]),
    listen([
      "Can we visit Grandma on Sunday?",
      "I want to dance.",
      "Our Maths teacher is really nice.",
      "Mum sometimes comes home very late.",
    ]),
    {
      n: 2,
      items: [
        ...read(text.canteen, [
          Q(
            "Which club is Sam in?",
            ["Basketball Club", "Film Making Club", "Trampoline Club"],
            "Sam: I'm in the Basketball Club.",
          ),
          Q(
            "Which club is Justin in?",
            ["Film Making Club", "Basketball Club", "Wembury Sailing Club"],
            "Justin: Because I'm in the Film Making Club.",
          ),
          Q(
            "Which club is Maya in?",
            ["Wembury Sailing Club", "Trampoline Club", "Basketball Club"],
            "Lucy: Wembury Sailing Club? My best friend Maya is in that club.",
          ),
          Q(
            "Why can't Justin go to the Basketball Club?",
            [
              "Because the Film Making Club meets on Thursdays too.",
              "Because he doesn't have a camera.",
              "Because he has to do his homework.",
            ],
            "Because I'm in the Film Making Club and it meets on Thursdays too.",
          ),
          Q(
            "What does Lucy have to do?",
            ["her maths homework", "her English homework", "clean her room"],
            "Lucy: I have to do my maths homework.",
          ),
        ]),
        ...read(text.lucysHouse, [
          RW("Lucy and Maya talk about Abby.", true, "Lucy: … And Abby is in the Trampoline Club."),
          RW("Lucy and Abby are good friends.", false, "Lucy: Well, she isn't really my friend."),
          RW("Lucy doesn't have any questions about Abby.", false, "Maya: Why all the questions?"),
          RW("Maya helps Lucy to choose a club.", true, "Maya: Well, what about Quiet Reading, or the Samba Club …?"),
          Q(
            "What can you see from Abby's window?",
            ["the sea", "the school", "the harbour"],
            "You can see the sea from her window.",
          ),
          Q(
            "Which club does Lucy like?",
            ["the Samba Club", "the Science Club", "the Computer Games Club"],
            "Lucy: Samba? That sounds fun.",
          ),
        ]),
      ],
    },
  ],
};

const GPD =
  "go: Sportarten mit -ing · play: Mannschaftssport, Spiele, Instrumente · do: anderer Sport und andere Aktivitäten";
const goPlayDo = [
  ["Sam ___ basketball.", "plays"],
  ["Do Abby and Maya ___ sailing?", "go"],
  ["Does Sam ___ kung fu?", "do"],
  ["Who can ___ chess?", "play"],
  ["Maya ___ swimming.", "goes"],
  ["Do Lucy and Holly ___ tennis?", "play"],
  ["Who ___ yoga?", "does"],
  ["Who ___ the drums?", "plays"],
  ["Do you ___ gymnastics?", "do"],
  ["Do you ___ riding?", "go"],
  ["Do you ___ the piano?", "play"],
  ["Do you ___ judo?", "do"],
  ["Do you ___ cards?", "play"],
  ["Do you ___ skating?", "go"],
].map(([q, a]) =>
  T("go, play oder do? Achte auf die Form.", q, a, { rule: GPD + " · bei he, she, it: goes, plays, does" }),
);

const en2s3 = {
  id: "en2s3",
  ico: "ring",
  name: "Sports and hobbies",
  sub: "Wörter, Sätze und go · play · do",
  intro: "Was macht man, was spielt man und wohin geht man? Im Englischen gibt es dafür drei Verben.",
  learn: true,
  groups: [
    ...vocabulary(sports, [plural("one activity – two ___", "activities", "Aus y wird ie, dann s.")]),
    { n: 3, items: goPlayDo },
    build([
      order("Mein Freund Jamie sammelt Comics.", "my friend Jamie|collects|comics", "collect|collecting"),
      order("Kannst du raten, wie alt ich bin?", "can|you|guess|how old|I|am", "are|tell", "?"),
      order("Ich glaube, ich brauche ein neues T-Shirt.", "I|think|I|need|a new T-shirt", "needs|thinks"),
      order("Wo sind die anderen Tiere?", "where|are|the other|animals", "is|others", "?"),
      order(
        "Sam versucht immer, seiner Schwester Lily zu helfen.",
        "Sam|always|tries|to help|his sister Lily",
        "try|helps",
      ),
      order("Ich muss mein Zimmer putzen.", "I|have to|clean|my room", "has to|want to"),
    ]),
    listen([
      "Can I ask you something?",
      "I think I need a new T-shirt.",
      "My friend Jamie collects comics.",
      "Can you guess how old I am?",
    ]),
  ],
};

const DO = "do bei I, you, we, they · does bei he, she, it";
const doGaps = [
  ["___ you know any good jokes?", "Do"],
  ["___ we have maths homework?", "Do"],
  ["___ they go sailing?", "Do"],
  ["___ she live in a nice house?", "Does"],
  ["___ he like it?", "Does"],
  ["___ Plymstock have a tennis club?", "Does"],
  ["___ Lucy know Abby?", "Does"],
  ["___ Abby go to the Trampoline Club?", "Does"],
  ["___ the Film Making Club meet on Tuesdays?", "Does"],
  ["___ Abby and Maya go to Wembury Sailing Club?", "Do"],
  ["___ Sam go to the Film Making Club?", "Does"],
  ["___ you go to the Samba Club?", "Do"],
  ["___ students in the Gardening Club meet every day?", "Do"],
  ["___ the Sens live in Wembury?", "Do"],
  ["___ Mukesh like cricket?", "Does"],
].map(([q, a]) => T("Do oder Does?", q, a, { rule: DO }));
const SHORT =
  "Kurzantwort: Yes, she does. No, she doesn't. · Yes, they do. No, they don't. · Bei you antwortest du mit I";
const shortAnswers = [
  ["Does Abby go to the Trampoline Club? – Yes, ___.", "she does"],
  ["Does the Film Making Club meet on Tuesdays? – No, ___.", "it doesn't"],
  ["Do Abby and Maya go to Wembury Sailing Club? – Yes, ___.", "they do"],
  ["Does Sam go to the Film Making Club? – No, ___.", "he doesn't"],
  ["Do you go to the Samba Club? – No, ___.", ["I don't", "we don't"]],
  ["Do students in the Gardening Club meet every day? – No, ___.", "they don't"],
  ["Does Justin have a camera? – Yes, ___.", "he does"],
  ["Does Lucy go to any clubs? – No, ___.", "she doesn't"],
  ["Do Abby's brothers have a hobby? – Yes, ___.", "they do"],
  ["Do you like sport? – Yes, ___.", ["I do", "we do"]],
].map(([q, a]) => T("Ergänze die Kurzantwort.", q, a, { rule: SHORT }));
const TOO = "Do oder Does steht vorn · Danach das Verb ohne s · too steht am Ende";
const askToo = [
  ["Sam plays basketball. (Lucy?)", "Does Lucy play basketball"],
  ["The Blackwells play games at weekends. (Maya?)", "Does Maya play games at weekends"],
  ["Abby lives in a nice house. (Sam and Lily?)", "Do Sam and Lily live in a nice house"],
  ["Maya visits Abby at weekends. (Lucy?)", "Does Lucy visit Abby at weekends"],
  ["Justin makes video films. (Sam?)", "Does Sam make video films"],
  ["Abby goes sailing. (Abby's brothers?)", "Do Abby's brothers go sailing"],
  ["Charlotte likes parties. (Emily?)", "Does Emily like parties"],
  ["Nina can dance. (you?)", "Can you dance"],
  ["Leo plays the drums. (you?)", "Do you play the drums"],
  ["Charlotte is good at football. (Amira and Nina?)", "Are Amira and Nina good at football"],
  ["Dan goes to the Food Club. (Nick?)", "Does Nick go to the Food Club"],
].map(([q, a]) =>
  T("Frage nach der Person in Klammern. Nimm am Ende too.", q + " → ___", [a + " too?", a + "?", a + ", too?"], {
    rule: /^(Can|Are)/.test(a) ? "Schau auf das Verb im Satz: can → Can …? · is → Are …?" : TOO,
  }),
);
const en2s4 = {
  id: "en2s4",
  ico: "talk",
  name: "Do you …? Does she …?",
  sub: "Fragen und Kurzantworten",
  intro: "Mit do und does stellst du Fragen. Das s steckt schon in does.",
  groups: [
    { n: 4, items: doGaps },
    { n: 3, items: shortAnswers },
    {
      n: 1,
      rule: SHORT,
      items: [
        C("Welche Kurzantwort ist richtig?", "Does Maya have a dog?", [
          "Yes, she does.",
          "Yes, she don't.",
          "Yes, she do.",
        ]),
        C("Welche Kurzantwort ist richtig?", "Does your brother like cornflakes?", [
          "No, he doesn't.",
          "No, they don't.",
          "No, he don't.",
        ]),
        C("Welche Kurzantwort ist richtig?", "Do Maya's cousins live in Africa?", [
          "No, they don't.",
          "No, she doesn't.",
          "No, they doesn't.",
        ]),
      ],
    },
    { n: 3, items: askToo },
  ],
};

/* ================= Level 2 ================= */
const HAVE = "have to bei I, you, we, they · has to bei he, she, it · Danach das Verb ohne s";
const haveTo = [
  ["I ___ do my maths homework.", "have to"],
  ["Look, it's late. We ___ go now.", "have to"],
  ["Sorry, but I ___ clean my room.", "have to"],
  ["I ___ join a club, Maya.", "have to"],
  ["I ___ choose a club.", "have to"],
  ["Maria can't go skating because she ___ clean her room.", "has to"],
  ["Sam can't go to kung fu because he ___ help his dad.", "has to"],
  ["Gemma ___ clean the kitchen.", "has to"],
].map(([q, a]) => T("have to oder has to?", q, a, { rule: HAVE }));
const toDo = [
  ["Dan: clean the bathroom", "Dan has to clean the bathroom."],
  ["Gemma and Dan: visit Grandma", "Gemma and Dan have to visit Grandma."],
  ["Dan: feed Charlie", "Dan has to feed Charlie."],
  [
    "Gemma and Dan: choose a present for Grandpa's birthday",
    "Gemma and Dan have to choose a present for Grandpa's birthday.",
  ],
  ["Dan: make some biscuits", "Dan has to make some biscuits."],
  ["Gemma and Dan: do their homework", "Gemma and Dan have to do their homework."],
].map(([q, a]) => T("Wer muss was tun? Schreibe den ganzen Satz.", q + " → ___", a, { rule: HAVE }));
const LINK = "and = und · but = aber · because = weil";
const linking = [
  ["Justin can't go to the Basketball Club ___ his Film Making Club is at the same time.", "because"],
  ["Abby is in the Trampoline Club ___ she's in Wembury Sailing Club.", "and"],
  ["Lucy doesn't want to join the Science Club ___ she doesn't want more school work.", "because"],
  ["Maya doesn't play the piano, ___ she plays the guitar.", "but"],
  ["Sam can't go to kung fu ___ he has to help his dad.", "because"],
  ["Sorry, ___ I have to clean my room.", "but"],
  ["Why are you often sad? – I'm often sad ___ I don't have any friends.", "because"],
  ["We aren't very good, ___ it's fun.", "but"],
  ["Why do you play basketball? – I play basketball ___ I like team games.", "because"],
  ["Why do you like Germany? – I like Germany ___ my mother is German.", "because"],
].map(([q, a]) => T("and, but oder because?", q, a, { rule: LINK }));
const en2s5 = {
  id: "en2s5",
  ico: "door",
  name: "Sorry, I have to …",
  sub: "have to · and · but · because",
  intro: "Alle wollen raus, aber auf dem Zettel steht noch viel. Wer muss was tun?",
  groups: [
    { n: 4, items: haveTo },
    { n: 3, items: toDo },
    { n: 3, items: linking },
    {
      n: 1,
      rule: "Beim Verbinden bleibt die Reihenfolge der Wörter gleich.",
      items: [
        [
          "Lucy doesn't want to join the Science Club. She doesn't want more school work. (because)",
          "Lucy doesn't want to join the Science Club because she doesn't want more school work.",
        ],
        [
          "Maya doesn't play the piano. She plays the guitar. (but)",
          "Maya doesn't play the piano but she plays the guitar.",
        ],
        [
          "Sam can't go to kung fu. He has to help his dad. (because)",
          "Sam can't go to kung fu because he has to help his dad.",
        ],
      ].map(([q, a]) =>
        T("Verbinde die Sätze mit dem Wort in Klammern.", q + " → ___", [a, a.replace(/ (but|because) /, ", $1 ")]),
      ),
    },
  ],
};

const en2s6 = {
  id: "en2s6",
  ico: "pc",
  name: "On Skype with Dad",
  sub: "Wörter und Sätze",
  intro: "Justins Dad schneidet Sendungen in einem Studio in Boston. Zeit hat er wenig.",
  learn: true,
  groups: [
    ...vocabulary(skype),
    build([
      order(
        "Meine Mutter steht jeden Morgen um 6 Uhr auf.",
        "my mother|gets up|at 6 o'clock|every morning",
        "get up|on 6 o'clock",
        "",
        ["my mother|gets up|every morning|at 6 o'clock", "every morning|my mother|gets up|at 6 o'clock"],
      ),
      order("Wie gefällt dir meine neue Armbanduhr?", "how|do|you|like|my new watch", "does|likes", "?"),
      order(
        "Bist du immer um 2 Uhr mit der Schule fertig?",
        "do|you|always|finish|school|at 2 o'clock",
        "does|starts",
        "?",
      ),
      order(
        "Ich habe eine tolle Idee für ein Video über Plymouth.",
        "I|have|a great idea|for a video|about Plymouth",
        "has|from Plymouth",
      ),
      order("Er hat nicht viel Zeit.", "he|doesn't|have|much time", "don't|has"),
      order("Lass uns später reden.", "let's|talk|later", "talks|late"),
    ]),
    listen([
      "Listen to the song.",
      "How do you like my new watch?",
      "I have a great idea for a video about Plymouth.",
      "He doesn't have much time.",
    ]),
    {
      n: 2,
      items: read(text.skype, [
        C("Justin or Justin's dad?", "… doesn't live in Plymstock.", ["Justin's dad", "Justin"], {
          rule: "Dad: Near Boston harbour.",
        }),
        C("Justin or Justin's dad?", "… can't skype in the afternoon.", ["Justin's dad", "Justin"], {
          rule: "Dad: I work in the afternoon.",
        }),
        C("Justin or Justin's dad?", "… has a new job.", ["Justin's dad", "Justin"], {
          rule: "Dad: I have a new job, you know.",
        }),
        C("Justin or Justin's dad?", "… wants to know more about the new job.", ["Justin", "Justin's dad"], {
          rule: "Justin: A new job? Where do you work now?",
        }),
        C("Justin or Justin's dad?", "… has a new video camera.", ["Justin", "Justin's dad"], {
          rule: "Justin: Oh, and thanks for the video camera.",
        }),
        C("Justin or Justin's dad?", "… wants to make a film about Plymouth.", ["Justin", "Justin's dad"], {
          rule: "Justin: I want to make a video about Plymouth for you.",
        }),
        C("Justin or Justin's dad?", "… wants to talk about his new friends.", ["Justin", "Justin's dad"], {
          rule: "Justin: And I have new friends.",
        }),
        Q("Where does Justin's dad work?", ["in a TV studio", "at a school", "in a museum"], "In a TV studio."),
        Q(
          "When does he finish work?",
          ["at 7 o'clock", "at 10 o'clock", "at 3 o'clock"],
          "I finish at 7 o'clock, Justin.",
        ),
      ]),
    },
  ],
};

const WH = "What = was · When = wann · Where = wo, wohin · Why = warum · How = wie";
const whWord = [
  ["___ do you work now? – Near Boston harbour.", "Where"],
  ["___ do you do there? – I edit TV programmes.", "What"],
  ["___ do you finish work? – I finish at 7 o'clock.", "When"],
  ["___ do you like it? – It's great, Dad.", "How"],
  ["___ does Dad work so much? – Because he loves his work.", "Why"],
  ["___ do you go to school? – I ride my bike.", "How"],
  ["___ does school end? – It ends at 3 o'clock.", "When"],
  ["___ does the club meet? – The club meets in the gym.", "Where"],
].map(([q, a]) => T("What, When, Where, Why oder How?", q, a, { rule: WH }));
const WHDO = "Fragewort → do oder does → Person → Verb · " + DO;
const whDo = [
  ["___ your first lesson start? – It starts at 9 o'clock.", "When does"],
  ["___ you go to school? – I ride my bike.", "How do"],
  ["___ you have lunch? – We have lunch in the school canteen.", "Where do"],
  ["___ school end? – It ends at 3 o'clock.", "When does"],
  ["___ you do on Saturdays? – I meet my friends and I go to the Lido.", "What do"],
  ["___ your club meet? – It meets on Thursdays from 3 to 4:30.", "When does"],
  ["___ the club meet? – The club meets in the gym.", "Where does"],
  ["___ you play basketball? – I play basketball because I like team games.", "Why do"],
  ["___ you meet your friends? – I usually meet them in the afternoon.", "When do"],
  ["___ you go? – I go to the park.", "Where do"],
  ["___ you do there? – We sometimes play football.", "What do"],
].map(([q, a]) => T("What, When, Where, Why oder How? Dazu do oder does.", q, a, { rule: WHDO }));
const whOrder = [
  order("Wo wohnt Morph?", "where|does|Morph|live", "do|lives", "?"),
  order("Wo arbeitet Justins Vater?", "where|does|Justin's father|work", "do|works", "?"),
  order("Was macht Justins Vater?", "what|does|Justin's father|do", "makes|is", "?"),
  order("Wann beginnt unsere nächste Stunde?", "when|does|our next lesson|start", "do|starts", "?"),
  order("Warum müssen wir zur Schule gehen?", "why|do|we|have to|go to school", "does|has to", "?"),
  order("Was machst du am Wochenende?", "what|do|you|do|at weekends", "does|are", "?"),
  order("Wo schwimmt Silky mit ihren Freunden?", "where|does|Silky|swim|with her friends", "do|swims", "?"),
  order("Was für Bücher liest Morph?", "what books|does|Morph|read", "do|reads", "?"),
  order("Isst Silky zum Frühstück Krabben?", "does|Silky|have|crabs|for breakfast", "do|has", "?"),
];
const whFull = [
  ["At weekends. (Maya – visit Abby)", ["When does Maya visit Abby?"]],
  ["In a nice house in Wembury. (Abby – live)", ["Where does Abby live?"]],
  ["Because they love the sea. (Abby's brothers – go sailing)", ["Why do Abby's brothers go sailing?"]],
  ["I play hockey. (you – do in your free time)", ["What do you do in your free time?"]],
  ["She likes sailing. (sport – Abby)", ["What sport does Abby like?", "Which sport does Abby like?"]],
  ["She eats fish and crabs. (food – Silky)", ["What food does Silky eat?", "Which food does Silky eat?"]],
  ["I play computer games. (games – you)", ["What games do you play?", "Which games do you play?"]],
  [
    "They wear black shoes. (shoes – Plymstock students)",
    ["What shoes do Plymstock students wear?", "Which shoes do Plymstock students wear?"],
  ],
  ["I watch James Bond films. (films – you)", ["What films do you watch?", "Which films do you watch?"]],
  ["I like French and geography. (subjects – you)", ["What subjects do you like?", "Which subjects do you like?"]],
].map(([q, a]) =>
  T("Das ist die Antwort. Schreibe die Frage dazu.", q + " → ___", a, { rule: WHDO + " · Was für …? → What …?" }),
);
const en2s7 = {
  id: "en2s7",
  ico: "compass",
  name: "What? Where? When?",
  sub: "Fragewörter",
  intro: "Das Fragewort steht ganz vorn. Danach kommt do oder does.",
  groups: [
    { n: 3, items: whWord },
    { n: 3, items: whDo },
    { n: 2, rule: WHDO, items: whOrder },
    { n: 3, items: whFull },
  ],
};

const ASK = "(Fragewort →) do oder does → Person → Verb · " + DO;
const friendQuestions = [
  ["Where – live", ["Where do you live?"]],
  ["have – any brothers or sisters", ["Do you have any brothers or sisters?"]],
  ["Where – go – school", ["Where do you go to school?"]],
  [
    "When – school – start and finish",
    ["When does school start and finish?", "When does your school start and finish?"],
  ],
  ["have clubs – school", ["Do you have clubs at school?", "Do you have clubs at your school?"]],
  ["What – in your free time – do", ["What do you do in your free time?"]],
  ["What music – like", ["What music do you like?"]],
  ["Where – with your friends – go", ["Where do you go with your friends?"]],
].map(([q, a]) => T("Stelle deinem Freund die Frage.", q + " → ___", a, { rule: ASK }));
const interview = [
  ["___ live in a house or a flat?", "Do you"],
  ["___ have any brothers or sisters?", "Do you"],
  ["Where ___ your mum and dad come from?", "do"],
  ["When ___ go to bed?", "do you"],
  ["What music ___ like?", "do you"],
  ["What hobbies ___ have?", "do you"],
  ["What sports ___ do?", "do you"],
].map(([q, a]) => T("Fragen an deinen Partner: Was fehlt?", q, a, { rule: ASK }));
const amira = read(text.amira, [
  Q("How old is Ranjiv?", ["13", "11", "12"], "I'm 11 and Ranjiv is 13."),
  Q(
    "What are Amira's best subjects?",
    ["maths and ICT", "English and art", "maths and art"],
    "I really like maths and ICT, they're my best subjects.",
  ),
  Q("Does Amira like English?", ["No, she doesn't.", "Yes, she does.", "No, he doesn't."], "I don't like English."),
  Q(
    "What sports does Amira like?",
    ["tennis and basketball", "football and chess", "football and tennis"],
    "I play tennis … I like basketball too.",
  ),
  Q("Who plays the guitar?", ["Ranjiv", "Amira", "Dad"], "I play the drums and Ranjiv plays the guitar."),
  Q("Who is Hector?", ["Amira's rabbit", "Ranjiv's guinea pig", "Amira's brother"], "Hector is my rabbit."),
  Q("Where do they go to school?", ["Coombe Dean", "Plymstock", "Wembury"], "We all go to Coombe Dean."),
]);
const en2s8 = {
  id: "en2s8",
  ico: "pencil",
  name: "Questions for a friend",
  sub: "Fragen und ein Steckbrief",
  intro: "Du willst jemanden kennenlernen? Dann stell die richtigen Fragen.",
  groups: [
    { n: 4, items: friendQuestions },
    { n: 3, items: interview },
    { n: 3, items: amira },
  ],
};

/* ================= Level 3 ================= */
const house = read(text.house, [
  DE(
    "Wo ist das Elizabethan House?",
    ["32 New Street, im Barbican", "auf dem Hoe", "am Hafen von Boston"],
    "32 New Street, The Barbican",
  ),
  DE(
    "Ist es mittwochs auf?",
    ["Ja, von Dienstag bis Samstag.", "Nein, nur am Wochenende.", "Nein, nur montags."],
    "Tuesday – Saturday: 10am – 5pm",
  ),
  DE(
    "Können wir es mittags besichtigen?",
    ["Ja, es ist von 10 bis 17 Uhr auf.", "Nein, mittags ist zu.", "Nein, es macht erst um 17 Uhr auf."],
    "10am – 5pm",
  ),
  DE(
    "Was gibt es dort zu sehen?",
    ["Treppen, alte Böden, Gärten und die Küche", "Schiffe und Seehunde", "Löwen und Tiger"],
    "Spiral stairs, old floors, tables and chairs, gardens and kitchen",
  ),
  DE("Was kostet das Familienticket?", ["£4.50", "£2", "£1"], "Family ticket £4.50"),
]);
const zoo = read(text.zoo, [
  DE(
    "Ist der Dartmoor Zoo weit von Plymouth entfernt?",
    ["Nein, nur 30 Minuten.", "Ja, zwei Stunden.", "Ja, 59 Kilometer."],
    "We are only thirty minutes from Plymouth",
  ),
  DE(
    "Wie kommen wir dahin?",
    ["mit dem Bus Nr. 59, aber nicht sonntags", "mit dem Bus Nr. 59, nur sonntags", "mit dem Schiff"],
    "Take the No. 59 bus to Sparkwell (not Sundays).",
  ),
  DE(
    "Können wir den Hund mitnehmen?",
    ["Nein, Hunde dürfen nicht hinein.", "Ja, Hunde sind erlaubt.", "Ja, aber nur sonntags."],
    "Sorry, no dogs!",
  ),
  DE(
    "Wie sind die Öffnungszeiten?",
    ["jeden Tag von 10 bis 18 Uhr", "jeden Tag von 10 bis 16 Uhr", "nur von Montag bis Freitag"],
    "Open every day 10 am – 6 pm",
  ),
  DE("Was kosten die Tickets für Kinder?", ["£8.95", "£10.95", "£35.00"], "Children 5–15 years £8.95"),
  DE(
    "Kann man dort etwas essen?",
    ["Ja, im Safari Café.", "Nein, es gibt nur Getränke.", "Nein, gar nichts."],
    "Visit the Safari Café for lunch, sandwiches, ice cream",
  ),
]);
const en2s9 = {
  id: "en2s9",
  ico: "ring",
  name: "At the Hoe",
  sub: "Wörter und Sätze",
  intro: "Vom Riesenrad siehst du ganz Plymouth.",
  learn: true,
  groups: [
    ...vocabulary(hoe, [
      plural("one child – two, three, four ___", "children", "Kein s am Ende. Hinten ren."),
      plural("one life – two ___", "lives", "Aus fe wird ve, dann s."),
    ]),
    build([
      order("Wir reisen im Juni immer nach Spanien.", "we|always|travel|to Spain|in June", "never|on June", "", [
        "in June|we|always|travel|to Spain",
      ]),
      order("Ich kann dir eine gruselige Geschichte erzählen.", "I|can|tell|you|a scary story", "tells|scary a"),
      order("Asterix hat einen sehr großen Freund.", "Asterix|has|a very big|friend", "have|friends"),
      order("Das Leben in Plymouth macht Spaß.", "life|in Plymouth|is|fun", "are|the life"),
    ]),
    listen([
      "She's tired.",
      "I can tell you a scary story.",
      "Life in Plymouth is fun.",
      "We always travel to Spain in June.",
    ]),
    {
      n: 2,
      items: [
        ...read(text.hoe, [
          Q(
            "Where does Lucy wait?",
            ["at Smeaton's Tower", "at the Big Wheel", "at the harbour"],
            "She rides to Smeaton's Tower and waits there.",
          ),
          Q("Who is thirsty?", ["Maya", "Lucy", "Justin"], "“I'm thirsty,” Maya answers."),
          Q("What does Lucy usually love?", ["chocolate", "water", "kung fu"], "You usually love chocolate."),
          Q("Who is behind Justin?", ["Sam", "Maya", "a ghost"], "“It's OK, I'm not a ghost,” says Sam."),
          Q(
            "What does Justin want to film?",
            ["Plymouth", "Sam", "Lucy"],
            "“I want to make a video of Plymouth for my dad.”",
          ),
        ]),
        ...read(text.barbican, [
          Q(
            "You can find the Elizabethan House …",
            ["in the Barbican.", "on the Hoe.", "near the Citadel."],
            "The old part of Plymouth is called the Barbican.",
          ),
          Q(
            "The Elizabethan House is over … years old.",
            ["400", "300", "200"],
            "One of them, the Elizabethan House, is over 400 years old.",
          ),
          Q("Now the Elizabethan House is a …", ["museum.", "school.", "library."], "It is now a museum."),
          Q("Tickets for children are …", ["£1.", "£2.", "£3."], "Children's tickets are only £1."),
        ]),
        ...house,
        ...zoo,
      ],
    },
  ],
};

const FREQ = "vor dem Verb: always goes · nach don't, doesn't: doesn't always eat · nach am, are, is: is often cold";
const freqOrder = [
  order("Sam geht donnerstags immer in einen Club.", "Sam|always|goes|to a club|on Thursdays", "go|never", "", [
    "on Thursdays|Sam|always|goes|to a club",
  ]),
  order("Lucy isst nicht immer in der Kantine.", "Lucy|doesn't|always|eat|in the canteen", "eats|don't"),
  order("Maya besucht Abby manchmal.", "Maya|sometimes|visits|Abby", "visit|never", "", [
    "sometimes|Maya|visits|Abby",
    "Maya|visits|Abby|sometimes",
  ]),
  order("Justin sieht seinen Dad nicht oft.", "Justin|doesn't|often|see|his dad", "sees|don't", "", [
    "Justin|doesn't|see|his dad|often",
  ]),
  order("Maya geht oft im Lido schwimmen.", "Maya|often|goes|swimming|at the Lido", "go|never"),
  order("Sam macht am Wochenende meistens Kung Fu.", "Sam|usually|does|kung fu|at weekends", "do|never", "", [
    "at weekends|Sam|usually|does|kung fu",
    "usually|Sam|does|kung fu|at weekends",
  ]),
  order("Morph schläft immer in der Plymstock Library.", "Morph|always|sleeps|in Plymstock Library", "sleep|sometimes"),
  order("Silky isst nie Cornflakes zum Frühstück.", "Silky|never|eats|cornflakes|for breakfast", "eat|always"),
  order(
    "Silky schwimmt meistens nicht im Becken des Lido.",
    "Silky|doesn't|usually|swim|in the Lido pool",
    "swims|don't",
    "",
    ["Silky|usually|doesn't|swim|in the Lido pool", "usually|Silky|doesn't|swim|in the Lido pool"],
  ),
  order("Morph liest oft Geschichten über Geister.", "Morph|often|reads|stories|about ghosts", "read|never"),
];
const freqWrite = [
  ["(usually) Kids like ice cream.", ["Kids usually like ice cream.", "Usually kids like ice cream."]],
  [
    "(often) It is very cold in Germany in January.",
    [
      "It is often very cold in Germany in January.",
      "It's often very cold in Germany in January.",
      "Often it is very cold in Germany in January.",
    ],
  ],
  ["(always) Sam goes to basketball on Thursdays.", ["Sam always goes to basketball on Thursdays."]],
  ["(never) I eat scones for breakfast.", ["I never eat scones for breakfast."]],
  [
    "(sometimes) Morph plays cards in the evening.",
    ["Morph sometimes plays cards in the evening.", "Sometimes Morph plays cards in the evening."],
  ],
  ["(always) Do seals eat fish and crabs?", ["Do seals always eat fish and crabs?"]],
  ["(never) Morph reads books about spelling.", ["Morph never reads books about spelling."]],
  [
    "(usually) Silky doesn't sleep all day.",
    [
      "Silky doesn't usually sleep all day.",
      "Silky usually doesn't sleep all day.",
      "Usually Silky doesn't sleep all day.",
    ],
  ],
  [
    "(often) Morph doesn't clean his bookshelves.",
    ["Morph doesn't often clean his bookshelves.", "Morph doesn't clean his bookshelves often."],
  ],
].map(([q, a]) => T("Setze das Wort in Klammern an die richtige Stelle.", q + " → ___", a, { rule: FREQ }));
const en2s10 = {
  id: "en2s10",
  ico: "alarm",
  name: "How often?",
  sub: "always · usually · often · sometimes · never",
  intro: "Fünf Stufen: von nie bis immer. Auf die richtige Stelle im Satz kommt es an.",
  groups: [
    {
      n: 2,
      items: [
        ["never – ___ – often – usually – always", "sometimes", "nie, manchmal, oft, meistens, immer"],
        ["never – sometimes – ___ – usually – always", "often", "Das t hört man oft nicht."],
        ["never – sometimes – often – ___ – always", "usually", "usual mit ly, also zwei l."],
        ["never – sometimes – often – usually – ___", "always", "Vorn al mit einem l."],
        ["___ – sometimes – often – usually – always", "never", "ever mit n davor."],
      ].map(([q, a, tip]) => V("Welche Stufe fehlt?", q, a, tip)),
    },
    {
      n: 2,
      rule: FREQ,
      items: [
        ["Sam often tells silly jokes.", "Sam tells often silly jokes.", "Sam tells silly often jokes."],
        [
          "Abby doesn't always go sailing on Sundays.",
          "Abby always doesn't go sailing on Sundays.",
          "Abby doesn't go always sailing on Sundays.",
        ],
        [
          "Lucy usually meets Maya at the Broadway.",
          "Lucy meets usually Maya at the Broadway.",
          "Lucy meets Maya at usually the Broadway.",
        ],
        [
          "Justin sometimes films seals and seagulls.",
          "Justin films sometimes seals and seagulls.",
          "Justin films seals sometimes and seagulls.",
        ],
        [
          "Sam doesn't often go on the Big Wheel.",
          "Sam doesn't go on the often Big Wheel.",
          "Sam doesn't go on often the Big Wheel.",
        ],
        ["Morph never does homework.", "Morph does never homework.", "Never Morph does homework."],
        ["We often play cards.", "We play often cards.", "Often play we cards."],
        [
          "Sam is always nice to his sister Lily.",
          "Sam always is nice to his sister Lily.",
          "Sam is nice always to his sister Lily.",
        ],
      ].map((opts) => C("Wo steht das Wort richtig?", "Welcher Satz ist richtig?", opts)),
    },
    { n: 3, rule: FREQ, items: freqOrder },
    { n: 4, items: freqWrite },
  ],
};

const story = [
  ...read(text.story1, [
    Q("Who has a book in his mouth?", ["Skipper", "May", "Justin Pascoe"], "He has a book in his mouth."),
    Q(
      "Which name is in the diary?",
      ["Captain Justin Pascoe", "Lucille", "Samuel"],
      "And there's a name and a year: Captain Justin Pascoe, 1581.",
    ),
    Q(
      "What does the map show?",
      ["where the gold is", "where the school is", "where Skipper is"],
      "It shows where Captain Pascoe has his gold.",
    ),
  ]),
  ...read(text.story1b, [
    Q(
      "What is in the diary?",
      ["a letter from a girl", "a gold coin", "a bottle"],
      "Then she sees a letter in the diary.",
    ),
    Q("What does Skipper find then?", ["a bottle", "a letter", "a map"], "Skipper has a bottle in his mouth!"),
  ]),
  ...read(text.story2, [
    Q("What year is it?", ["1581", "1580", "1500"], "What year? 1581, of course."),
    Q("Who is Lucille's friend?", ["the boy", "the captain", "Skipper"], "“Of course. Lucille is my friend.”"),
  ]),
  ...read(text.story3, [
    Q("Who lives in New Street?", ["Lucille", "May", "Abigail"], "“Lucille! Lucille!” Lucille opens the door."),
    Q("What is the boy's name?", ["Samuel", "Skipper", "Justin"], "“Oh, it's you, Samuel,” she says."),
    Q(
      "Who wants to help Lucille?",
      ["Abigail and May", "the thieves", "Maya and Lucy"],
      "“We want to help you,” says Abigail.",
    ),
  ]),
  ...read(text.story3b, [
    Q("Who is the ghost?", ["Lucille's father", "Samuel", "a thief"], "“Father? Is that you?” – “Yes, it's me.”"),
    Q("Who is ready to fight?", ["Samuel", "May", "Lucille"], "“I'm ready to fight!” shouts Samuel."),
  ]),
  ...read(text.story4, [
    Q("Who finds the gold?", ["Lucille", "Skipper", "Abigail"], "“Yes, it's here! The gold is here!” she shouts."),
    Q("Who gets a gold coin from Lucille?", ["May", "Samuel", "Skipper"], "“This is for you, May.”"),
    Q(
      "Where is the little door?",
      ["in the floor", "in the garden", "behind the bed"],
      "There's a little door in the floor.",
    ),
  ]),
  ...read(text.story5, [
    Q(
      "The ghost story is …",
      ["Lucy's dream.", "Sam's joke.", "Maya's film."],
      "“And that's the end of my dream,” says Lucy.",
    ),
    Q(
      "What do they need for the film?",
      ["Abby and her dog", "a bottle", "a boat"],
      "But we need Abby … and we need her dog too!",
    ),
  ]),
];
const en2s11 = {
  id: "en2s11",
  ico: "window",
  name: "The captain's ghost",
  sub: "Wörter, Sätze und die Geschichte",
  intro: "Auf dem Dachboden liegt ein altes Tagebuch. Lies genau und finde das Gold.",
  learn: true,
  groups: [
    ...vocabulary(ghost, [
      plural("one diary – two ___", "diaries", "Aus y wird ie, dann s."),
      plural("one thief – two ___", "thieves", "Aus f wird v, dann es."),
    ]),
    build([
      order("Ich hoffe, dir gefällt meine Schuluniform.", "I|hope|you|like|my school uniform", "want|likes"),
      order("Bitte ruf deinen Hund.", "please|call|your dog", "calls|you dog"),
      order("Kannst du mich um 6 anrufen?", "can|you|call|me|at 6", "calls|on 6", "?"),
      order("Ich verstehe kein Deutsch.", "I|don't|understand|German", "doesn't|hear"),
      order(
        "Sie heißt Jessica, aber wir nennen sie Jess.",
        "her name|is|Jessica,|but|we|call|her Jess",
        "calls|she Jess",
      ),
    ]),
    listen([
      "Go along the street.",
      "Can you smell the cake?",
      "I hope you like my school uniform.",
      "I don't understand German.",
    ]),
    { n: 3, items: story },
  ],
};

const SMALL = "Groß: I, Namen, Tage, Monate, Länder, Sprachen · Klein: andere Nomen, auch school und club";
const capitals = [
  ["hi! my name is tom.", "Hi! My name is Tom."],
  ["i come from wembury.", "I come from Wembury."],
  ["that's near plymouth in england.", "That's near Plymouth in England."],
  ["every thursday i go to judo.", "Every Thursday I go to judo."],
  ["i like germany because my mother is german.", "I like Germany because my mother is German."],
  ["her name is sabine and she comes from frankfurt.", "Her name is Sabine and she comes from Frankfurt."],
  [
    "in july or august every year we visit my german uncle near frankfurt.",
    "In July or August every year we visit my German uncle near Frankfurt.",
  ],
  ["i live in the library at plymstock school.", "I live in the library at Plymstock School."],
  ["It's a very nice School in plymouth.", "It's a very nice school in Plymouth."],
  [
    "You can learn english from the english Books in my library.",
    "You can learn English from the English books in my library.",
  ],
  ["There are lots of Clubs at our school.", "There are lots of clubs at our school."],
  ["I'm in the quiet reading club.", "I'm in the Quiet Reading Club."],
  ["It meets from monday to friday at Lunchtime.", "It meets from Monday to Friday at lunchtime."],
].map(([q, a]) => T("Groß oder klein? Schreibe den Satz richtig.", q + " → ___", a, { rule: SMALL }));

const DAYS =
  "monday tuesday wednesday thursday friday saturday sunday january february april june july august september october november december english german germany england plymouth plymstock".split(
    " ",
  );
const SLIPS = {
  favorit: "favourite",
  favourit: "favourite",
  brither: "brother",
  broter: "brother",
  shool: "school",
  skool: "school",
  frend: "friend",
  frends: "friends",
  becouse: "because",
  becaus: "because",
  gitar: "guitar",
  gitarre: "guitar",
  musik: "music",
  hobbys: "hobbies",
  yers: "years",
  dosnt: "doesn't",
  doesnt: "doesn't",
  dont: "don't",
  cant: "can't",
  instument: "instrument",
  libary: "library",
};
const profile = {
  min: 6,
  hint: "Write a profile of Amira. Schreibe mindestens 6 Sätze.",
  template:
    "11 years old · student at Coombe Dean · likes maths and ICT · doesn't like English · tennis, basketball · reading, music, the drums · a rabbit, Hector",
  placeholder: "Amira is eleven years old.",
  checks: [
    "Jeder Satz beginnt groß und endet mit einem Punkt.",
    "Bei she steht das s am Verb: she likes, she plays.",
    "Verneint: she doesn't like.",
    "Namen und Sprachen sind groß, andere Nomen klein.",
  ],
  check: textCheck({
    caps: DAYS.concat("amira", "ranjiv", "hector", "coombe", "dean"),
    fix: SLIPS,
    wanted: [
      [/years old|\b11\b|eleven/i, "Alter (… years old)"],
      [/school|student|coombe/i, "Schule (a student at …)"],
      [/\blikes?\b|loves?|favou?rite/i, "was sie mag (She likes …)"],
      [/tennis|basketball/i, "Sport (She plays …)"],
      [/reading|music|drums/i, "Hobbys (Her hobbies are …)"],
      [/rabbit|hector/i, "Tier (She has a …)"],
    ],
  }),
};
const poster = {
  min: 6,
  hint: "Write a text for a big club poster. Wähle einen Club und schreibe mindestens 6 Sätze.",
  template:
    "Samba Club: Music area, Monday lunchtime, dance, sing, play an instrument · Quiet Reading: Library, Monday to Friday lunchtime, good books · Film Making: TE9, Thursday 3–4 pm, edit videos",
  placeholder: "Do you like …? Can you …? Come and …",
  check: textCheck({
    caps: DAYS,
    fix: SLIPS,
    wanted: [
      [/samba|reading|film/i, "der Name des Clubs"],
      [/music area|library|te9/i, "der Ort (We meet in …)"],
      [/monday|friday|thursday|lunchtime|pm/i, "die Zeit (on …, at …)"],
      [/\?/, "eine Frage (Do you like …? Can you …?)"],
      [/you can|learn|come|join/i, "was man dort tun kann (You can …)"],
    ],
  }),
};
const en2s12 = {
  id: "en2s12",
  ico: "abc",
  name: "Write it right",
  sub: "Groß, klein und ein eigener Text",
  intro: "Morph hat groß und klein verwechselt. Hilf ihm, dann schreibst du selbst.",
  write: profile,
  groups: [
    { n: 6, items: capitals },
    {
      n: 2,
      rule: SMALL,
      items: [
        C("Groß oder klein?", "ein altes Haus", ["an old house", "an old House", "An old House"]),
        C("Groß oder klein?", "eine englische Katze", ["an English cat", "an english cat", "an English Cat"]),
        C("Groß oder klein?", "Mein Freund und ich mögen Basketball.", [
          "My friend and I like basketball.",
          "My friend and i like basketball.",
          "My Friend and I like Basketball.",
        ]),
      ],
    },
    {
      n: 2,
      rule: "Der Laut wie in sport: fall, floor, form, small, talk, water, your, door, four, horse, walk, short, more",
      items: [
        ["fall", "boat", "hour"],
        ["floor", "food", "group"],
        ["talk", "boat", "house"],
        ["water", "group", "hour"],
        ["small", "food", "boat"],
        ["door", "word", "pound"],
        ["walk", "work", "our"],
        ["short", "word", "boat"],
        ["horse", "house", "hour"],
      ].map((opts) => C("Welches Wort hat den Laut wie in sport?", "sport – ___", opts)),
    },
  ],
};

/* ================= Daily mix and finale ================= */
/* The grammar of the world once more, with a topic. Its own ids, so that an island and the mix count separately. */
const topics = [
  ["do · does", doGaps],
  ["Kurzantworten", shortAnswers],
  ["Fragen mit do · does", askToo],
  ["have to · has to", haveTo.concat(toDo)],
  ["and · but · because", linking],
  ["go · play · do", goPlayDo],
  ["Fragewörter", whWord.concat(whDo)],
  ["Fragen schreiben", whFull.concat(friendQuestions)],
  ["always … never", freqWrite],
  ["Groß und klein", capitals],
];
const mix = withIds(
  topics.flatMap(([topic, items]) => items.map((it) => ({ ...it, topic }))),
  "en2mix",
);
/* Dictation: the words of the checkpoint */
const language = withIds(
  [
    ["skating", "skate ohne e, dann ing."],
    ["edit", "Nur ein d und ein t."],
    ["riding", "ride ohne e, dann ing."],
    ["guitar", "Nach dem g steht ein stummes u."],
    ["drums", "Mit u."],
    ["bike", "Mit i und einem stummen e."],
    ["chocolate", "In der Mitte ein o, das man kaum hört."],
    ["idea", "Am Ende a."],
  ].map(([w, tip]) =>
    V("Hör genau hin.", "Schreibe das Wort, das du hörst.", w, tip, {
      scene: { k: "hear", say: w + "." },
      topic: "Diktat",
    }),
  ),
  "en2lang",
);

export const world = worldWithIds({
  id: "en-w2",
  name: "The captain's ghost",
  sub: "Clubs, Hobbys, Fragen und ein Geist",
  theme: { mood: "evening", neon: ["turquoise", "gold"], landmark: "pool", emblem: "wave", layout: "arc" },
  levels: [
    { name: "Hafen: Clubs und Hobbys", islands: [en2s1, en2s2, en2s3, en2s4] },
    { name: "Riff: Fragen über Fragen", islands: [en2s5, en2s6, en2s7, en2s8] },
    { name: "Skyline: Plymouth und der Geist", islands: [en2s9, en2s10, en2s11, en2s12] },
  ],
  finale: {
    id: "en2fin",
    ico: "crown",
    name: "Probearbeit",
    sub: "Words · Sentences · Language · Writing",
    minutes: 45,
    grade,
    write: poster,
    build: finale,
  },
});

/* Shuffled anew on every call. Every vocabulary island gives words and printed sentences. */
function finale({ listening = true } = {}) {
  const pick = (list, n) => shuffle(list).slice(0, n);
  const sets = [house, zoo, amira];
  const islands = [en2s1, en2s2, en2s3, en2s6, en2s9, en2s11];
  const typed = islands.map((st) =>
    st.groups.flatMap((g) => g.items.filter((it) => it.t === "v").map((it) => ({ ...it, topic: st.name }))),
  );
  const out = [{ name: "A Reading", items: pick(sets[Math.floor(Math.random() * sets.length)], 5) }];
  if (listening) out.push({ name: "A Listening", items: pick(language, 6) });
  out.push(
    {
      name: "B Words",
      items: shuffle(
        typed.flatMap((list) =>
          pick(
            list.filter((it) => !it.printed),
            2,
          ),
        ),
      ).slice(0, 8),
    },
    {
      name: "B Sentences",
      items: shuffle(
        typed.flatMap((list) =>
          pick(
            list.filter((it) => it.printed),
            2,
          ),
        ),
      ).slice(0, 10),
    },
    {
      name: "C Language",
      items: shuffle(
        topics.flatMap(([topic]) =>
          pick(
            mix.filter((it) => it.topic === topic),
            2,
          ),
        ),
      ).slice(0, 14),
    },
  );
  return out.map((s) => ({ name: s.name, items: s.items.map((it) => ({ ...it })) }));
}

export const extras = {
  mix,
  language,
  sections: [
    { name: "A Reading", sid: "en2s8" },
    { name: "A Listening", sid: "en2s3" },
    { name: "B Words", sid: "en2s1" },
    { name: "B Sentences", sid: "en2s2" },
    { name: "C Language", sid: "mix" },
  ],
};

/* Names of people and places in this world. The test takes them out before it looks for unknown words. */
export const NAMES =
  "Kristen Stewart|James Bond|Captain Pascoe|Justin Pascoe|Lucille Pascoe|Smeaton's Tower|Elizabethan House|Coombe Dean|Dartmoor|Sparkwell|Plymouth|Plymstock|Wembury|Boston|London|Barbican|Citadel|Broadway|Lido|Hoe|Skype|Rio|Lucy|Maya|Abby|Abigail|May|Samuel|Sam|Lily|Justin|Mukesh|Sens|Blackwells|Blackwell|Holly|Dan|Gemma|Charlie|Maria|Nina|Emily|Charlotte|Amira|Ranjiv|Nick|Leo|Hector|Honey|Skipper|Lucille|Pascoe|Silky|Morph|Luce|Asterix|Obelix|Jamie|Jessica|Jess|David|Tom|Sabine|Frankfurt|Wu|Hart|Hobbs|Taylor|Willis|Wood|Reed|Green|Plymouth Sound".split(
    "|",
  );
