/** Sound effects (synthesised) and pronunciation (speechSynthesis). */

let muted = false;
let ctx = null;

export const setMuted = (value) => {
  muted = !!value;
  if (muted) stopSpeech();
};

try {
  if (navigator.audioSession) navigator.audioSession.type = "playback";
} catch {
  /* not supported */
}

export function tone(freq, at = 0, length = 0.12, type = "triangle", volume = 0.16) {
  if (muted) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state !== "running") ctx.resume().catch(() => {});
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = ctx.currentTime + at;
    osc.type = type;
    osc.frequency.value = freq;
    osc.connect(gain).connect(ctx.destination);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.start(start);
    osc.stop(start + length + 0.02);
  } catch {
    /* audio is optional */
  }
}

export const sound = {
  tap: () => tone(660, 0, 0.05, "sine", 0.09),
  ok: (streak = 0) => {
    tone(523, 0, 0.12);
    tone(784, 0.1, 0.18);
    if (streak >= 3) tone(1047 + Math.min(streak, 8) * 40, 0.22, 0.2);
  },
  bad: () => {
    tone(220, 0, 0.16, "triangle");
    tone(165, 0.12, 0.22, "triangle");
  },
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.11, 0.22)),
  gold: () => [784, 988, 1175, 1568, 2093].forEach((f, i) => tone(f, 0.55 + i * 0.09, 0.26, "square", 0.08)),
  coin: () => {
    tone(988, 0, 0.07, "square", 0.05);
    tone(1319, 0.06, 0.12, "square", 0.05);
  },
};

/* Speech */

const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
let voice = null;
let current = null;

/** Only voices installed on the device: online voices would send the text to a server. */
function pickVoice() {
  try {
    const voices = synth.getVoices().filter((v) => /^en/i.test(v.lang) && v.localService);
    voice = voices.find((v) => /en[-_]GB/i.test(v.lang)) || voices[0] || null;
  } catch {
    voice = null;
  }
}
if (synth) {
  pickVoice();
  synth.addEventListener?.("voiceschanged", pickVoice);
}

export const canSpeak = () => !!voice;

/** always: also speak while effects are muted, because the player asked for it. */
export function speak(text, { always = false } = {}) {
  if (!voice || (muted && !always)) return;
  const u = new SpeechSynthesisUtterance(String(text).replace(/_+/g, " "));
  u.voice = voice;
  u.lang = voice.lang;
  u.rate = 0.9;
  current = u;
  if (synth.speaking || synth.pending) {
    synth.cancel();
    // Safari drops an utterance that follows cancel() immediately.
    setTimeout(() => {
      if (current === u) synth.speak(u);
    }, 90);
  } else synth.speak(u);
}

export function stopSpeech() {
  current = null;
  try {
    synth?.cancel();
  } catch {
    /* nothing to stop */
  }
}
