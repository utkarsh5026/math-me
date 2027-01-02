import { ac, awake, boom, hiss, out, tone, wakeOnTouch } from './audio'
import { getData } from './storage'
import { pentatonic } from './pattern'
import { BELL_HZ } from './chime'
import type { Source } from './beat'

/**
 * Tiny synthesized sound effects (Web Audio), so there are no audio files to load.
 * A sound is a few of the notes and puffs in audio.ts, with a quick volume envelope.
 */

/** Something soft and wet landing, lower and longer the heavier it is (0 to 1). */
function pat(w: number, at = 0) { boom(230 - 120 * w, at, 0.1 + 0.16 * w, 0.14 + 0.2 * w, 90 - 48 * w); hiss(at, 0.05 + 0.08 * w, 0.07 + 0.16 * w, 1500 - 700 * w, 180) }

/** Step `i` of the five-note scale Pop climbs, up to three octaves and no further. */
const popNote = (i: number) => { const n = Math.max(0, Math.min(i, 14)); return 392 * 2 ** (([0, 2, 4, 7, 9][n % 5] + 12 * Math.floor(n / 5)) / 12) }

/** Digit span: wheels over a joint in the rails. */
function clack(at = 0, k = 1) { tone(430, at, 0.045, 'triangle', 0.09 * k, 250); hiss(at, 0.025, 0.05 * k, 2600, 700) }

/** Keys: heavy wood against wood. */
function oak(at: number, v: number) { tone(330, at, 0.09, 'triangle', v, 120); tone(130, at, 0.2, 'sine', v * 1.4, 48); hiss(at, 0.09, v * 0.8, 1600, 200) }

/** Keys in the station: a steel hull, struck. A dull body a phone can play, and a crooked ring that dies away. */
function hull(f: number, at: number, v: number, dur = 0.3) { tone(f, at, 0.09, 'triangle', v, f * 0.6); tone(f * 2.76, at, dur, 'sine', v * 0.3); tone(f * 5.4, at, dur * 0.3, 'sine', v * 0.1); hiss(at, 0.05, v * 0.6, 1800, 300) }
/** Keys in the station: a ship's bell for each clamp, C5 up. */
const SHIP_BELL = [523, 659, 784, 1047]

/** Balance: a coin's ring. The same for every coin. */
const coinRing = (at = 0, v = 1) => { tone(1900, at, 0.09, 'triangle', 0.05 * v); tone(2860, at, 0.16, 'sine', 0.028 * v) }

/** Whether the player has the sound on. */
export const on = () => { try { return getData().sound && typeof window !== 'undefined' } catch { return false } }

/** Dominoes: wood on a wooden table. A dry click, the block's own note, and a short breath of table. */
function block(f: number, vol = 1, at = 0) { hiss(at, 0.03, 0.12 * vol, 5200, 900); tone(f, at, 0.07, 'triangle', 0.13 * vol, f * 0.86); tone(f * 2.76, at, 0.03, 'sine', 0.05 * vol) }

/** Glow: a steel tine of a music box, a clear note with a tiny bright pluck. */
function tine(f: number, at = 0, vol = 1, dur = 0.7) { tone(f, at, dur, 'sine', 0.11 * vol); tone(f * 2, at, dur * 0.4, 'sine', 0.03 * vol); tone(f * 5.4, at, 0.04, 'sine', 0.018 * vol) }
/** Glow: every light's own note, from C5 up. */
const glowHz = (r: number, c: number, n: number) => 523 * 2 ** (pentatonic(r, c, n) / 12)

/** Dots: each colour's note, from red to purple. */
const DOT_NOTES = [523, 587, 659, 784, 880, 1047]
/** Dots: the lantern's glass, touched lightly. A clear note, a crooked overtone and a tick. */
function glass(f: number, at = 0, v = 1, dur = 0.32) { tone(f, at, dur, 'sine', 0.075 * v); tone(f * 2.76, at, dur * 0.35, 'sine', 0.022 * v); tone(f * 5.4, at, 0.025, 'sine', 0.012 * v) }
/** Dots: a firefly says hello, a quick upward flick. */
function chirp(f: number, at = 0, v = 1) { tone(f, at, 0.06, 'triangle', 0.06 * v, f * 1.32); tone(f * 1.5, at + 0.05, 0.05, 'sine', 0.035 * v, f * 1.8) }

/** Gets the audio going on the first touch. Called once, when the app starts. */
export const startSound = () => wakeOnTouch(on)

/** Traffic: the cars' notes, C5 D5 E5 F5 G5. */
const CAR_NOTES = [523, 587, 659, 698, 784]

/** Mines: the mole's notes, a scale without a sour one in it, from G4 up. */
const digHz = (n: number) => 392 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36][Math.max(0, Math.min(n, 15))] / 12)
/** Mines: when a sod was last heard. Closer together than this they would blur into a buzz, so some of them only crack. */
let dugAt = -1
const tooSoon = () => { const now = performance.now(); if (now - dugAt < 42) return true; dugAt = now; return false }

/** Boss Battle's hit: a low thump and a short swipe, with a bright ping on a very fast one. */
function thump(speed: 'plain' | 'fast' | 'fast2') {
  tone(150, 0, 0.09, 'sine', 0.18, 70)
  tone(speed === 'plain' ? 900 : 1200, 0, 0.05, 'sawtooth', 0.035, 300)
  if (speed === 'fast2') tone(1760, 0.04, 0.12, 'triangle', 0.08)
}

/** Untangle's one singing band while a dot is dragged, or null when it is quiet. */
let band: { o: OscillatorNode; g: GainNode } | null = null
function hushBand() {
  if (!band) return
  const { o, g } = band, t = ac().currentTime
  band = null
  g.gain.cancelScheduledValues(t + 0.001)
  g.gain.setTargetAtTime(0.0001, t, 0.03)
  o.stop(t + 0.2)
}
/** Pour: the note of the air in a jug `f` full, in Hz. The less air is left, the higher it rings. */
const airNote = (f: number) => 270 / (1.02 - 0.76 * Math.max(0, Math.min(1, f)))
let noise: AudioBuffer | null = null
/** Pour: water running for `dur` seconds, its hiss gliding with the air note from `a` to `b`. */
function rush(dur: number, a: number, b: number, vol: number) {
  if (!awake()) return
  const c = ac(), t = c.currentTime
  if (!noise) { noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1 }
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
  s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.Q.value = 1.6
  f.frequency.setValueAtTime(a * 2.4, t); f.frequency.exponentialRampToValueAtTime(b * 2.4, t + dur)
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.03); g.gain.setValueAtTime(vol, t + Math.max(0.03, dur - 0.06)); g.gain.linearRampToValueAtTime(0, t + dur)
  s.connect(f).connect(g).connect(out()); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02)
}
/** Pour: the rim of a glass, two waves a hair apart so it sings. */
const rim = (f: number, at: number, dur: number, v: number) => { tone(f, at, dur, 'sine', v); tone(f * 1.004, at, dur, 'sine', v * 0.7); tone(f * 2.76, at, dur * 0.4, 'sine', v * 0.16) }
/** Achoo: the pig, elephant, frog, bear and mouse, in Hz. */
const SNIFFLE = [330, 196, 392, 262, 587]
/** The notes of C major from C4 up: three in a row make the chord for a crossing undone. */
const UNDONE = [262, 330, 392, 523, 659, 784, 1046, 1318, 1568]

/** Deck Run: a chip on a chip, two tiny clicks one just after the other. */
const clink = (at = 0, up = 0, vol = 0.05) => { const f = 2300 * 2 ** (up / 12); tone(f, at, 0.03, 'triangle', vol); tone(f * 1.5, at + 0.018, 0.03, 'triangle', vol * 0.7) }
/** Deck Run: C major's five notes from C5 up, so a line of any length climbs like a tune. */
const deckNote = (i: number) => 523 * 2 ** ([0, 2, 4, 7, 9][i % 5] / 12 + Math.floor(i / 5))
/** Hex: c major pentatonic from C4 up, so any run of notes sounds right. */
const hexNote = (k: number) => [262, 294, 330, 392, 440][k % 5] * 2 ** Math.floor(k / 5)
/** Hex: every rival has a voice of their own, in Hz. */
const HEX_VOICE: Record<string, number> = { pip: 620, dash: 520, swipe: 440, twins: 560, hoot: 300, pi: 380 }

/** Step `i` of a five-note scale from `base`, for Loop's plucks. */
const loopNote = (i: number, base: number) => base * 2 ** (([0, 2, 4, 7, 9][i % 5] + 12 * Math.floor(i / 5)) / 12)
/** Loop's strawberry rubber: a small snap, then a note that starts sharp and settles. */
const loopPluck = (f: number, at = 0, v = 1, dur = 0.12) => { hiss(at, 0.012, 0.05 * v, 5200, 1800); tone(f * 1.22, at, 0.03, 'triangle', 0.07 * v, f); tone(f, at + 0.012, dur, 'triangle', 0.1 * v, f * 0.985); tone(f * 2, at + 0.012, dur * 0.5, 'sine', 0.03 * v) }

/** Roll: a bag of wool set down. Nearly all breath, with a low note a phone can play. */
const flump = (v: number, at = 0) => { boom(118, at, 0.2, 0.3 * v, 52); hiss(at, 0.16, 0.2 * v, 620, 120); tone(196, at, 0.08, 'sine', 0.09 * v, 120) }

export const sfx = {
  /** Rising pitch with the combo, so a streak literally sounds like it is building. */
  correct(run = 0) { if (!on()) return; const base = 520 * Math.pow(2, Math.min(run, 12) / 12); tone(base, 0, 0.12, 'triangle'); tone(base * 1.5, 0.06, 0.14, 'triangle', 0.12) },
  /** Not right: two soft triangle notes, each sagging a little, E4 then B3. It falls, but it isn't a buzzer. */
  wrong() { if (!on()) return; tone(330, 0, 0.15, 'triangle', 0.12, 311); tone(247, 0.11, 0.26, 'triangle', 0.13, 208) },
  /** Any button. Up to 2.5% higher or lower each time, so a hundred of them don't sound like a machine. */
  tap() { if (!on()) return; tone(880 * (0.975 + Math.random() * 0.05), 0, 0.04, 'sine', 0.05) },
  /** Word card: a word turns over to show its meaning. A quick sine swish up an octave (E5 to E6), then a soft triangle tick at G6. */
  cardOpen() { if (!on()) return; tone(659, 0, 0.08, 'sine', 0.08, 1318); tone(1568, 0.07, 0.05, 'triangle', 0.06) },
  /** Word card: the card closes. The same swish, falling. */
  cardClose() { if (!on()) return; tone(1318, 0, 0.08, 'sine', 0.06, 659) },
  /** The loading screen's toy: a springy triangle glide up a sixth from G4 with a soft sine tick, a whole tone higher for each quick tap (up to 8). */
  squish(step = 0) { if (!on()) return; const f = 392 * Math.pow(2, (Math.min(step, 8) * 2) / 12); tone(f, 0, 0.13, 'triangle', 0.12, f * 1.68); tone(f * 2, 0.02, 0.05, 'sine', 0.04) },
  /** Home: an answer to Pi's "What sounds fun?" picked, a soft pop then a little three-note ta-da as Pi's picks fly in. */
  pick() { if (!on()) return; tone(520, 0, 0.06, 'sine', 0.12, 1040); [659, 784, 988].forEach((f, i) => tone(f, 0.1 + i * 0.07, 0.16, 'triangle', 0.1)) },
  /** Daily Puzzle: the calendar page tears off. Nine tiny sawtooth ticks running up, like perforations giving way. */
  tear() { if (!on()) return; for (let i = 0; i < 9; i++) tone(700 + i * 170, i * 0.026, 0.03, 'sawtooth', 0.025) },
  /** Daily Puzzle: the stamp lands on a solved page. A low falling thump, then a small wooden click. */
  stamp() { if (!on()) return; tone(150, 0, 0.13, 'sine', 0.22, 60); tone(900, 0.02, 0.03, 'square', 0.03) },
  combo() { if (!on()) return; [660, 880, 1100].forEach((f, i) => tone(f, i * 0.05, 0.12, 'triangle', 0.12)) },
  win() { if (!on()) return; [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.09, 0.22, 'triangle', 0.16)) },
  /** An ending: full marks (par, or 3 stars). A short breath, then four triangle notes climbing higher than `win` ever goes (G5 C6 E6 G6) and a sine sparkle on top. */
  perfect() { if (!on()) return; [784, 1046, 1318, 1568].forEach((f, i) => tone(f, 0.12 + i * 0.08, i === 3 ? 0.4 : 0.14, 'triangle', 0.13)); tone(2093, 0.46, 0.5, 'sine', 0.05) },
  /** Results: Pi hits the third star and it flies to the middle. The next step up from the first two, then a soft shimmer running up as it spins (0.6s). */
  thirdStar() { if (!on()) return; sfx.correct(6); for (let i = 0; i < 7; i++) tone(1046 * 2 ** ([0, 2, 4, 7, 9, 12, 14][i] / 12), 0.12 + i * 0.07, 0.12, 'sine', 0.045); hiss(0.1, 0.5, 0.012, 2500, 8000) },
  /** Results: the third star slams back into its place. A deep, round thud with a chime on top; the ending's own notes come over it. */
  starSlam() { if (!on()) return; tone(140, 0, 0.22, 'sine', 0.2, 55); tone(2637, 0.01, 0.5, 'sine', 0.035); hiss(0, 0.1, 0.03, 3000, 700) },
  /** An ending: the board is done. `win`, or `perfect` with full marks. */
  solved(full = false) { if (full) sfx.perfect(); else sfx.win() },
  /** An ending: your own record beaten. One wide leap (C6 to G6), a bell at C7 and a breath of air. Only ever for a new best. */
  newBest() { if (!on()) return; tone(1046, 0, 0.14, 'triangle', 0.13); tone(1568, 0.13, 0.2, 'triangle', 0.13); tone(2093, 0.3, 0.7, 'sine', 0.09); hiss(0.3, 0.25, 0.012, 9000, 3000) },
  /** An ending: a round ran out (a clock, a shift). Two soft notes settling down, C5 to G4: neither a win nor a telling-off. */
  roundOver() { if (!on()) return; tone(523, 0, 0.18, 'triangle', 0.09); tone(392, 0.17, 0.38, 'triangle', 0.09) },
  levelUp() { if (!on()) return; [392, 523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, i * 0.07, 0.25, 'triangle', 0.15)) },
  chest() { if (!on()) return; [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.06, 0.3, 'sine', 0.14)) },
  /** Sum Trail: a soft note each time a number joins the line, a whole tone higher each step. */
  plink(step = 0) { if (!on()) return; tone(392 * Math.pow(2, (Math.min(step, 12) * 2) / 12), 0, 0.09, 'triangle', 0.1) },
  /** Sum Trail: the line pulls back when you lift short of the target. */
  retract() { if (!on()) return; tone(620, 0, 0.14, 'sine', 0.1, 300) },
  /** Sum Trail: a trail at par. Four quick triangle notes up G major (G5 B5 D6 G6), then a soft high sparkle. */
  par() { if (!on()) return; [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.05, 0.14, 'triangle', 0.12)); tone(2093, 0.22, 0.3, 'sine', 0.06) },
  /** Sum Trail: the run climbs a rung. A low square tick, then a triangle note a fourth higher, like a ratchet clicking. */
  tighten() { if (!on()) return; tone(330, 0, 0.06, 'square', 0.05); tone(440, 0.08, 0.16, 'triangle', 0.1) },
  /** Sum Trail: the line reaches par length. A tiny bright ding, once per line. */
  reach() { if (!on()) return; tone(1318, 0, 0.07, 'triangle', 0.06) },
  /** Sum Trail: matching neighbours pop. One short sine blip per pop, gliding up, each a whole tone above the last. */
  twins(count = 1) { if (!on()) return; for (let k = 0; k < Math.min(count, 10); k++) { const f = 660 * Math.pow(2, (k * 2) / 12); tone(f, k * 0.045, 0.07, 'sine', 0.12, f * 1.8) } },
  /** Sum Trail: the board lands after gravity. A soft low thud gliding down. */
  fall() { if (!on()) return; tone(180, 0, 0.09, 'sine', 0.14, 90) },
  /** Sum Trail: a number lands, `at` seconds from now. Each has its own tock: the bigger the number, the heavier and lower. */
  trailTock(v: number, at = 0, k = 1) { if (!on()) return; const f = 820 * 2 ** (-(Math.min(Math.max(v, 1), 12) - 1) * 1.6 / 12); hiss(at, 0.022, 0.08 * k, 4200, 900); tone(f, at, 0.07, 'triangle', 0.13 * k, f * 0.82); tone(f * 2.7, at, 0.025, 'sine', 0.035 * k) },
  /** Sum Trail: the board jumps as a trail clears, `at` seconds from now. A two- or three-number trail is a soft bump; seven or more is a slam. */
  trailJump(len: number, at = 0) { if (!on()) return; const k = Math.min(1, Math.max(0, (len - 2) / 6)); boom(150 - 50 * k, at, 0.12 + 0.24 * k, 0.08 + 0.22 * k, 55); if (k > 0.4) hiss(at, 0.1 + 0.12 * k, 0.05 * k, 1800, 200) },
  /** Sum Trail: the line makes the target exactly. A combination lock's click, then a held hum, a note lower at par. */
  trailLock(atPar = false) { if (!on()) return; tone(2400, 0, 0.018, 'square', 0.04); tone(1500, 0.035, 0.02, 'square', 0.035); hiss(0.035, 0.02, 0.05, 5000, 1500); const f = atPar ? 349 : 392; tone(f, 0.06, 0.6, 'sine', 0.08); tone(f * 2, 0.06, 0.4, 'triangle', 0.025) },
  /** Sum Trail: the line goes past the target. It creaks as it stretches, cracks, and both halves whip back. */
  trailSnap() { if (!on()) return; tone(420, 0, 0.11, 'sawtooth', 0.025, 760); hiss(0.11, 0.035, 0.14, 7000, 2500); tone(1700, 0.11, 0.025, 'square', 0.04); tone(1300, 0.13, 0.13, 'sine', 0.05, 260); tone(1100, 0.15, 0.13, 'sine', 0.045, 240) },
  /** Sum Trail's hunt: the last board drops in with a thud, `at` seconds from now. */
  trailHunt(at = 0) { if (!on()) return; boom(110, at, 0.42, 0.26, 45); hiss(at, 0.12, 0.07, 1400, 150) },
  /**
   * Pour: water runs for `dur` seconds and takes a jug from `f0` to `f1` full.
   * The note is the air still in the jug, so it climbs as the jug fills. It
   * follows only how full the jug is, which is printed under it, never the
   * amount to make, so no jug sounds right before the board is done.
   */
  pourFlow(how: 'fill' | 'pour' | 'empty' | 'serve', dur: number, f0: number, f1: number) {
    if (!on()) return
    const a = airNote(f0), b = airNote(f1), n = Math.max(2, Math.round(dur / 0.065))
    rush(dur, a, b, how === 'fill' ? 0.2 : 0.15); tone(a, 0, dur, 'sine', 0.055, b)
    for (let i = 0; i < n; i++) { const f = a * (b / a) ** (i / n) * (0.9 + Math.random() * 0.3); tone(f, (i / n) * dur + Math.random() * 0.02, 0.045, 'sine', 0.05, f * 1.55) }
    if (how === 'empty') [340, 270, 210].forEach((f, i) => tone(f, dur + 0.05 + i * 0.075, 0.06, 'sine', 0.08, f * 1.5))
  },
  /** Pour: glass picked up, put down, and set on the table when a new board drops in. */
  pourLift() { if (!on()) return; tone(1480, 0, 0.05, 'triangle', 0.05); tone(2230, 0.012, 0.09, 'sine', 0.03) },
  pourDown() { if (!on()) return; tone(980, 0, 0.05, 'triangle', 0.06); hiss(0, 0.03, 0.03, 3000, 800) },
  pourDeal(i: number) { if (!on()) return; tone(620 + i * 90, 0, 0.06, 'triangle', 0.08, 420); tone(2100 + i * 160, 0.01, 0.14, 'sine', 0.03) },
  /** Pour: a jug that can't do that. A dull knock on glass. */
  pourNo() { if (!on()) return; tone(250, 0, 0.09, 'triangle', 0.09, 200); tone(1200, 0, 0.03, 'sine', 0.03) },
  /** Pour: solved. A finger round the rim of one glass after another; full marks adds the highest one and lets it ring. */
  pourWin(stars: number) { if (!on()) return; [523, 659, 784, 1046].slice(0, stars + 1).forEach((f, i) => rim(f, i * 0.11, 0.75 + i * 0.1, 0.075)); if (stars === 3) rim(1568, 0.5, 1.3, 0.06) },
  /** Pour, Flood: a move drips into Pi's bucket, `f` full now. */
  pourDrip(f: number) { if (!on()) return; const n = airNote(f) * 1.5; tone(n, 0, 0.06, 'sine', 0.1, n * 1.6) },
  /** Pour, Flood: the cellar floods a step, heavier the less is left. */
  pourRise(left: number) { if (!on()) return; boom(left <= 2 ? 95 : 130, 0, 0.3, 0.2, 48); rush(0.45, 500, 240, 0.16); [0, 0.09].forEach((t, i) => tone(left <= 2 ? 740 : 520, 0.12 + t, 0.07, 'triangle', 0.05, left <= 2 ? 690 + i * 60 : 470)) },
  /** Pour, Flood: Pi scoops a step out. */
  pourBail() { if (!on()) return; tone(260, 0, 0.3, 'sine', 0.1, 820); [880, 1175].forEach((f, i) => tone(f, 0.3 + i * 0.08, 0.14, 'triangle', 0.09)) },
  /** Pour, Flood: the water is at Pi's nose. Two worried notes, then the rubber ring pops up. */
  pourNose() { if (!on()) return; tone(330, 0, 0.16, 'triangle', 0.1, 262); tone(262, 0.17, 0.3, 'triangle', 0.1, 196); tone(150, 0.72, 0.34, 'sine', 0.14, 620) },
  /** Pour, Flood: the storm comes. Far thunder, and rain. */
  pourStorm() { if (!on()) return; boom(90, 0, 0.5, 0.26, 40); boom(70, 0.32, 0.7, 0.2, 34); hiss(0.1, 1.1, 0.05, 3200, 1400) },
  /** Pour, Trio: "all three" lands after a solve. C-E-G rising 70 ms apart, then held together as a chord. */
  trio() { if (!on()) return; [523, 659, 784].forEach((f, i) => { tone(f, i * 0.07, 0.12, 'triangle', 0.13); tone(f, 0.24, 0.45, 'triangle', 0.1) }) },
  /** Pour: a jug filled exactly to its brim by a pour, a tiny bright ding. */
  brim() { if (!on()) return; tone(1568, 0.05, 0.08, 'triangle', 0.06) },
  /** Pour, Café: an order served. A counter bell: A6 ringing for 0.6 s, with two quieter overtones that die away first. */
  bell() { if (!on()) return; tone(1760, 0, 0.6, 'sine', 0.09); tone(2637, 0, 0.35, 'sine', 0.04); tone(4400, 0, 0.08, 'sine', 0.02) },
  /** Pour golf: the ball drops in the cup. Three tiny clicks rattling on the rim, then a low hollow plonk. */
  cup() { if (!on()) return; [0, 0.055, 0.095].forEach((t, i) => tone(2600 - i * 450, t, 0.025, 'square', 0.03)); tone(300, 0.14, 0.24, 'sine', 0.18, 150) },
  /** Hive: a letter tapped. A short triangle note a whole tone higher per letter already typed, so a long word plays a little run. */
  pluck(n = 0) { if (!on()) return; tone(440 * Math.pow(2, (Math.min(n, 9) * 2) / 12), 0, 0.06, 'triangle', 0.07) },
  /**
   * Trace: a traced word lands. One triangle note per letter, a whole tone higher
   * each and 40 ms apart, in time with the tiles popping along the path, then a
   * soft high C, so a long word sounds longer.
   */
  ripple(n = 3) { if (!on()) return; const k = Math.min(n, 8); for (let i = 0; i < k; i++) tone(523 * Math.pow(2, (i * 2) / 12), i * 0.04, 0.09, 'triangle', 0.09); tone(1046, k * 0.04, 0.18, 'sine', 0.07) },
  /** Fill-in: a word locks into its gap. A low knock and a quick bright click a beat later, like a tile clicking into a frame. */
  snap() { if (!on()) return; tone(180, 0, 0.07, 'sine', 0.12, 120); tone(1320, 0.03, 0.05, 'triangle', 0.06) },
  /** Hive: a found word comes up as a flower in the meadow, a soft pop and a little rising bud note, higher for a longer word. */
  hiveBloom(len: number) { if (!on()) return; const f = 520 * 2 ** (Math.min(Math.max(len - 4, 0), 5) * 2 / 12); hiss(0, 0.03, 0.04, 3000, 900); tone(f, 0.01, 0.12, 'sine', 0.07, f * 1.5); tone(f * 2, 0.06, 0.1, 'sine', 0.025) },
  /** Hive: the pollen falls off the bee, four tiny grains ticking down. */
  hivePollen() { if (!on()) return; [0, 0.05, 0.1, 0.15].forEach((at, i) => tone(1800 - i * 220, at, 0.03, 'sine', 0.03)) },
  /** Hive: a word that uses all seven letters. Seven quick notes up a major scale, then a bright chord. */
  seven() { if (!on()) return; [523, 587, 659, 698, 784, 880, 988].forEach((f, i) => tone(f, i * 0.045, 0.12, 'sine', 0.1)); [1046, 1318, 1568].forEach(f => tone(f, 0.34, 0.5, 'triangle', 0.09)) },
  /** Slide: a quick run of clicks, one per tile in the line that moved. */
  slide(tiles = 1) { if (!on()) return; for (let i = 0; i < Math.min(tiles, 4); i++) tone(760 + i * 90, i * 0.035, 0.04, 'sine', 0.05) },
  /** Slide: a soft thud when a tap can't move anything. */
  bump() { if (!on()) return; tone(200, 0, 0.09, 'sine', 0.09, 140) },
  /** Robots' bumper: a springy bonk, a quick upward glide with a bright tick. */
  bonk() { if (!on()) return; tone(260, 0, 0.14, 'sine', 0.13, 620); tone(1500, 0, 0.03, 'triangle', 0.05) },
  /** Robots' one-way door swinging: two short wooden clicks. */
  swing() { if (!on()) return; tone(900, 0, 0.03, 'square', 0.03); tone(520, 0.05, 0.05, 'triangle', 0.07) },
  /** Robots' portal: a whoosh down into one ring and up out of the other. */
  warp() { if (!on()) return; tone(1200, 0, 0.12, 'sine', 0.08, 300); tone(300, 0.12, 0.16, 'sine', 0.08, 1400) },
  /** Robots' sticky pad: a soft squelch, a low sag with a tiny wet blip. */
  squelch() { if (!on()) return; tone(220, 0, 0.16, 'sine', 0.14, 120); tone(700, 0.05, 0.04, 'triangle', 0.04, 400) },
  /** A robot finds a new piece: a bright little fanfare. */
  found() { if (!on()) return; [523, 784, 1046].forEach((f, i) => tone(f, i * 0.08, 0.16, 'triangle', 0.13)); tone(1568, 0.26, 0.4, 'sine', 0.08) },
  /** Robots: a robot stops against a brick wall, a dull low thud with a gritty knock. */
  thud() { if (!on()) return; tone(150, 0, 0.12, 'sine', 0.16, 90); tone(260, 0.02, 0.05, 'square', 0.03) },
  /** Make 24: a lump of dough comes off the board with a little pull. */
  doughLift() { if (!on()) return; tone(290, 0, 0.08, 'sine', 0.09, 470); hiss(0, 0.03, 0.03, 1400, 500) },
  /** Make 24: a lump lands, lower the more numbers are in it (1 to 4). */
  doughPlop(size = 1) { if (!on()) return; pat(0.08 + size * 0.12) },
  /** Make 24: two lumps lean on each other. */
  doughTouch() { if (!on()) return; tone(410, 0, 0.07, 'sine', 0.09, 330); hiss(0.01, 0.04, 0.04, 1100, 400) },
  /** Make 24: they squash into one, a squelch that closes up. */
  doughSquash() { if (!on()) return; tone(520, 0, 0.16, 'sine', 0.1, 190); tone(240, 0.1, 0.14, 'triangle', 0.07, 330); hiss(0, 0.14, 0.05, 1500, 300) },
  /** Make 24: the wooden stamp comes down. The same for every number: it never says whether that one helps. */
  doughStamp() { if (!on()) return; block(400, 0.9); boom(170, 0, 0.12, 0.2, 80) },
  /** Make 24: undo, the two halves pop apart. */
  doughPart() { if (!on()) return; tone(210, 0, 0.1, 'sine', 0.1, 420); tone(560, 0.07, 0.06, 'sine', 0.07, 700) },
  /** Make 24: the last lump jumps for the scale. A 24 goes much higher. */
  doughLeap(high = false) { if (!on()) return; if (!high) { tone(280, 0, 0.3, 'sine', 0.09, 760); return } tone(240, 0, 0.42, 'sine', 0.1, 1150); tone(1150, 0.42, 0.34, 'sine', 0.07, 420); hiss(0, 0.5, 0.03, 700, 2600) },
  /** Make 24: it lands in the pan, soft dough on thin metal. A 24 lands with all its weight. */
  doughPan(heavy = false) { if (!on()) return; pat(heavy ? 1 : 0.55); coinRing(0.01, heavy ? 1.1 : 0.5); if (heavy) boom(190, 0, 0.3, 0.3, 55) },
  /** Make 24: 24! The shop bell strikes three times, 0.41 s apart as it swings, and each strike climbs a step until the chord is home. */
  doughBell() { if (!on()) return; [[523, 659], [659, 784], [523, 784, 1047, 1319]].forEach((chord, k) => { const at = k * 0.41; tine(2093, at, 0.95 - k * 0.15, 0.9); tone(3140, at, 0.25, 'sine', 0.02); chord.forEach((f, i) => { tone(f, at + 0.02 + i * 0.035, k === 2 ? 0.9 : 0.34, 'triangle', k === 2 ? 0.085 : 0.075) }) }) },
  /** Make 24: the needle stops anywhere else. One sound for all of them, however near. */
  doughMiss() { if (!on()) return; tone(392, 0, 0.14, 'triangle', 0.09, 380); tone(330, 0.15, 0.22, 'triangle', 0.09, 300) },
  /** Make 24: the needle settles on a sum Pi showed you. A nod, not a win. */
  doughNod() { if (!on()) return; tine(784, 0, 0.6, 0.4) },
  /** Nim: a macaron lands, a small hollow biscuit tock, higher the higher up its tower. */
  nimClack(i = 0) { if (!on()) return; tone(430 + i * 38, 0, 0.045, 'triangle', 0.11, 300 + i * 30); tone(1700, 0, 0.012, 'square', 0.015) },
  /** Nim: Ip lands on the table, two soft feet. */
  nimHop() { if (!on()) return; tone(210, 0, 0.07, 'sine', 0.1, 130); tone(240, 0.035, 0.06, 'sine', 0.07, 150) },
  /** Slide's tray: wood on wood, a dry click and the block's own hollow note (`own`, 0 to 1), as loud as the knock was hard. A row of three pushed together makes three of these. */
  slideTock(own: number, k: number, low = 1) { if (!on()) return; const f = (290 + own * 110) * low, v = 0.35 + 0.65 * k; hiss(0, 0.025, 0.11 * v, 4800, 900); tone(f, 0, 0.08, 'triangle', 0.15 * v, f * 0.84); tone(f * 2.7, 0, 0.03, 'sine', 0.045 * v) },
  /** Slide's tray: a block starts to slide, a short breath of wood. */
  slideScrape() { if (!on()) return; hiss(0, 0.09, 0.045, 1500, 500) },
  /** Slide's tray: a block sinks home, a low tock with a note on it that climbs as the board comes together (`done`, 0 to 1). */
  slideHome(done: number) { if (!on()) return; sfx.slideTock(0.3, 0.7, 0.62); sfx.plink(Math.round(done * 12)) },
  /** Slide's tray: a block of a finished row hops and comes down, deep. */
  slideHop(own: number) { if (!on()) return; boom(170, 0, 0.12, 0.2, 80); sfx.slideTock(own, 0.7, 0.7) },
  /** Slide's tray: Pi ducks into its hole, or peeps out of the next one. */
  slidePi(up: boolean) { if (!on()) return; if (up) tone(420, 0, 0.1, 'sine', 0.045, 760); else tone(620, 0, 0.09, 'sine', 0.04, 380) },
  /** Nim: the last macaron gets eaten, four crunches and a swallow. */
  nimMunch() { if (!on()) return; for (let i = 0; i < 4; i++) { tone(330 - i * 25, i * 0.12, 0.045, 'square', 0.05, 150); tone(1300, i * 0.12, 0.02, 'triangle', 0.05, 500) } tone(300, 0.56, 0.12, 'sine', 0.12, 160) },
  /** Nim: candies taken, a short wooden clack for each one (up to 4). */
  take(n = 1) { if (!on()) return; for (let i = 0; i < Math.min(n, 4); i++) { tone(240, i * 0.045, 0.03, 'square', 0.05); tone(720, i * 0.045, 0.05, 'triangle', 0.08) } },
  /** Nim: Ip wins, a soft, slightly cheeky falling three-note tune (gentler than `wrong`). */
  piWins() { if (!on()) return; [659, 523, 392].forEach((f, i) => tone(f, i * 0.12, 0.16, 'triangle', 0.12)) },
  /** Nim: you left Ip with every column even, a tiny worried wobble. */
  gulp() { if (!on()) return; tone(520, 0, 0.12, 'sine', 0.08, 380); tone(400, 0.1, 0.1, 'sine', 0.06, 440) },
  /** Nim: macarons fly off the tower, a soft swish down into your bowl, or up into Pi's. */
  swish(up = false) { if (!on()) return; tone(up ? 500 : 900, 0, 0.18, 'sine', 0.06, up ? 1100 : 380) },
  /** Nim: Ip lights up the macarons it is about to take, a tiny "hmm" blip. */
  aim() { if (!on()) return; tone(660, 0, 0.06, 'triangle', 0.06); tone(880, 0.08, 0.06, 'triangle', 0.06) },
  /** Hex: your hex lands, a short wooden clack falling 420 to 260 Hz with a bright tick on top. */
  hexPlace() { if (!on()) return; tone(420, 0, 0.07, 'sine', 0.14, 260); tone(1320, 0, 0.03, 'triangle', 0.04) },
  /** Hex: pi's hex lands, the same clack a fifth lower, so you can hear whose move it was without looking. */
  hexPiPlace() { if (!on()) return; tone(280, 0, 0.08, 'sine', 0.14, 175); tone(880, 0, 0.03, 'triangle', 0.035) },
  /** Hex: yours lands: a drop of water, higher the longer the chain it joins. */
  hexPlop(size: number) { if (!on()) return; tone(260 + 30 * Math.min(size, 9), 0, 0.09, 'sine', 0.2, 620 + 60 * Math.min(size, 9)); tone(1500, 0.03, 0.04, 'triangle', 0.035) },
  /** Hex: hands join along a chain: one note a friend, climbing. */
  hexJoin(size: number) { if (!on()) return; for (let k = 0; k < Math.min(size, 9); k++) tone(hexNote(4 + k), 0.055 * k, 0.16, 'triangle', 0.1) },
  hexWhoosh() { if (!on()) return; tone(300, 0, 0.3, 'triangle', 0.05, 900) },
  /** Hex: a rival lands: heavy, with their voice on top. */
  hexThud(who: string) { if (!on()) return; tone(150, 0, 0.13, 'sine', 0.26, 60); tone(HEX_VOICE[who] ?? 400, 0.05, 0.09, 'square', 0.03, (HEX_VOICE[who] ?? 400) * 1.25) },
  /** Hex: your way through is cut. */
  hexCut() { if (!on()) return; tone(420, 0, 0.12, 'sawtooth', 0.05, 300); tone(300, 0.1, 0.2, 'sawtooth', 0.05, 170) },
  /** Hex: you block them one step from home. */
  hexSaved() { if (!on()) return; tone(120, 0, 0.16, 'sine', 0.28, 50); [7, 9, 11].forEach((k, i) => tone(hexNote(k), 0.08 + 0.07 * i, 0.22, 'triangle', 0.13)) },
  /** Hex: one step from losing: two heartbeats. */
  hexHeartbeat() { if (!on()) return; [0, 0.18, 0.75, 0.93].forEach((t, i) => boom(i % 2 ? 62 : 78, t, 0.13, 0.3, 45)) },
  /** Hex: one step from winning. */
  hexShimmer() { if (!on()) return; [9, 11, 12, 14].forEach((k, i) => tone(hexNote(k), 0.06 * i, 0.2, 'sine', 0.06)) },
  hexBridge() { if (!on()) return; tone(hexNote(5), 0, 0.14, 'triangle', 0.1); tone(hexNote(8), 0.07, 0.2, 'triangle', 0.1) },
  /** Hex: the star goes from hand to hand. */
  hexPass(k: number) { if (!on()) return; tone(hexNote(3 + k), 0, 0.26, 'triangle', 0.15); tone(hexNote(3 + k) * 2, 0.01, 0.12, 'sine', 0.05) },
  /** Hex: the star goes home, theirs or yours. */
  hexHome(yours: boolean) { if (!on()) return; (yours ? [523, 659, 784, 1047] : [392, 370, 349, 262]).forEach((f, i) => tone(f, 0.09 * i, 0.34, yours ? 'triangle' : 'square', yours ? 0.15 : 0.04)) },
  hexSteal() { if (!on()) return; tone(900, 0, 0.22, 'triangle', 0.12, 240); tone(1200, 0.2, 0.09, 'square', 0.03, 1700) },
  hexShove() { if (!on()) return; tone(180, 0, 0.1, 'square', 0.07, 320); tone(500, 0.08, 0.22, 'sine', 0.13, 180) },
  hexPaint() { if (!on()) return; tone(700, 0, 0.18, 'sine', 0.15, 230); [6, 8, 10].forEach((k, i) => tone(hexNote(k), 0.14 + 0.05 * i, 0.16, 'triangle', 0.08)) },
  hexDouble() { if (!on()) return; tone(hexNote(5), 0, 0.09, 'square', 0.05); tone(hexNote(5), 0.11, 0.09, 'square', 0.05); tone(hexNote(9), 0.22, 0.2, 'triangle', 0.13) },
  hexHello(who: string) { if (!on()) return; const f = HEX_VOICE[who] ?? 400; [1, 1.2, 0.95, 1.35].forEach((m, i) => tone(f * m, 0.09 * i, 0.08, 'square', 0.035, f * m * 1.12)) },
  hexHeartLost() { if (!on()) return; tone(330, 0, 0.1, 'square', 0.07, 200); tone(180, 0.12, 0.25, 'triangle', 0.13, 90) },
  hexNo() { if (!on()) return; tone(200, 0, 0.12, 'triangle', 0.12, 150) },
  /** A coin lands in Balance's plan tree, a bright metal clink. */
  clink() { if (!on()) return; tone(1900, 0, 0.07, 'triangle', 0.06); tone(2600, 0.02, 0.09, 'sine', 0.04) },
  /**
   * Balance, coins on tin trays. Every coin makes the same sound until the
   * fake is caught, and nothing here is told which one that could be.
   */
  /** Balance: a coin picked up, a small blip up. */
  balancePick() { if (!on()) return; tone(620, 0, 0.05, 'triangle', 0.07, 820) },
  /** Balance: a coin hops, a soft swoop. */
  balanceHop() { if (!on()) return; tone(420, 0, 0.12, 'sine', 0.05, 760) },
  /** Balance: a coin lands, on a tray (with a tinny ring) or back in line. The entrance is a quieter line of them. */
  balanceLand(tray = false, vol = 1) { if (!on()) return; coinRing(0, vol); if (tray) { tone(1180, 0, 0.1, 'triangle', 0.035, 1120); tone(420, 0, 0.05, 'triangle', 0.07, 260) } },
  /** Balance: the ends don't match yet, two low knocks. */
  balanceNo() { if (!on()) return; for (const t of [0, 0.13]) tone(330, t, 0.08, 'triangle', 0.12, 220) },
  /** Balance: Pi weighs it up and everyone breathes in. */
  balanceHush() { if (!on()) return; hiss(0, 0.32, 0.035, 600, 2400); tone(330, 0, 0.35, 'sine', 0.045, 520) },
  /** Balance: the trays tremble, a rattle that climbs for 0.2 s and stops dead. */
  balanceShiver() { if (!on()) return; for (let i = 0; i < 6; i++) tone(700 + i * 40, i * 0.032, 0.028, 'triangle', 0.035 + i * 0.008, 560) },
  /** Balance: one tray hits the floor, heavier with more coins on it, and the other flings its coins up. */
  balanceTip(load = 1) { if (!on()) return; const w = Math.min(load, 6) / 6; boom(140 - 30 * w, 0, 0.2 + 0.08 * w, 0.2 + 0.1 * w, 48); tone(880, 0, 0.16, 'triangle', 0.07, 820); tone(1310, 0.02, 0.12, 'triangle', 0.04, 1240); hiss(0, 0.12, 0.12, 1800, 250); tone(300, 0.05, 0.28, 'sine', 0.05, 900) },
  /** Balance: it stays even, two notes rocking to a stop and a breath out. */
  balanceEven() { if (!on()) return; tone(440, 0, 0.28, 'triangle', 0.07); tone(392, 0.28, 0.4, 'triangle', 0.06); hiss(0.1, 0.5, 0.04, 1800, 300) },
  /** Balance: flung coins rattle back down, coin `i` of the heap. */
  balanceHeap(i = 0) { if (on()) coinRing((i % 3) * 0.02, 0.7) },

  // Fill-in's heavy type: words are strips of metal letters.
  /** A strip lifted from the tray: a dull clack and the letters jingling against each other. */
  typePick() { if (!on()) return; clack(0, 0.8); [2380, 2950, 2640].forEach((f, i) => tone(f, 0.02 + i * 0.022, 0.05, 'triangle', 0.02)) },
  /** The hanging strip turns to lie down a gap, or back across. */
  typeTurn() { if (!on()) return; hiss(0, 0.1, 0.025, 1200, 2600); clack(0.08, 0.45) },
  /**
   * One metal letter landing in the grid: a dull knock in the wood and a short
   * tick of metal. Each letter's knock is its own, a little higher or lower, so
   * a seven-letter word sounds like seven things landing.
   */
  typeKnock(k = 0) {
    if (!on()) return
    const f = 165 * 2 ** ((((k * 5) % 7) - 3) / 24) * (0.98 + Math.random() * 0.04)
    boom(f, 0, 0.1, 0.24, f * 0.6); tone(f * 2.9, 0, 0.045, 'triangle', 0.07, f * 2.4); hiss(0, 0.02, 0.07, 6400, 2600)
  },
  /** A crossing letter: two words agree on it, so it rings, a little higher for each crossing in the word. */
  typeRing(n = 0) { if (!on()) return; const f = 1175 * 2 ** ([0, 4, 7, 12][Math.min(n, 3)] / 12); tine(f, 0.01, 0.75, 0.9); tone(f * 2.01, 0.01, 0.4, 'sine', 0.018) },
  /** Two letters that disagree bump heads: two hard clacks and a thud. */
  typeClash() { if (!on()) return; clack(0, 1.6); clack(0.035, 1.2); boom(120, 0, 0.12, 0.16, 70) },
  /** The strip sliding back into the tray: metal scraping along wood. */
  typeSlide() { if (!on()) return; hiss(0, 0.26, 0.04, 2200, 800); [0, 0.09, 0.17].forEach((t, i) => tone(520 - i * 40, t, 0.03, 'triangle', 0.03)); clack(0.27, 0.6) },
  /** The ink roller running over the type. */
  typeInk(dur = 0.9) { if (!on()) return; rush(dur, 700, 420, 0.07); tone(85, 0, dur, 'sine', 0.05, 78) },
  /** The press comes down once on the paper. */
  typePress() { if (!on()) return; boom(92, 0, 0.4, 0.32, 44); clack(0, 1.4); hiss(0.04, 0.3, 0.03, 3200, 1100) },
  /** Balance: a cleared coin sighs. The first few only. */
  balanceFree(i = 0) { if (!on() || i > 3) return; tone(720, 0, 0.16, 'sine', 0.03, 480) },
  /** Balance: the fake tiptoes off. */
  balanceSneak() { if (!on()) return; for (let i = 0; i < 6; i++) tone(i % 2 ? 392 : 349, i * 0.12, 0.05, 'triangle', 0.07) },
  /** Balance: caught! Two bright notes up. */
  balanceCaught() { if (!on()) return; tone(988, 0, 0.09, 'triangle', 0.13); tone(1319, 0.08, 0.2, 'triangle', 0.13) },
  /** Balance: the coins ring one after another, all clear. */
  balanceRings() { if (!on()) return; for (const t of [0, 0.15, 0.3]) coinRing(t, 1.2) },
  /** Balance, solved: the fake rings dull, lead with a thud or hollow with a knock, and the tune comes home to C. Without coaching a whole chord rings over it. */
  balanceSolved(heavy: boolean, full = false) {
    if (!on()) return
    if (heavy) { boom(110, 0, 0.26, 0.3, 45); tone(330, 0, 0.12, 'triangle', 0.14, 300) } else { tone(392, 0, 0.09, 'triangle', 0.18, 370); tone(784, 0, 0.05, 'triangle', 0.08, 700) }
    if (full) { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.24 + i * 0.05, 0.9 - i * 0.05, 'triangle', 0.075)); coinRing(0.5, 1.3); coinRing(0.62, 1.3) }
    else { tone(392, 0.24, 0.16, 'triangle', 0.09); tone(523, 0.4, 0.5, 'triangle', 0.11) }
  },
  /** Balance, lost: another coin pipes up "me!", then two notes fall. */
  balanceMe() { if (!on()) return; tone(660, 0, 0.12, 'triangle', 0.12, 880); tone(440, 0.36, 0.16, 'triangle', 0.1); tone(330, 0.54, 0.34, 'triangle', 0.1, 300) },
  /**
   * Bigger: the seesaw tips. `tip` (0 to 1) is how far apart the sides were and `land` when the heavy end comes down, in seconds.
   * A wooden creak on the way down, a bump that deepens and grows with the streak (`run`), and on a clear right answer (`fling`) a springy boing as the light pal flies.
   */
  compareTip(tip: number, land: number, run = 0, fling = false) {
    if (!on()) return
    const s = Math.min(Math.max(run, 0), 10)
    tone(150, 0, land, 'sawtooth', 0.02, 110)
    tone(170 - 5 * s - 30 * tip, land, 0.16 + 0.1 * tip, 'sine', 0.12 + 0.14 * tip + 0.012 * s, 55)
    if (tip > 0.5) hiss(land, 0.1, 0.06 + 0.12 * tip, 900, 140)
    if (fling) tone(300, land, 0.3, 'sine', 0.08, 900)
  },
  /** A springy hop: Achoo's sneezed friends, and your coin in Balance's plan tree. */
  boing() { if (!on()) return; tone(300, 0, 0.22, 'sine', 0.07, 900) },
  /** Dots: a firefly settles in its room and waits, a chirp on its colour's note. */
  dotsOdd(colour: number) { if (!on()) return; chirp(DOT_NOTES[colour]) },
  /** Dots: a second one of its colour comes and they leave together, a clear ping on the glass and two chirps a third apart. */
  dotsPair(colour: number) { if (!on()) return; const f = DOT_NOTES[colour]; glass(f * 2, 0, 1, 0.42); hiss(0, 0.03, 0.05, 7500, 3000); chirp(f, 0.03, 0.8); chirp(f * 1.25, 0.09, 0.8) },
  /** Dots: only one is left waiting. Two notes that almost agree, so the sound itself trembles. */
  dotsAlone() { if (!on()) return; for (const f of [330, 336]) tone(f, 0.02, 0.6, 'sine', 0.05); tone(660, 0.02, 0.45, 'triangle', 0.014) },
  /** Dots: a group is out. The glass rings a chord that climbs with every group in a row, with one more note for four cards or more. */
  dotsClear(combo = 1, cards = 3) { if (!on()) return; const up = 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][Math.min(Math.max(combo, 1), 8) - 1] / 12); [523, 784, 1047].forEach((f, i) => glass(f * up, i * 0.05, 1.1, 0.5)); if (cards >= 4) glass(1568 * up, 0.16, 0.8, 0.6) },
  /** Dots: new cards land in the grass. */
  dotsDeal(cards: number) { if (!on()) return; for (let i = 0; i < Math.min(cards, 4); i++) { hiss(0.2 + i * 0.05, 0.02, 0.05, 3600, 1200); tone(620 + i * 60, 0.2 + i * 0.05, 0.03, 'triangle', 0.035, 420) } },
  /** Dots: a card is taken back and its fireflies fly home. */
  dotsBack() { if (!on()) return; tone(784, 0, 0.14, 'sine', 0.06, 440) },
  /** Dots: the row of groups is over and the couples leave the branch. */
  dotsLost() { if (!on()) return; [1047, 880, 698, 587].forEach((f, i) => glass(f, 0.06 + i * 0.055, 0.5, 0.14)) },
  /** Dots: the deck has run out and evening falls. Two notes, settling. */
  dotsDusk() { if (!on()) return; glass(659, 0, 0.9, 0.5); glass(494, 0.18, 0.9, 0.8) },
  /** An ending in Dots' own voice: the deck is clear and the lantern rings. Without a hint it rings higher and longer. */
  dotsRing(full = false) { if (!on()) return; [523, 784, 1047, 1319, ...(full ? [1568, 2093] : [])].forEach((f, i) => glass(f, i * 0.09, 1.2, full ? 1.5 : 0.8)) },
  /** Bridges: the proof adds up to an odd number, a soft rising blip with a little bounce. */
  odd(colour = 0) { if (!on()) return; const p = Math.pow(2, colour / 12); tone(520 * p, 0, 0.05, 'triangle', 0.06, 780 * p); tone(780 * p, 0.07, 0.03, 'triangle', 0.03) },
  /** Robots: a short wooden knock (a low thud and a click). */
  knock() { if (!on()) return; tone(210, 0, 0.09, 'sine', 0.14, 120); tone(1400, 0, 0.025, 'triangle', 0.04) },
  /** Roll: a goal check turns green, a bright blip that climbs a major third for each check matched (1 to 3). */
  tick(matched = 1) { if (!on()) return; tone(660 * Math.pow(2, ((Math.min(Math.max(matched, 1), 3) - 1) * 4) / 12), 0, 0.1, 'triangle', 0.1) },
  /** Roll: the die is tossed up into the box, a sine whistle climbing from D4 to A5. */
  rollToss() { if (!on()) return; tone(300, 0, 0.4, 'sine', 0.06, 900) },
  /** Roll: it comes down in the basket, a deep soft flump and a smaller one. */
  rollThud() { if (!on()) return; flump(1.15); flump(0.4, 0.2) },
  /** Roll: Pi puts its weight on the die, a breath of felt. */
  rollLean() { if (!on()) return; hiss(0, 0.09, 0.05, 700, 1300) },
  /** Roll: a leaning die is let go and drops back flat. */
  rollDrop() { if (!on()) return; flump(0.35) },
  /** Roll: the die goes up onto its edge, cloth rubbing on cloth, quicker and higher. */
  rollTip() { if (!on()) return; for (let i = 0; i < 4; i++) hiss(i * 0.045, 0.05, 0.035 + i * 0.008, 900 + i * 180, 500) },
  /** Roll: the stuffed die falls onto its next side. */
  rollLand() { if (!on()) return; flump(1) },
  /** Roll: it tips against a reel or the side of the basket, a flump with a knock of wood in it. */
  rollBlocked() { if (!on()) return; flump(0.6, 0.08); tone(420, 0.08, 0.05, 'triangle', 0.09, 300); tone(640, 0.15, 0.03, 'triangle', 0.04) },
  /** Roll: on gold the wrong way up, it won't go in: a dull flump and a note that sinks. */
  rollMisfit() { if (!on()) return; flump(0.5); tone(260, 0.05, 0.16, 'sine', 0.08, 190) },
  /** Roll: Pi keeps a ball of wool in the air. */
  rollKick() { if (!on()) return; tone(360, 0, 0.07, 'sine', 0.05, 560) },
  /** Roll: two knitting needles. */
  rollClick() { if (!on()) return; tone(1500, 0, 0.02, 'triangle', 0.022); tone(1180, 0.07, 0.02, 'triangle', 0.018) },
  /** Roll: the leap before it goes home, a glide up two octaves. */
  rollLeap() { if (!on()) return; tone(260, 0, 0.4, 'sine', 0.09, 1040) },
  /** Roll: the die drops into its gold socket: a deep slam, then two notes for one star, three for two and five for three. */
  rollHome(stars: number) {
    if (!on()) return
    boom(90, 0, 0.32, 0.42, 34); hiss(0, 0.12, 0.3, 2600, 200); tone(1500, 0, 0.05, 'square', 0.05, 900)
    const notes = stars >= 3 ? [523, 659, 784, 1046, 1318] : stars === 2 ? [523, 659, 784] : [392, 523]
    notes.forEach((f, i) => tone(f, 0.12 + i * 0.075, i === notes.length - 1 ? 0.5 : 0.16, 'triangle', 0.13))
  },
  /** Roll: "Can't be done" was wrong, the sweet stamps its feet: three notes, each lower. */
  rollNope() { if (!on()) return; for (let i = 0; i < 3; i++) tone(260 - i * 25, i * 0.14, 0.1, 'triangle', 0.09, 210 - i * 25) },
  /** Roll: the floor flips into a chessboard, eight little clacks, high and low by turns. */
  rollChess() { if (!on()) return; for (let i = 0; i < 8; i++) tone(500 + (i % 2) * 180, i * 0.045, 0.035, 'triangle', 0.05) },
  /** Roll: one quarter turn counted in the proof, a whole tone higher each time from A4. */
  rollTurn(nth: number) { if (!on()) return; tone(440 * 2 ** (nth / 6), 0, 0.12, 'triangle', 0.12) },
  /** Roll: the proof is done, the die lands with a thud and three bright notes. */
  rollProved() { if (!on()) return; boom(110, 0, 0.24, 0.3, 45); [523, 659, 880].forEach((f, i) => tone(f, 0.08 + i * 0.08, 0.26, 'triangle', 0.11)) },
  /** Roll: one roll back, a short glide down. */
  rollUndo() { if (!on()) return; tone(420, 0, 0.14, 'sine', 0.08, 240) },
  /** Roll: nobody has moved for a while and the sweet yawns, very quietly. */
  rollYawn() { if (!on()) return; tone(300, 0, 0.35, 'sine', 0.035, 480); tone(480, 0.35, 0.8, 'sine', 0.035, 170) },
  /** Roll: the waiting sweet hops on the spot, three tiny taps. */
  rollPatter() { if (!on()) return; for (let i = 0; i < 3; i++) tone(620 - (i % 2) * 120, 0.17 + i * 0.18, 0.025, 'triangle', 0.025) },
  /** Pancakes: one drops onto the plate, a light wet pat with a note a whole tone higher for each. */
  pancakeDeal(nth = 0) { if (!on()) return; pat(0.15 + nth * 0.03); tone(330 * 2 ** (nth / 6), 0, 0.08, 'triangle', 0.05) },
  /** Pancakes: the spatula slides in, a short scrape. */
  pancakeSlide() { if (!on()) return; hiss(0, 0.09, 0.07, 1400, 3400) },
  /** Pancakes: it pulls out with a slap and goes in higher or lower. */
  pancakeSlap() { if (!on()) return; hiss(0, 0.05, 0.1, 3000, 700); tone(300, 0.02, 0.04, 'triangle', 0.06, 180) },
  /** Pancakes: a throw, short and high for a flick, long and low for the whole stack (`load` is 0 to 1). */
  pancakeThrow(load = 0) { if (!on()) return; hiss(0.05, 0.2 + 0.3 * load, 0.1 + 0.1 * load, 2600 - 1700 * load, 500); tone(420 - 240 * load, 0.05, 0.22 + 0.2 * load, 'sine', 0.06, 900 - 380 * load) },
  /** Pancakes: the lot lands, a wet pat that gets lower and longer with its weight, with a boom under the biggest. */
  pancakeSlam(load = 0) { if (!on()) return; pat(0.35 + 0.65 * load); if (load > 0.5) boom(70, 0, 0.3, 0.3, 32) },
  /** Pancakes: Pi lands on top, a pat and a small rising squeak. */
  pancakePlop(load = 0) { if (!on()) return; pat(0.3 + 0.4 * load); tone(520, 0.03, 0.08, 'sine', 0.07, 780) },
  /** Pancakes: the biggest one is home on the plate, a deep pat and the plate ringing. */
  pancakeHome() { if (!on()) return; boom(82, 0, 0.36, 0.36, 34); tone(1180, 0.02, 0.2, 'sine', 0.05); tone(1760, 0.02, 0.12, 'sine', 0.025) },
  /** Pancakes: only the top one, which changes nothing: a hopeful glide up, a flop, and two notes of "oh". */
  pancakeSilly() { if (!on()) return; tone(280, 0, 0.3, 'sine', 0.08, 620); pat(0.1, 0.42); tone(240, 0.55, 0.12, 'triangle', 0.06, 200); tone(200, 0.7, 0.18, 'triangle', 0.06, 150) },
  /** Pancakes: par is used up and it isn't right yet, two worried notes. */
  pancakeSpent() { if (!on()) return; tone(330, 0, 0.12, 'triangle', 0.07, 300); tone(262, 0.13, 0.2, 'triangle', 0.07, 230) },
  /** Pancakes: right, but over par: three notes up. */
  pancakeYum() { if (!on()) return; [523, 659, 784].forEach((f, i) => tone(f, i * 0.08, 0.2, 'triangle', 0.11)) },
  /** Pancakes: the butter falls, a long whistle down. */
  pancakeFall() { if (!on()) return; tone(1500, 0, 0.93, 'sine', 0.05, 340) },
  /** Pancakes: it lands, a pat and five notes up. */
  pancakeButter() { if (!on()) return; pat(0.45); [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.08 + i * 0.075, i === 4 ? 0.5 : 0.16, 'triangle', 0.13)) },
  /** Pancakes: syrup runs down, a slow slide with four glugs. */
  pancakeSyrup() { if (!on()) return; tone(210, 0, 0.9, 'sine', 0.07, 95); for (let i = 0; i < 4; i++) tone(300 - i * 25, 0.12 + i * 0.17, 0.09, 'sine', 0.05, 200 - i * 15) },
  /** Pancakes: the roll call at the end, a note up the major scale for each pancake from the plate up. */
  pancakeCount(nth = 0) { if (!on()) return; const f = 392 * 2 ** ([0, 2, 4, 5, 7, 9, 11, 12, 14][Math.min(nth, 8)] / 12); tone(f, 0, 0.13, 'triangle', 0.12); tone(f * 2, 0, 0.05, 'sine', 0.04) },
  /** Pancakes: the whole stack jumps for joy, a big whoop up with air under it. */
  pancakeLeap() { if (!on()) return; hiss(0.1, 0.4, 0.14, 700, 2600); tone(260, 0.1, 0.45, 'triangle', 0.09, 1046) },
  /** Pancakes: they land again from the plate up, soft pats with a bouncing tune on top. */
  pancakeBop(nth = 0) { if (!on()) return; pat(0.4 - nth * 0.03); tone([523, 659, 784][nth % 3] * (nth > 5 ? 2 : 1), 0, 0.09, 'triangle', 0.09) },
  /** One slips off the spatula and in under the rest: a soft, low pat, hardly higher each time. It says how many have gone, never whether the flip was a good one. */
  pancakeTuck(nth = 0) { if (!on()) return; pat(0.13); tone(230 + nth * 14, 0, 0.07, 'triangle', 0.05, 180) },
  /** Pancakes: a berry drops into the syrup, a small round plip. */
  pancakeBerry(nth = 0) { if (!on()) return; const f = 784 * 2 ** ([0, 2, 4, 7, 9][nth % 5] / 12); tone(f * 0.7, 0, 0.07, 'sine', 0.1, f) },
  /** Pancakes: the strawberry lands on the very top: "ta-da!", two poppers and a high sparkle. */
  pancakeCherry() { if (!on()) return; pat(0.3); hiss(0, 0.12, 0.16, 5000, 900); hiss(0.09, 0.12, 0.12, 5000, 900); tone(784, 0, 0.11, 'triangle', 0.13); [1046, 1318, 1568].forEach(f => tone(f, 0.13, 0.7, 'triangle', 0.09)); [2093, 2637, 3136].forEach((f, i) => tone(f, 0.3 + i * 0.07, 0.25, 'sine', 0.035)) },
  /** Pancakes Orders: a customer's ticket arrives, a quick paper "tick-tick". */
  ticketIn() { if (!on()) return; tone(2093, 0, 0.03, 'square', 0.03); tone(2637, 0.06, 0.03, 'square', 0.03) },
  /** Pancakes Orders: the stack matches the ticket, a desk bell struck twice ("order up!"). */
  orderUp() { if (!on()) return; [0, 0.16].forEach(t => { tone(1568, t, 0.45, 'triangle', 0.13); tone(784, t, 0.3, 'sine', 0.05) }) },
  /** Robots: a robot slides, a short motor whirr that rises and lasts longer the further it goes. */
  whirr(cells = 1) { if (!on()) return; tone(150, 0, Math.min(0.09 + cells * 0.055, 0.42), 'sawtooth', 0.025, 150 + cells * 40) },
  /** Robots: a robot slides into a bumper, a sprung wedge that twangs: a bright pluck that wobbles down. */
  robotTwang() { if (!on()) return; tone(520, 0, 0.22, 'triangle', 0.12, 330); tone(780, 0.01, 0.16, 'sine', 0.05, 560); tone(1600, 0, 0.02, 'square', 0.03) },
  /** Robots: a robot can't move and strains against what stops it, its wheels spinning: a fast low grind. */
  robotStrain() { if (!on()) return; for (let i = 0; i < 6; i++) tone(i % 2 ? 120 : 150, i * 0.04, 0.035, 'sawtooth', 0.03); hiss(0, 0.2, 0.05, 1200, 300) },
  /** Robots: a high five, two hands meeting: a quick dry clap and a bright little ding. */
  robotFive() { if (!on()) return; hiss(0, 0.05, 0.12, 4000, 1800); tone(1320, 0.03, 0.12, 'triangle', 0.08); tone(1760, 0.07, 0.14, 'triangle', 0.06) },
  /** Robots: each robot's own voice (0 Zip chirps high, 1 Bop hums low, 2 Pip trills), lower when it's unhappy. */
  voice(robot = 0, unhappy = false) {
    if (!on()) return
    if (robot === 0) { tone(unhappy ? 700 : 880, 0, 0.07, 'triangle', 0.08, unhappy ? 500 : 1500); if (!unhappy) tone(1320, 0.08, 0.07, 'triangle', 0.07, 1760) }
    else if (robot === 1) { tone(unhappy ? 260 : 330, 0, 0.16, 'sine', 0.12, unhappy ? 170 : 240); if (!unhappy) tone(300, 0.17, 0.12, 'sine', 0.09, 380) }
    else for (let k = 0; k < (unhappy ? 2 : 4); k++) tone(k % 2 ? 1500 : 1180, k * 0.035, 0.03, 'square', 0.025)
  },
  /** Pop: every right bubble popped and no wrong one. A shimmering rise. */
  /** Gate Runner: the crowd grows through a gate, a quick rising pair: a fifth for +, an octave for ×, so you hear which grew more. */
  grow(mult = false) { if (!on()) return; tone(523, 0, 0.08, 'triangle', 0.11); tone(mult ? 1046 : 784, 0.06, 0.12, 'triangle', 0.11) },
  /** Gate Runner: the crowd shrinks through − or ÷, a falling glide, then a few tiny ticks as the stragglers drop off. */
  shrink() { if (!on()) return; tone(620, 0, 0.18, 'sine', 0.1, 260); [880, 760, 640].forEach((f, i) => tone(f, 0.1 + i * 0.045, 0.03, 'triangle', 0.04)) },
  /** Gate Runner: n², a power-up jump of two octaves. */
  square() { if (!on()) return; [392, 784, 1568].forEach((f, i) => tone(f, i * 0.05, 0.1, 'triangle', 0.12)) },
  /** Gate Runner: the wall breaks, a low boom and a crumble of short knocks (win or levelUp follows). */
  crumble() { if (!on()) return; tone(130, 0, 0.25, 'sine', 0.2, 55); [300, 240, 280, 200, 260].forEach((f, i) => tone(f, 0.05 + i * 0.04, 0.04, 'square', 0.035)) },
  /** Gate Runner: a seat fills, a ding a little higher for each one of the same bus. */
  coinLand(i = 0) { if (!on()) return; tone(1320 + i * 90, 0, 0.06, 'triangle', 0.05, 1760 + i * 90) },
  /** Dollar Game: a coin leaves the doorstep, a dry little tick as the house gives. */
  dollarLeave(i = 0) { if (!on()) return; tone(700 - i * 24, 0, 0.05, 'triangle', 0.05, 520 - i * 20); hiss(0, 0.03, 0.03, 3200, 1400) },
  /** Dollar Game: coins roll down the paths, a soft ratchet. */
  dollarRoll() { if (!on()) return; for (let k = 0; k < 5; k++) tone(1500 + (k % 2) * 160, 0.1 + k * 0.045, 0.018, 'triangle', 0.016) },
  /** Dollar Game: a coin clinks on the next doorstep. It climbs with the coin, never with the house, so it can't point at anybody. `paid`: it paid for a patch, which rips off the roof. */
  dollarLand(i = 0, paid = false) { if (!on()) return; const f = 1760 + i * 110; tone(f, 0, 0.09, 'sine', 0.08); tone(f * 1.51, 0.004, 0.14, 'sine', 0.045); tone(f * 2.3, 0, 0.03, 'triangle', 0.03); if (paid) { hiss(0, 0.09, 0.09, 1800, 5200); tone(420, 0, 0.06, 'triangle', 0.05, 760) } },
  /** Dollar Game: a villager slips into debt and the lamp goes out. */
  dollarOut() { if (!on()) return; hiss(0, 0.22, 0.07, 1600, 300); tone(330, 0.02, 0.22, 'sine', 0.09, 196) },
  /** Dollar Game: a villager is out of debt, the latch, the door and a warm two-note hello. */
  dollarDoor() { if (!on()) return; tone(950, 0, 0.02, 'square', 0.02); hiss(0.02, 0.1, 0.035, 900, 1900); tone(659.25, 0.07, 0.14, 'triangle', 0.1); tone(987.77, 0.16, 0.24, 'triangle', 0.1) },
  /** Dollar Game: nobody is in debt and dusk falls, one long breath out. */
  dollarDusk() { if (!on()) return; tone(261.63, 0, 1.3, 'sine', 0.07, 196); tone(392, 0.1, 1.2, 'sine', 0.05, 329.63) },
  /** Dollar Game: the `i`th villager comes to the door, each a step higher. */
  dollarLight(i = 0) { if (!on()) return; const f = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66][i % 7]; tone(f, 0, 0.28, 'triangle', 0.11); tone(f * 2, 0.01, 0.16, 'sine', 0.04) },
  /** Dollar Game: the village cheers, or for three stars it lands on one chord and the band plays a dance. */
  dollarDance(stars = 3) {
    if (!on()) return
    if (stars < 3) { [523.25, 659.25, 783.99].forEach((f, i) => tone(f, i * 0.07, 0.3, 'triangle', 0.1)); for (let k = 0; k < 5; k++) { const f = 420 + ((k * 3) % 7) * 55; tone(f, 0.16 + k * 0.06, 0.09, 'triangle', 0.045, f * 1.4) } return }
    for (const f of [261.63, 329.63, 392, 523.25]) tone(f, 0, 0.9, 'triangle', 0.08); boom(98, 0, 0.3, 0.22, 60)
    const tune = [659, 784, 880, 784, 1047, 880, 784, 659, 587, 659, 784, 1047]; tune.forEach((f, i) => { const t = 0.42 + i * 0.208; tone(f, t, 0.15, 'triangle', 0.085); if (i % 2 === 0) { tone(i % 4 ? 196 : 130.8, t, 0.14, 'triangle', 0.1); hiss(t + 0.104, 0.03, 0.025, 5000, 3000) } })
  },
  /** Dollar Game: "Can't be done", a coin and a patch cancel out. */
  dollarPair(i = 0) { if (!on()) return; tone(880 + (i % 8) * 45, 0, 0.05, 'triangle', 0.07, 660) },
  /** Dollar Game: "Can't be done", what is left over, which will always be there. */
  dollarSum() { if (!on()) return; tone(392, 0, 0.2, 'triangle', 0.12, 370); tone(261.63, 0.18, 0.5, 'triangle', 0.12); boom(110, 0.18, 0.25, 0.16, 80) },
  /** Dollar Game: a villager's voice, pitched by who it is, rising when happy and falling when sad. */
  villager(who = 0, happy = true) {
    if (!on()) return
    const f = 420 + who * 55
    tone(f, 0, 0.07, 'triangle', 0.06, happy ? f * 1.35 : f * 0.75)
    tone(happy ? f * 1.5 : f * 0.7, 0.08, 0.08, 'triangle', 0.05)
  },
  /** Code: a digit goes by on a barrel, a dry click with a wooden knock under it, a little higher for a bigger digit. */
  codeTick(d = 1) { if (!on()) return; tone(1100 + d * 70, 0, 0.025, 'square', 0.026); tone(250 + d * 14, 0, 0.05, 'sine', 0.1, 170) },
  /** Code: a barrel drops into place. */
  codeStop() { if (!on()) return; tone(150, 0, 0.07, 'sine', 0.13, 80); hiss(0, 0.03, 0.05, 1800, 400) },
  /** Code: an owl's wings, two soft beats, or three for a longer way. */
  codeFlap(far = false) { if (!on()) return; hiss(0, 0.09, 0.07, 900, 260); hiss(0.12, 0.08, 0.05, 800, 240); if (far) hiss(0.24, 0.07, 0.03, 700, 220) },
  /** Code: an owl lands, on the branch (which creaks) or on the door. */
  codePerch(door = false) { if (!on()) return; tone(door ? 190 : 230, 0, 0.06, 'sine', 0.12, door ? 90 : 120); if (door) hiss(0, 0.04, 0.05, 1400, 300); else tone(620, 0.03, 0.09, 'triangle', 0.018, 520) },
  /** Code: the ring is pulled, three little ratchet clicks. */
  codePull() { if (!on()) return; [0, 0.035, 0.07].forEach((t, i) => tone(420 + i * 60, t, 0.02, 'square', 0.03)) },
  /** Code: a wrong try. Iron stops dead: a low knock and two notes that don't agree, cut short. */
  codeClank() { if (!on()) return; tone(120, 0, 0.13, 'sine', 0.26, 55); tone(611, 0, 0.16, 'triangle', 0.08); tone(873, 0, 0.12, 'triangle', 0.06); hiss(0, 0.06, 0.16, 3000, 400) },
  /** Code: the bolt slides back. */
  codeBolt() { if (!on()) return; tone(1500, 0, 0.02, 'square', 0.05); tone(700, 0.04, 0.05, 'triangle', 0.12); tone(180, 0.04, 0.08, 'sine', 0.18, 90) },
  /** Code: the door swings out, a creak going up. */
  codeDoor() { if (!on()) return; tone(170, 0, 0.45, 'sawtooth', 0.02, 330); hiss(0, 0.3, 0.03, 700, 2200) },
  /** Code: a digit goes up over the doorway, three notes of a chord one after another. */
  codePlate(i = 0) { if (!on()) return; tone([659, 784, 988][i % 3], 0, 0.14, 'triangle', 0.09) },
  /** Code: somebody knocks from inside. */
  codeKnock() { if (!on()) return; tone(165, 0, 0.06, 'sine', 0.13, 95); hiss(0, 0.025, 0.04, 1000, 300) },
  /** Code: whoever lives behind the door says hello, two quick squeaks up; `leap` is the jump at full marks. */
  codeHello(leap = false) { if (!on()) return; if (leap) tone(420, 0, 0.3, 'sine', 0.1, 1260); else { tone(880, 0, 0.07, 'sine', 0.07, 1100); tone(1100, 0.1, 0.09, 'sine', 0.07, 1480) } },
  /** Code: an owl thinks it over, two soft blips. */
  ponder() { if (!on()) return; tone(600, 0, 0.05, 'sine', 0.05); tone(700, 0.09, 0.05, 'sine', 0.05) },
  /** Code: an owl's hoot, two notes pitched by who it is, rising for yes and falling for no. */
  hoot(who = 0, yes = true) {
    if (!on()) return
    const f = 440 + who * 40
    tone(f, 0, 0.13, 'sine', 0.12, yes ? f * 1.12 : f * 0.92)
    tone(yes ? f * 1.12 : f * 0.9, 0.16, 0.17, 'sine', 0.12, yes ? f * 1.25 : f * 0.72)
  },
  /** Code: an owl ruffles its feathers (dozing off, or annoyed at being asked twice). */
  ruffle() { if (!on()) return; for (let i = 0; i < 3; i++) tone(2200 - i * 300, i * 0.03, 0.03, 'sawtooth', 0.015) },
  /** Code: the owls hoot at the end. Two of them for a code cracked; with full marks the whole parliament, one after another and then held together in harmony. */
  hootChorus(full = false) {
    if (!on()) return
    const all = full ? [440, 554, 659, 880] : [440, 659]
    all.forEach((f, i) => tone(f, i * 0.08, 0.3, 'sine', 0.08, f * 1.06)); if (full) all.forEach(f => tone(f, 0.55, 0.6, 'sine', 0.05))
  },
  /** Mines: a sod comes up, soil tearing and a soft thump, and it rings: one note higher for every proved dig in a row (`note`), and for every sod of a zip (`n`). `size` (0 to 1) is how long the streak is. */
  minesDig(note = 0, n = 0, size = 0) {
    if (!on() || !awake() || (tooSoon() && n)) return
    hiss(0, 0.07, 0.11 + size * 0.05, 1500, 320); boom(150, 0, 0.07, 0.09 + size * 0.05, 90)
    const f = digHz(note + n), v = n ? 0.8 : 1; tone(f, 0, 0.11, 'triangle', 0.1 * v); tone(f * 2, 0, 0.04, 'sine', 0.03 * v)
  },
  /** Mines: a lucky guess. A plain pop that rings no note, after the cell is open and the page has said that it was lucky. */
  minesPop() { if (!on() || !awake() || tooSoon()) return; tone(330, 0, 0.07, 'sine', 0.13, 620) },
  /** Mines: a flag is stuck into the turf, a thunk and a snap of cloth. */
  minesFlag() { if (!on()) return; boom(140, 0, 0.08, 0.16, 80); hiss(0, 0.03, 0.08, 1800, 500); tone(740, 0.03, 0.09, 'triangle', 0.04, 700) },
  /** Mines: a flag is pulled out again. */
  minesUnflag() { if (!on()) return; tone(520, 0, 0.1, 'sine', 0.06, 880) },
  /** Mines: a tap that does nothing, a knuckle on wood. */
  minesNo() { if (!on()) return; tone(190, 0, 0.07, 'triangle', 0.08, 150) },
  /** Mines: a number has all its bombs marked, a tiny sparkle. */
  minesDone() { if (!on()) return; tone(1568, 0, 0.05, 'triangle', 0.05); tone(2093, 0.05, 0.07, 'triangle', 0.04) },
  /** Mines: a fuse fizzes. What comes after it is minesBoom, once everything has held still for a moment. */
  minesFuse() { if (!on()) return; for (let i = 0; i < 9; i++) tone(1600 + (i % 3) * 350, i * 0.05, 0.04, 'sawtooth', 0.011) },
  /** Mines: the bomb goes off, a candy pop with a soft boom under it, and soil pattering down. */
  minesBoom() { if (!on()) return; tone(650, 0, 0.06, 'triangle', 0.1, 1700); boom(120, 0, 0.38, 0.24, 42); hiss(0, 0.22, 0.2, 2400, 200); for (let i = 0; i < 6; i++) tone(1100 + ((i * 331) % 900), 0.18 + i * 0.055, 0.04, 'triangle', 0.028) },
  /** Mines: the n-th bomb turns into a sweet, up the same scale the digs climbed. */
  minesSweet(n = 0) { if (!on()) return; tone(digHz(n % 11) * 2, 0, 0.12, 'triangle', 0.08); hiss(0, 0.05, 0.05, 7000, 3500) },
  /** Mines: a sweet lands in the basket. */
  minesDrop() { if (!on()) return; tone(620, 0, 0.05, 'triangle', 0.07, 420) },
  /** Mines: the garden is clear, and the digging scale comes home. For three stars it goes on up, over a chord, and the mole claps. */
  minesParty(stars = 2) {
    if (!on()) return
    const up = stars === 3 ? [0, 3, 5, 8, 10] : [0, 3, 5]; up.forEach((n, i) => { tone(digHz(n), i * 0.08, 0.28, 'triangle', 0.09) }); tone(196, up.length * 0.08, 0.5, 'triangle', 0.1); tone(392, up.length * 0.08, 0.5, 'triangle', 0.08)
    if (stars === 3) { for (const f of [493.88, 587.33, 783.99]) tone(f, 0.4, 0.7, 'triangle', 0.06); for (let k = 0; k < 4; k++) hiss(0.62 + k * 0.17, 0.03, 0.1, 2200, 900) }
  },
  /** Mines: out of hearts, two low notes settling. */
  minesLost() { if (!on()) return; tone(392, 0, 0.2, 'triangle', 0.08); tone(293.66, 0.18, 0.34, 'triangle', 0.08) },
  /** Gears and One lie: a tooth or a card pops, a quick wet upward flick and a tiny bright tick, a semitone higher per step. */
  pop(run = 0) { if (!on()) return; const p = Math.pow(2, Math.min(run, 12) / 12); tone(520 * p, 0, 0.07, 'sine', 0.16, 1050 * p); tone(2100 * p, 0.01, 0.025, 'triangle', 0.04) },
  /** Pop: a bubble bursts and somebody is out. A watery flick up onto the next note of a five-note tune, climbing as the streak grows. A golden one adds three little bells. */
  popOut(run = 1, golden = false) { if (!on()) return; const f = popNote(run - 1); tone(f * 0.62, 0, 0.075, 'sine', 0.17, f * 1.25); tone(f, 0.05, 0.13, 'triangle', 0.07); hiss(0, 0.05, 0.05, 5200, 2200); if (golden) [2, 3, 4].forEach((k, i) => tone(f * k, 0.1 + i * 0.05, 0.12, 'sine', 0.045)) },
  /** Pop: they reach the shoal, a tiny blip. */
  popJoin() { if (!on()) return; tone(1180, 0, 0.035, 'sine', 0.025, 1500) },
  /** Pop: a bubble that didn't fit, a dull thud with a note that droops. */
  popThud() { if (!on()) return; boom(150, 0, 0.2, 0.24, 62); hiss(0, 0.07, 0.08, 900, 260); tone(294, 0.1, 0.24, 'triangle', 0.09, 233) },
  /** Pop: whoever was in it swims off in a huff. */
  popHuff() { if (!on()) return; hiss(0, 0.16, 0.05, 1500, 500); tone(240, 0, 0.12, 'triangle', 0.04, 190) },
  /** Pop: a right one got away, a face squeaking against the glass. */
  popPress() { if (!on()) return; tone(1050, 0, 0.09, 'triangle', 0.05, 1320); tone(1320, 0.09, 0.22, 'triangle', 0.06, 620) },
  /** Pop: the bubbles left over go, three small fizzes. */
  popFizz() { if (!on()) return; [0, 0.05, 0.09].forEach((t, i) => tone(700 - i * 90, t, 0.04, 'sine', 0.035, 900 - i * 90)) },
  /** Pop: a clean wave, the shoal swims past: a rush of water under a tune that climbs. */
  popLoop() { if (!on()) return; hiss(0, 0.9, 0.05, 700, 3000); [0, 2, 4, 5, 7, 9].forEach((n, i) => tone(popNote(n), 0.05 + i * 0.075, 0.22, 'triangle', 0.075)) },
  /** Pop: out of hearts, the last bubbles sink: three glugs, each lower. */
  popSink() { if (!on()) return; [330, 262, 196].forEach((f, i) => { tone(f, 0.15 + i * 0.26, 0.2, 'sine', 0.15, f * 0.72); tone(f * 2.4, 0.13 + i * 0.26, 0.05, 'sine', 0.05, f * 3.4) }) },
  /** Pop: a finger in plain water, one small plip. */
  popMiss() { if (!on()) return; tone(420, 0, 0.05, 'sine', 0.04, 300) },
  /** Pop: a new rule and a new batch, two bubbly rising blips like bubbles leaving a wand. */
  wave() { if (!on()) return; tone(440, 0, 0.09, 'sine', 0.1, 660); tone(660, 0.09, 0.11, 'sine', 0.1, 990) },
  /** A little "wheee" that glides up about an octave, a touch higher for each row. */
  wheee(row = 0) { if (!on()) return; const f = 640 + row * 60; tone(f, 0, 0.16, 'triangle', 0.06, f * 2.1) },
  /** Wrap: a gumdrop's voice, a squeaky blip pitched by its row; it rises when happy and droops when worried. */
  gum(row = 0, happy = true) {
    if (!on()) return
    const f = 700 + row * 70
    tone(f, 0, 0.06, 'square', 0.025, happy ? f * 1.3 : f * 0.8)
    tone(happy ? f * 1.5 : f * 0.75, 0.07, 0.07, 'triangle', 0.05, happy ? f * 1.7 : f * 0.6)
  },
  /** Wrap: a line hops a square over the sand, a soft pat for each. */
  wrapHop(n = 3) { if (!on()) return; for (let i = 0; i < n; i++) { tone(330 + i * 26, i * 0.022, 0.035, 'sine', 0.05, 250); hiss(i * 0.022, 0.025, 0.018, 1500, 800) } },
  /** Wrap: somebody dives down a burrow, a squeal that goes muffled as they drop. */
  wrapDive(row = 0) { if (!on()) return; const f = 640 + row * 60; tone(f, 0, 0.09, 'triangle', 0.06, f * 1.9); tone(f * 0.9, 0.09, 0.16, 'sine', 0.035, f * 0.45); hiss(0.05, 0.12, 0.03, 1400, 350) },
  /** Wrap: they pop up at the other end, a cork out of the sand. */
  wrapPop(row = 0) { if (!on()) return; const f = 420 + row * 40; tone(f, 0, 0.06, 'sine', 0.09, f * 2.3); hiss(0, 0.05, 0.03, 2600, 1200) },
  /** Wrap: somebody is in their own dish, clay set down on glaze. Pitched by family, never by how many are home, or it would say which move is best. */
  wrapHome(row = 0) { if (!on()) return; const f = 523.25 + row * 65; tone(f, 0, 0.1, 'triangle', 0.1); tone(f * 2.76, 0, 0.05, 'sine', 0.035) },
  /** Wrap: a whole line is home, its family rattles off three notes together. */
  wrapFamily(row = 0) { if (!on()) return; const f = 523.25 * Math.pow(2, (row * 2) / 12); [1, 1.26, 1.5].forEach((k, i) => { tone(f * k, i * 0.07, 0.13, 'triangle', 0.1); tone(f * k * 2, i * 0.07, 0.05, 'square', 0.014, f * k * 2.5) }) },
  /** Wrap: everybody is home and giggles, all over the place. For three stars they giggle in tune, and it ends on a chord. */
  wrapWon(full = false) {
    if (!on()) return
    if (!full) { for (let i = 0; i < 6; i++) { const f = 620 + ((i * 3) % 5) * 83; tone(f, i * 0.085, 0.07, 'triangle', 0.07, f * 1.35) } tone(523.25, 0.54, 0.35, 'triangle', 0.1); tone(392, 0.54, 0.35, 'triangle', 0.08); return }
    const tune = [523.25, 659.25, 783.99, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5]
    tune.forEach((f, i) => { const t = i * 0.13; for (const o of [0, 0.05]) tone(f * (o ? 1.5 : 1), t + o, 0.07, 'triangle', o ? 0.045 : 0.09, f * (o ? 1.6 : 1.12)); if (i % 3 === 0) boom(110, t, 0.14, 0.12, 80) })
    for (const f of [523.25, 659.25, 783.99, 1046.5, 2093]) tone(f, 1.2, 0.9, 'triangle', f > 2000 ? 0.035 : 0.075)
  },
  /** Ladder: a letter tile turns over like a split-flap board, two tiny clicks and a soft card thud, a little lower for each letter along. */
  flap(i = 0) { if (!on()) return; tone(1900 - i * 80, 0, 0.018, 'square', 0.03); tone(1300 - i * 60, 0.024, 0.018, 'square', 0.025); tone(260, 0.012, 0.05, 'sine', 0.08, 160) },
  /** Ladder: a new rung slots into the rails, a dry wooden knock that sits a little higher for each rung up. */
  rungKnock(step = 0) { if (!on()) return; const n = Math.min(step, 12); hiss(0, 0.025, 0.07, 2600, 700); tone(240 + n * 9, 0, 0.07, 'triangle', 0.12, 150 + n * 6); tone(115, 0, 0.11, 'sine', 0.13, 60) },
  /** Ladder: a rung that isn't a word snaps, a dry crack, the two halves falling away, and Pi's hand catching the rung below. */
  rungSnap() { if (!on()) return; hiss(0, 0.05, 0.13, 4200, 1300); tone(880, 0, 0.03, 'square', 0.035, 320); tone(330, 0.06, 0.2, 'triangle', 0.06, 110); tone(170, 0.26, 0.07, 'sine', 0.11, 130) },
  /** Ladder: Pi plants a flag on the goal, a thud into the ground, the cloth flapping open, and one bright note. */
  flagPlant() { if (!on()) return; boom(150, 0, 0.12, 0.16, 60); hiss(0.08, 0.22, 0.045, 1800, 3200); tone(1046, 0.14, 0.3, 'triangle', 0.07) },
  /** Ladder, opposite ladders: a pair is dealt, a low note for the start word and the octave above for its opposite (G4 then G5). */
  pair() { if (!on()) return; tone(392, 0, 0.14, 'triangle', 0.12); tone(784, 0.12, 0.2, 'triangle', 0.12) },
  /** Ladder, opposite ladders: the two words meet on a solve, the pair's two notes again and then a C chord. */
  meet() { if (!on()) return; tone(392, 0, 0.1, 'triangle', 0.12); tone(784, 0.08, 0.1, 'triangle', 0.12); [523, 784, 1046].forEach(f => tone(f, 0.2, 0.4, 'triangle', 0.09)) },
  /** Ladder relays: the goal is handed on and you step up a floor of the tower, a quick rising G4 B4 D5 and a soft floor thud. */
  floorUp() { if (!on()) return; [392, 494, 587].forEach((f, i) => tone(f, i * 0.06, 0.1, 'triangle', 0.1)); tone(180, 0.18, 0.12, 'sine', 0.14, 110) },
  /** Ladder relays: a relay is done, one note per leg up a scale (bright for a leg at par, soft for one over), then a C chord. */
  relayDone(atPar: readonly boolean[]) {
    if (!on()) return
    const scale = [523, 587, 659, 784, 880]
    atPar.forEach((p, i) => tone(scale[i % scale.length], i * 0.11, 0.14, p ? 'triangle' : 'sine', p ? 0.11 : 0.05))
    ;[523, 659, 784, 1046].forEach(f => tone(f, atPar.length * 0.11 + 0.08, 0.5, 'triangle', 0.08))
  },
  /** A proof lands ("Can't be done" was right): a low note, a fourth up, then a held fifth, like a lock clicking shut. */
  proved() { if (!on()) return; tone(392, 0, 0.12, 'triangle', 0.12); tone(523, 0.1, 0.12, 'triangle', 0.12); tone(784, 0.2, 0.4, 'sine', 0.12, 800) },
  /** Sprint: a new kind of card turns over, two quick soft notes. */
  flip() { if (!on()) return; tone(380, 0, 0.05, 'sine', 0.08); tone(560, 0.05, 0.06, 'sine', 0.08) },
  /** Sprint: a boss sum arrives, three low growls. */
  boss() { if (!on()) return; [196, 147, 196].forEach((f, i) => tone(f, i * 0.12, 0.18, 'sawtooth', 0.06)) },
  /** Sprint: a twist starts, a quick rising fanfare. */
  twist() { if (!on()) return; [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.05, 0.1, 'square', 0.05)) },
  /** Curtain: one card turns over, a tiny high flick (a little higher for each card along, so a wave of them runs up). */
  curtainFlick(i = 0) { if (!on()) return; tone(1200 + i * 40, 0, 0.05, 'sine', 0.05, 700) },
  /** Curtain: a neighbour swap, two quick ticks, low then high, like two cards trading places. */
  curtainSwap() { if (!on()) return; tone(620, 0, 0.05, 'triangle', 0.09); tone(830, 0.045, 0.05, 'triangle', 0.09) },
  /** Curtain: Reverse all, a quick whirl up and back down. */
  curtainRev() { if (!on()) return; tone(420, 0, 0.12, 'triangle', 0.09, 900); tone(900, 0.12, 0.12, 'triangle', 0.08, 420) },
  /** Curtain: the one peek, a little "ooh" up, and back down as the cards turn over again 1.25 s later. */
  curtainPeek() { if (!on()) return; tone(660, 0, 0.12, 'sine', 0.08, 990); tone(990, 0.5, 0.14, 'sine', 0.07, 660) },
  /** Curtain: a short drumroll before the reveal, square ticks every 35 ms getting louder. */
  drumroll(ms = 600) { if (!on()) return; for (let t = 0; t < ms / 1000; t += 0.035) tone(95 + Math.random() * 20, t, 0.03, 'square', 0.015 + t * 0.06) },
  /** Curtain: a right reveal, "ta-da": a G, then C-E-G held together with a bright sparkle on top. */
  tada() { if (!on()) return; tone(392, 0, 0.16, 'triangle', 0.13); [523, 659, 784].forEach(f => tone(f, 0.14, 0.55, 'triangle', 0.1)); tone(1568, 0.2, 0.25, 'sine', 0.06) },
  /** Curtain: a wrong reveal, a soft two-note "wah-wah", gentler than `wrong`. */
  womp() { if (!on()) return; tone(330, 0, 0.24, 'triangle', 0.11, 290); tone(262, 0.24, 0.42, 'triangle', 0.11, 196) },
  /** Curtain: Ip or Pi says something, a few blips of babble, as many as the line is long. Ip is low and buzzy, Pi high and round. */
  curtainSay(who: 'ip' | 'pi', letters: number, feel?: 'sad' | 'cross' | 'proud' | 'cheeky') {
    if (!on()) return
    // Pi's voice sinks and slows when it is sad, and comes low and clipped when it is cross.
    if (feel === 'sad') { [600, 540, 470, 390].forEach((p, i) => { tone(p, i * 0.17, 0.16, 'triangle', 0.055, p * 0.86) }); return }
    if (feel === 'cross') { [430, 500, 430, 560, 400].forEach((p, i) => { tone(p, i * 0.075, 0.055, 'square', 0.022, p * 0.8) }); return }
    const f = who === 'ip' ? 250 : 620; for (let i = 0; i < Math.min(7, 2 + Math.round(letters / 7)); i++) { const p = f * [1, 1.18, 0.92, 1.26, 1.05, 0.88, 1.15][i]; tone(p, i * 0.085, 0.07, who === 'ip' ? 'sawtooth' : 'triangle', who === 'ip' ? 0.028 : 0.06, p * (who === 'ip' ? 0.86 : 1.14)) }
  },
  /** Curtain: heavy velvet sliding open. */
  curtainCloth() { if (!on()) return; hiss(0, 0.55, 0.09, 500, 1800); hiss(0.1, 0.4, 0.045, 2600, 700) },
  /** Curtain: the audience claps, longer and thicker with more stars. */
  curtainClap(stars = 1) { if (!on()) return; const s = 0.7 + stars * 0.45, many = 10 + stars * 14; for (let i = 0; i < many; i++) { const t = (i / many) * s; hiss(t + Math.random() * 0.05, 0.03, 0.05 * (1 - (t / s) * 0.7), 1500 + Math.random() * 900, 900) } },
  /** Curtain: with full marks Ip's hat flies over to Pi, a whistle up and a soft pop. */
  curtainHat() { if (!on()) return; tone(520, 0, 0.42, 'sine', 0.08, 1240); tone(880, 0.55, 0.1, 'triangle', 0.12, 1320) },
  /** Curtain, Ip's trick starts: a sparkly rising run over a soft whoosh ("abracadabra"). */
  curtainAbra() { if (!on()) return; [1046, 1318, 1568, 2093].forEach((f, i) => tone(f, i * 0.06, 0.18, 'sine', 0.07)); tone(300, 0, 0.35, 'sine', 0.05, 900) },
  /** Curtain, the stage lights go down for Ip's trick: a switch click and a low thump. */
  curtainLights() { if (!on()) return; tone(1800, 0, 0.02, 'square', 0.02); tone(120, 0.01, 0.2, 'sine', 0.14, 70) },
  /** Curtain, a drum hit under each of Ip's moves. */
  curtainHit() { if (!on()) return; tone(150, 0, 0.12, 'sine', 0.2, 80); tone(95, 0, 0.05, 'square', 0.03) },
  /** Curtain, Ip's trick is over and your turn starts: two rising notes. */
  curtainYours() { if (!on()) return; tone(784, 0, 0.1, 'triangle', 0.1); tone(1175, 0.09, 0.18, 'triangle', 0.1) },
  /** Sprint: the level steps up, a short major arpeggio (lighter than levelUp, which is for XP levels). */
  stepUp() { if (!on()) return; [523, 659, 784].forEach((f, i) => tone(f, i * 0.07, 0.12, 'triangle', 0.1)) },
  /** Checkout: the segment under your finger changes, a tiny tick. */
  checkoutAim() { if (!on()) return; tone(880, 0, 0.03, 'sine', 0.03) },
  /** Checkout: let go off the board. The dart shakes its head: two small falling notes. */
  checkoutOff() { if (!on()) return; tone(240, 0, 0.06, 'triangle', 0.08, 200); tone(220, 0.09, 0.06, 'triangle', 0.07, 180) },
  /** Checkout: a dart leaves your hand, a rising swish. */
  checkoutThrow() { if (!on()) return; hiss(0, 0.2, 0.09, 700, 3200) },
  /** Checkout: a dart sticks. A low thock with a wooden knock, and a bright click on a treble or double. */
  checkoutStick(ring: 'S' | 'D' | 'T' = 'S') { if (!on()) return; tone(190, 0, 0.09, 'sine', 0.3, 80); tone(520, 0, 0.03, 'triangle', 0.1, 300); hiss(0, 0.05, 0.16, 2400, 300); if (ring !== 'S') tone(ring === 'T' ? 2400 : 2000, 0.01, 0.06, 'triangle', 0.05) },
  /** Checkout: two darts in the same place knock together. */
  checkoutClink() { if (!on()) return; tone(3100, 0, 0.09, 'triangle', 0.05); tone(4200, 0.03, 0.12, 'sine', 0.04) },
  /** Checkout: a dart's points land on the lift's roof. The more there are, the lower the thud. */
  checkoutWeigh(points: number) { if (!on()) return; tone(260 - points * 2.2, 0, 0.12, 'sine', 0.22, 70); tone(900 - points * 6, 0, 0.03, 'square', 0.03) },
  /** Checkout: the lift sinks for `dur` seconds, a falling hum. */
  checkoutSink(dur: number) { if (!on()) return; tone(420, 0, dur, 'triangle', 0.05, 210) },
  /** Checkout: the lift stops. A soft bump and its bell. */
  checkoutStop() { if (!on()) return; tone(110, 0, 0.12, 'sine', 0.2, 55); tone(1318, 0.03, 0.25, 'sine', 0.05) },
  /** Checkout: the key flies to the lock, three quick jingles. */
  checkoutKey() { if (!on()) return; [2093, 2637, 2349].forEach((f, i) => tone(f, i * 0.045, 0.07, 'triangle', 0.05)) },
  /** Checkout: the lock springs open, click-clack. */
  checkoutUnlock() { if (!on()) return; tone(1200, 0, 0.03, 'square', 0.06, 700); tone(500, 0.05, 0.05, 'square', 0.06, 260); hiss(0.05, 0.06, 0.12, 3000, 600) },
  /** Checkout: Pi is out. At par C-E-G-C-E over a breath of crowd, over par only two notes. */
  checkoutHome(atPar: boolean) { if (!on()) return; const n = atPar ? [523, 659, 784, 1046, 1318] : [523, 659]; n.forEach((f, i) => tone(f, i * 0.07, i === n.length - 1 ? 0.5 : 0.14, 'triangle', 0.12)); if (atPar) hiss(0.05, 0.7, 0.05, 2600, 900) },
  /** Checkout: too many points, and the lift squashes the spring under the shaft. */
  checkoutUnder() { if (!on()) return; tone(95, 0, 0.2, 'sine', 0.4, 38); hiss(0, 0.12, 0.2, 900, 150) },
  /** Checkout: the spring throws it back up, a slide whistle over a wobble. */
  checkoutBoing() { if (!on()) return; tone(260, 0, 0.42, 'sine', 0.13, 1300); for (let i = 0; i < 5; i++) tone(170 + i * 45, i * 0.07, 0.07, 'triangle', 0.09, 240 + i * 55) },
  /** Checkout: at the bottom with no key. The gate rattles. */
  checkoutLocked() { if (!on()) return; for (let i = 0; i < 4; i++) tone(i % 2 ? 900 : 700, i * 0.045, 0.03, 'square', 0.05, 420); tone(130, 0, 0.1, 'sine', 0.2, 80) },
  /** Checkout: stuck one point above the ground, an oh-no in two notes. */
  checkoutShort() { if (!on()) return; tone(330, 0, 0.12, 'triangle', 0.1, 300); tone(300, 0.16, 0.3, 'triangle', 0.1, 210) },
  /** Checkout: a dart drops out of the board, each one a little lower. */
  checkoutSpill(nth: number) { if (!on()) return; tone(420 - nth * 60, 0.12, 0.05, 'triangle', 0.07, 200) },
  /** Checkout: the gate slams shut and locks. */
  checkoutSlam() { if (!on()) return; tone(210, 0, 0.1, 'square', 0.07, 90); tone(1500, 0, 0.12, 'triangle', 0.05, 1200); hiss(0, 0.07, 0.18, 2600, 300) },
  /** Checkout: the lift runs off with Pi for `dur` seconds, a rising hum. */
  checkoutUp(dur: number) { if (!on()) return; tone(210, 0, dur, 'triangle', 0.045, 520) },
  /** Checkout: Pi stamps, because the score can be done. */
  checkoutNope() { if (!on()) return; for (let i = 0; i < 3; i++) tone(260 - i * 25, i * 0.12, 0.09, 'triangle', 0.1, 210 - i * 25) },
  /** Checkout: Pi yawns while you think, very quietly. */
  checkoutYawn() { if (!on()) return; tone(300, 0, 0.3, 'sine', 0.025, 460); tone(460, 0.3, 0.6, 'sine', 0.025, 180) },
  /** Shopkeeper: the change is handed over, the till's ka-ching: two square ticks (the drawer), then C6 and G6 bells. */
  kaching() { if (!on()) return; tone(2600, 0, 0.03, 'square', 0.03); tone(2200, 0.05, 0.03, 'square', 0.03); tone(1046, 0.1, 0.4, 'triangle', 0.13); tone(1568, 0.1, 0.5, 'sine', 0.07) },
  /** Shopkeeper: a customer runs out of patience and walks off, a falling sigh (A4 to D4). */
  huff() { if (!on()) return; tone(440, 0, 0.12, 'sine', 0.1); tone(294, 0.1, 0.25, 'sine', 0.1) },
  /** Shopkeeper: a coin drops into the customer's slots, a clink and a pluck that climbs a whole tone with each coin (from G4). */
  shopSlot(k = 0) { if (!on()) return; tone(1900, 0, 0.06, 'triangle', 0.05); tone(392 * 2 ** ((Math.min(k, 9) * 2) / 12), 0.02, 0.13, 'triangle', 0.12) },
  /** Shopkeeper: a coin isn't what the customer asked for, a soft low "nuh-uh". */
  shopNo() { if (!on()) return; tone(300, 0, 0.11, 'triangle', 0.12, 260); tone(240, 0.14, 0.16, 'triangle', 0.12, 200) },
  /** Shopkeeper: Mr Fuss's monocle pops out at a 5, two falling glassy tinks. */
  shopMonocle() { if (!on()) return; tone(2300, 0, 0.09, 'sine', 0.08, 1500); tone(1700, 0.13, 0.12, 'sine', 0.05, 1200) },
  /** Shopkeeper: Pip's propeller lifts off, seven quick rising flutters after the ka-ching. */
  shopFly() { if (!on()) return; for (let k = 0; k < 7; k++) tone(240 + k * 60, 0.5 + k * 0.09, 0.09, 'triangle', 0.07, 320 + k * 70) },
  /** Shopkeeper: the twins high-five, two little voices giggling in turn. */
  shopTwins() { if (!on()) return; for (let k = 0; k < 6; k++) tone(k % 2 ? 1046 : 784, 0.45 + k * 0.08, 0.07, 'triangle', 0.08, k % 2 ? 1175 : 880) },
  /** Shopkeeper: the Queen approves, a tiny trumpet call (G G G C). */
  shopRoyal() { if (!on()) return; [[392, 0.45, 0.09], [392, 0.57, 0.09], [392, 0.69, 0.09], [523, 0.81, 0.4]].forEach(([f, t, d]) => { tone(f, t, d, 'square', 0.035); tone(f * 1.5, t, d, 'triangle', 0.06) }) },
  /** Shopkeeper: Bea's bus, a small two-note horn, beep beep. */
  shopBus() { if (!on()) return; [0.45, 0.63].forEach(t => { tone(466, t, 0.12, 'square', 0.03); tone(587, t, 0.12, 'square', 0.025) }) },
  /** Boss Battle: a hit lands, a low thump and a short swipe, with a bright ping on a very fast one. */
  bossHit(speed: 'plain' | 'fast' | 'fast2' = 'plain') { if (!on()) return; thump(speed) },
  /** Boss Battle: a hit on the weak spot, the thump, then three quick notes up (G-C-E). */
  bossWeak() { if (!on()) return; thump('fast'); [784, 1046, 1318].forEach((f, i) => tone(f, 0.05 + i * 0.04, 0.1, 'triangle', 0.09)) },
  /** Boss Battle: a shielded hit, a metal clank, high and short, with almost no thump. */
  bossClank() { if (!on()) return; tone(1250, 0, 0.06, 'square', 0.035); tone(1800, 0.01, 0.14, 'triangle', 0.05, 1500); tone(150, 0, 0.05, 'sine', 0.08) },
  /** Boss Battle: the red bar is nearly full, a low growl that rises. */
  bossWindup() { if (!on()) return; tone(110, 0, 0.6, 'sawtooth', 0.03, 220) },
  /** Boss Battle: the boss strikes you, a falling swoosh and a heavy thud. */
  bossStrike() { if (!on()) return; tone(320, 0, 0.25, 'sawtooth', 0.05, 80); tone(90, 0.06, 0.28, 'sine', 0.22, 50) },
  /** Boss Battle: a boss is beaten, four notes tumbling down, then a soft flop. */
  bossKo() { if (!on()) return; [523, 440, 349, 262].forEach((f, i) => tone(f, i * 0.09, 0.14, 'triangle', 0.11)); tone(200, 0.4, 0.4, 'sine', 0.12, 60) },
  /** Boss Battle: the combo grows, a ping that climbs a semitone with each link. */
  bossCombo(n = 2) { if (!on()) return; tone(660 * Math.pow(2, Math.min(n, 10) / 12), 0, 0.09, 'triangle', 0.08) },
  /** Boss Battle: the combo breaks, a short slide down. */
  bossComboBreak() { if (!on()) return; tone(440, 0, 0.2, 'triangle', 0.07, 160) },
  /** Boss Battle: a parry chance, two sharp alarm beeps. */
  bossParryCall() { if (!on()) return; tone(1046, 0, 0.07, 'square', 0.04); tone(1046, 0.11, 0.07, 'square', 0.04) },
  /** Boss Battle: a parry, a bright ring, then the counter hit. */
  bossParry() { if (!on()) return; tone(2093, 0, 0.3, 'triangle', 0.08, 1760); tone(1568, 0.02, 0.22, 'sine', 0.06); thump('fast2') },
  /** Boss Battle: up a floor of the tower, four quick rising notes (C5 E5 G5 C6). */
  bossClimb() { if (!on()) return; [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.06, 0.09, 'triangle', 0.09)) },
  /** Boss Battle: a new boss look joins your collection, a sparkle (E6 G6 C7) over a soft G5. */
  bossCollect() { if (!on()) return; tone(784, 0, 0.35, 'sine', 0.05); [1318, 1568, 2093].forEach((f, i) => tone(f, 0.04 + i * 0.05, 0.12, 'sine', 0.07)) },
  /** Pattern: the note of one pad. Pentatonic, rising to the right and up the grid, so every pattern plays as a short tune. */
  patternNote(r: number, c: number, n: number) { if (!on()) return; tone(220 * Math.pow(2, pentatonic(r, c, n) / 12), 0, 0.26, 'triangle', 0.11) },
  /** Glow: a light tapped, on a music box: its own note (Pattern's layout, from C5), then a small one above it if it wakes, or below if it falls asleep. */
  glowTap(r: number, c: number, n: number, wakes: boolean) { if (!on()) return; const f = glowHz(r, c, n); tine(f, 0, 0.8, 0.45); tine(f * (wakes ? 1.5 : 0.75), 0.07, 0.35, 0.3) },
  /** Glow: the sparks land, a tiny tick. The same however dark the board is: darker isn't closer, so nothing here may climb with it. */
  glowLand() { if (!on()) return; tone(2093, 0, 0.03, 'sine', 0.012) },
  /** Glow: round in a circle, this board has been here before: a step down and back up to the same note. */
  glowCircle() { if (!on()) return; tine(659, 0, 0.6, 0.3); tine(587, 0.13, 0.6, 0.3); tine(659, 0.26, 0.6, 0.4) },
  /** Glow: the cord of a blind, down and click. The window's note comes with it. */
  glowClick() { if (!on()) return; hiss(0, 0.018, 0.05, 5200, 2400); hiss(0.045, 0.022, 0.06, 3600, 1500); hiss(0.07, 0.12, 0.018, 1400, 3200) },
  /** Glow, one left awake: the others turn over in their sheets. */
  glowStir() { if (!on()) return; hiss(0, 0.22, 0.018, 900, 1900); hiss(0.3, 0.26, 0.014, 1700, 800) },
  /** Glow, a tap when everyone is asleep: shh. */
  glowShush() { if (!on()) return; hiss(0, 0.32, 0.025, 4200, 2200) },
  /** Glow, after a solve: a light that counted sings goodnight, softer as the music box winds down (`left` goes 1 to 0, see `goodnight` in glow.ts). */
  glowNight(r: number, c: number, n: number, left = 0) { if (!on()) return; tine(glowHz(r, c, n), 0, 0.7 + 0.3 * left, 0.9) },
  /** Glow: the goodnight comes to rest, two notes down to C. With full marks the music box plays a line instead, rocking down to C over three low notes. */
  glowRest(full = false) {
    if (!on()) return
    if (!full) { tine(784, 0, 0.7, 0.9); tine(523, 0.42, 0.9, 1.6); return }
    const line = [[1568, 0], [2093, 0.24], [1760, 0.48], [1568, 0.74], [1318, 1], [1175, 1.3], [1046, 1.72]]
    line.forEach(([f, at], i) => tine(f, at, 0.8, i === 6 ? 1.6 : 0.8)); [[392, 0], [392, 0.74], [523, 1.72]].forEach(([f, at]) => tine(f, at, 0.7, at > 1 ? 1.8 : 1))
  },
  /** Glow: "Can't be done", and right: three notes down onto a soft open chord. */
  glowProved() { if (!on()) return; tine(1175, 0, 0.7); tine(1046, 0.2, 0.7); tine(784, 0.4, 0.8, 1); tine(523, 0.4, 0.7, 1.2) },
  /** Pattern: the pads go dark, a soft falling breath. */
  patternHush() { if (!on()) return; tone(700, 0, 0.22, 'sine', 0.05, 330) },
  /** Pattern: a cleared pattern, a bright arpeggio a semitone higher each round, so a long run climbs. */
  patternClear(round = 0) { if (!on()) return; const b = 523 * Math.pow(2, Math.min(round, 12) / 12); [1, 1.25, 1.5, 2].forEach((m, i) => tone(b * m, i * 0.06, 0.18, 'triangle', 0.11)) },
  /** Pattern: the hidden shape is drawn over the pads, a shimmer sweeping up with a sparkle on top. */
  patternShimmer() { if (!on()) return; tone(600, 0, 0.38, 'sine', 0.06, 1500); tone(1975, 0.32, 0.18, 'sine', 0.05) },
  /** Liars: a clue appears, a paper flick and a soft note. */
  liarsFlick() { if (!on()) return; tone(1400, 0, 0.05, 'triangle', 0.05, 700); tone(660, 0.03, 0.08, 'sine', 0.06) },
  /** Liars: a mark the clues don't prove yet, a gentle "hm-mm". Never harsh: it isn't a mistake. */
  liarsHmm() { if (!on()) return; tone(392, 0, 0.12, 'sine', 0.08); tone(330, 0.14, 0.18, 'sine', 0.08, 370) },
  /** Liars: an honest person proven, a bright chime that climbs with the run, and a small bell as the halo lands. */
  liarsHalo(run = 0) { if (!on()) return; const f = 523 * Math.pow(2, Math.min(run, 12) / 12); tone(f, 0, 0.12, 'triangle', 0.11); tone(f * 1.5, 0.07, 0.16, 'triangle', 0.1); tone(f * 3, 0.14, 0.12, 'sine', 0.04); tone(2093, 0.24, 0.7, 'sine', 0.035); tone(2637, 0.24, 0.5, 'sine', 0.018) },
  /** Liars: a liar caught, the same climb falling a minor third so liars sound sly, with a little puff. */
  liarsSly(run = 0) { if (!on()) return; const f = 520 * Math.pow(2, Math.min(run, 12) / 12); tone(f * 1.5, 0, 0.1, 'triangle', 0.11); tone(f * 1.26, 0.07, 0.14, 'triangle', 0.1); tone(900, 0.1, 0.12, 'sawtooth', 0.015, 300); hiss(0.24, 0.16, 0.03, 1800, 500) },
  /** Liars: two neighbours whisper, too quiet to make out. Who whispers never says anything about who lies. */
  liarsWhisper() { if (!on()) return; [0, 0.13, 0.21, 0.38, 0.5].forEach((at, k) => hiss(at, 0.07, k % 2 ? 0.01 : 0.016, 5200, 2600)) },
  /** Liars: a small yawn, in the voice of who yawns. */
  liarsYawn(who = 0) { if (!on()) return; tone(330 + (who % 5) * 25, 0, 0.7, 'sine', 0.018, 190 + (who % 5) * 12) },
  /** Liars: a sneeze. */
  liarsSneeze() { if (!on()) return; tone(520, 0, 0.09, 'triangle', 0.04, 760); hiss(0.08, 0.14, 0.05, 4200, 1200) },
  /** Liars: a clue is pointed at and everyone it's about looks up, a soft "hm?". */
  liarsLook() { if (!on()) return; tone(740, 0, 0.09, 'sine', 0.05, 990) },
  /** Liars: at the end, the nth liar slides down out of the frame, each a little lower. */
  liarsSlide(n = 0) { if (!on()) return; tone(620 - Math.min(n, 12) * 24, 0, 0.24, 'triangle', 0.06, 190) },
  /** Liars: everyone is found and the whole room says "ahh", a wider chord with more stars. */
  liarsAhh(stars = 1) {
    if (!on()) return
    ;[262, 330, 392, ...(stars > 1 ? [523] : []), ...(stars > 2 ? [659, 784] : [])].forEach((f, k) => { tone(f, k * 0.03, stars > 2 ? 1.5 : 0.9, 'triangle', 0.05, f * 0.985); tone(f * 2, k * 0.03, 0.5, 'sine', 0.012) })
  },
  /**
   * Liars: someone talks in a speech bubble, a few chirps of babble pitched by
   * who they are. Honest babble lifts at the end; a liar's wobbles down.
   */
  liarsBabble(who = 0, liar = false, syllables = 3) {
    if (!on()) return
    const f = 330 + (who % 7) * 40
    for (let k = 0; k < Math.min(syllables, 5); k++) {
      const up = liar ? (k % 2 ? 0.85 : 1.08) : 1 + k * 0.06
      tone(f * up, k * 0.075, 0.06, 'triangle', 0.06, f * up * (liar ? 0.9 : 1.12))
    }
  },
  /** Liars: the chain replays after a solve, one soft note per person in the order they were proven. */
  liarsStep(i = 0) { if (!on()) return; tone(392 * Math.pow(2, (Math.min(i, 14) * 2) / 12), 0, 0.1, 'triangle', 0.08) },
  /** Untangle: a dot is picked up, a quick soft rising blip. */
  untangleGrab() { if (!on()) return; tone(500, 0, 0.06, 'sine', 0.08, 640) },
  /**
   * Untangle: the held dot's bands sing, one soft note that glides to `hz` (see
   * `singHz` in untangle.ts) with each move of the drag. It fades by itself a
   * tenth of a second after the last move, so a dot held still is silent.
   */
  untangleSing(hz: number, loud = 1) {
    if (!on() || !awake()) return hushBand()
    const c = ac(), t = c.currentTime
    if (!band) {
      const o = c.createOscillator(), soft = c.createBiquadFilter(), g = c.createGain()
      o.type = 'triangle'; soft.type = 'lowpass'; soft.frequency.value = 1400
      o.frequency.value = hz; g.gain.value = 0.0001
      o.connect(soft).connect(g).connect(out())
      o.start(t)
      const mine = { o, g }
      o.onended = () => { if (band === mine) band = null }
      band = mine
    }
    const { o, g } = band
    o.frequency.setTargetAtTime(hz, t, 0.025)
    // Drop the fade planned by the last move, but keep what is already under way: clearing that would jump the volume.
    g.gain.cancelScheduledValues(t + 0.001)
    g.gain.setTargetAtTime(0.055 * Math.max(0, Math.min(1, loud)), t, 0.03)
    g.gain.setTargetAtTime(0.0001, t + 0.1, 0.08)
    o.stop(t + 1)
  },
  /** Untangle: the singing stops at once (the dot is let go, or the page closes). */
  untangleHush() { hushBand() },
  /** Untangle: a dot is let go and its bands snap back, a low twang that wobbles down from the note they were singing (A3 if none). */
  untangleTwang(hz = 220) { if (!on()) return; tone(hz, 0, 0.16, 'triangle', 0.12, hz * 0.68); tone(hz * 1.5, 0.03, 0.1, 'triangle', 0.05, hz * 1.18) },
  /** Untangle: a crossing comes undone mid-drag, a small C major chord that climbs a step (C E G, E G C, G C E…) for each one in the same drag. */
  untangleClear(k = 0) { if (!on()) return; const at = Math.min(k, UNDONE.length - 3); UNDONE.slice(at, at + 3).forEach((f, i) => tone(f, 0, i === 2 ? 0.12 : 0.1, 'triangle', i === 2 ? 0.09 : 0.04)) },
  /** Untangle: a new crossing appears mid-drag, a tiny low buzz. */
  untangleKnot() { if (!on()) return; tone(260, 0, 0.05, 'square', 0.04, 200) },
  /** Untangle: every crossing is gone, a quick arpeggio up and a bright chord, like bands humming in tune. */
  untangleSolve() { if (!on()) return; [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.07, 0.18, 'triangle', 0.14)); [1046, 1318, 1568].forEach(f => tone(f, 0.32, 0.5, 'triangle', 0.08)) },
  /** Untangle's count of the lines: a tick rising a semitone per line, and a low double thud on a line past the limit. */
  /** An Untangle picture appears: a bright C E G C "ta-da" on a triangle, then a high sparkle. */
  untanglePicture() { if (!on()) return; [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.07, 0.16, 'triangle', 0.13)); tone(1568, 0.32, 0.4, 'sine', 0.07) },
  untangleCount(i = 0, over = false) { if (!on()) return; if (over) { tone(150, 0, 0.3, 'square', 0.08); tone(110, 0.1, 0.35, 'square', 0.07) } else tone(392 * Math.pow(2, Math.min(i, 24) / 12), 0, 0.07, 'triangle', 0.09) },
  /** Loop: a piece of rope goes down, a rubber pluck with a small snap in front, a step higher for every few pieces lying there (`len`). */
  loopDraw(len = 0) { if (!on()) return; loopPluck(loopNote(Math.min(9, Math.floor(len / 3)), 330)) },
  /** Loop: a piece of rope or a ✕ comes up, the pluck sliding down. */
  loopErase() { if (!on()) return; tone(560, 0, 0.09, 'triangle', 0.07, 250) },
  /** Loop: a ✕ goes down, two tiny sprinkle ticks. */
  loopCross() { if (!on()) return; tone(1500, 0, 0.03, 'triangle', 0.05); tone(1900, 0.03, 0.03, 'triangle', 0.04) },
  /** Loop: a sweet gets all its sides, a pop and two bells, a step higher for each sweet in a row. */
  loopMet(streak = 1) {
    if (!on()) return
    const k = Math.pow(2, (Math.min(streak, 6) * 2) / 12)
    tone(700, 0, 0.05, 'sine', 0.14, 1400); tone(784 * k, 0.05, 0.1, 'sine', 0.1); tone(1175 * k, 0.1, 0.18, 'sine', 0.09)
  },
  /** Loop: a sweet has too many sides, or a gumdrop three ropes, a low boing. */
  loopOver() { if (!on()) return; tone(330, 0, 0.2, 'sine', 0.13, 165) },
  /** Loop: the loop closes but some sweets disagree: the rope pulls tight, then slides down and wobbles. */
  loopSour() { if (!on()) return; tone(300, 0.08, 0.12, 'triangle', 0.09, 420); tone(420, 0.22, 0.42, 'triangle', 0.11, 196); tone(428, 0.22, 0.42, 'triangle', 0.07, 190) },
  /** Loop: an unhappy sweet spits, the `i`th in a row. */
  loopSpit(i = 0) { if (!on()) return; hiss(0, 0.05, 0.1, 3800, 900); tone(520 - (i % 4) * 40, 0, 0.06, 'sine', 0.08, 240) },
  /** Bridges: a bridge lands, three quick wooden knocks running across, higher for the second one alongside. */
  bridgeLay(k = 1) { if (!on()) return; for (let i = 0; i < 3; i++) tone((k === 2 ? 440 : 330) + i * 55, i * 0.04, 0.05, 'triangle', 0.12, 220) },
  /** Bridges: an island has all its bridges, a two-note chime that climbs a scale as more are done (`k` from 0). */
  bridgeFull(k = 0) { if (!on()) return; const f = 523 * 2 ** ([0, 2, 4, 7, 9][k % 5] / 12 + Math.floor(k / 5) / 2); tone(f, 0.08, 0.12, 'triangle', 0.11); tone(f * 1.5, 0.15, 0.16, 'sine', 0.08) },
  /** Bridges: an islander's own voice, two or three squeaky blips at a pitch that is theirs (`i`): picked up, glad of a bridge, no room, or cut off. */
  islander(i: number, say: 'hi' | 'yay' | 'no' | 'ow') {
    if (!on()) return
    const f = 380 * 2 ** (((i * 5) % 12) / 12), up = say === 'hi' || say === 'yay', gap = say === 'ow' ? 0.16 : 0.075
    ;({ hi: [1, 1.26], yay: [1, 1.26, 1.5], no: [0.84, 0.7], ow: [1, 0.8, 0.63] })[say].forEach((m, k) => tone(f * m, k * gap, say === 'ow' ? 0.18 : 0.07, 'triangle', 0.09, f * m * (up ? 1.18 : 0.86)))
  },
  /** Bridges: a group is cut off from the rest, a foghorn in two low sagging notes. */
  bridgeCut() { if (!on()) return; tone(196, 0, 0.22, 'triangle', 0.16, 185); tone(147, 0.24, 0.36, 'triangle', 0.16, 131) },
  /** Loop: solved, the pull runs round the rope in `lap` seconds: plucks up the scale. The second time round (full marks) starts higher. */
  loopZip(lap = 0.5, again = false) { if (!on()) return; for (let i = 0; i < 9; i++) loopPluck(loopNote(i + (again ? 4 : 0), 440), (lap * i) / 9, 0.6, 0.07) },
  /** Loop: the scoop comes up off the tray with its sweets. */
  loopLift() { if (!on()) return; tone(260, 0, 0.3, 'triangle', 0.09, 620); hiss(0.02, 0.28, 0.07, 700, 2600) },
  /** Loop: the scoop drops back, a soft thump and a chord. Full marks (3 stars) is wider, ends higher and rings on. */
  loopScoop(stars = 3) {
    if (!on()) return
    boom(120, 0, 0.26, 0.32, 48); hiss(0, 0.1, 0.16, 1500, 200)
    ;(stars >= 3 ? [523, 659, 784, 1047, 1319, 1568] : stars === 2 ? [523, 659, 784] : [392, 523]).forEach((f, i) => tone(f, 0.04 + i * 0.045, stars >= 3 ? 0.75 : 0.35, 'triangle', stars >= 3 ? 0.11 : 0.09))
  },
  /** Loop: one ring of candies fills the loop, a bright pop higher each ring. */
  loopRing(i = 0) { if (!on()) return; const f = loopNote(Math.min(i, 5) * 2, 620); tone(f, 0, 0.08, 'sine', 0.09, f * 1.6) },
  /** Loop: tapping a candy in the jar, a quick upward pop. */
  loopPop() { if (!on()) return; tone(500, 0, 0.06, 'sine', 0.12, 1100) },
  /** Loop: the inside-or-outside ray hops a rope, a little higher each hop. */
  loopHop(i = 0) { if (!on()) return; tone(500 + i * 90, 0, 0.08, 'sine', 0.1, 760 + i * 90) },
  /** Loop: the ray's answer, two high notes for inside, one low slide for outside. */
  loopVerdict(inside: boolean) { if (!on()) return; if (inside) [784, 1046].forEach((f, i) => tone(f, i * 0.07, 0.2, 'triangle', 0.12)); else tone(300, 0, 0.22, 'triangle', 0.1, 240) },
  /** Keys: the keys flip face down, a soft falling tick per key, 45 ms apart. */
  keysFlip(n = 4) { if (!on()) return; for (let i = 0; i < Math.min(n, 7); i++) tone(900, i * 0.045, 0.04, 'triangle', 0.05, 600) },
  /** Keys: a key is picked up, or put in the lock. */
  keysPick() { if (!on()) return; tone(1500, 0, 0.05, 'triangle', 0.05); tone(2100, 0.04, 0.06, 'triangle', 0.04) },
  keysIn() { if (!on()) return; hiss(0, 0.06, 0.07, 4200, 1200) },
  /** Keys: two keys turn together, four rising clicks. */
  keysTurn() { if (!on()) return; for (let i = 0; i < 4; i++) tone(900 + i * 90, i * 0.045, 0.03, 'triangle', 0.05) },
  /** Keys: a wooden bolt goes back with a thud, and a note that climbs with each lock open (`n` from 1). */
  keysBolt(n = 1) { if (!on()) return; oak(0, 0.15); tone([440, 523, 659, 784][Math.min(n, 4) - 1], 0.02, 0.24, 'triangle', 0.1) },
  /** Keys: a key's last use, a bent little droop. */
  keysBend() { if (!on()) return; tone(700, 0, 0.18, 'triangle', 0.06, 260) },
  /** Keys: a wrong pair jams and rattles, then is thrown back out. */
  keysJam() { if (!on()) return; [0, 0.07, 0.14, 0.21].forEach(t => { tone(330, t, 0.05, 'triangle', 0.1, 190); hiss(t, 0.03, 0.05, 2600, 800) }) },
  keysSpit() { if (!on()) return; tone(620, 0, 0.14, 'triangle', 0.07, 280) },
  /** Keys: a bar drops across a door that can't be opened any more, and is lifted off again. */
  keysBar() { if (!on()) return; oak(0, 0.24); oak(0.11, 0.08) },
  keysLift() { if (!on()) return; hiss(0, 0.2, 0.06, 600, 2400) },
  /** Keys: the wheel spins faster and faster, or (`back`) slower and slower the other way. */
  keysSpin(back = false) { if (!on()) return; for (let i = 0; i < 9; i++) tone(back ? 860 - i * 45 : 500 + i * 45, back ? 0.5 * (i / 9) ** 1.6 : 0.3 * Math.sqrt(i / 9), 0.03, 'triangle', 0.06) },
  /** Keys: one bolt slams shut, and the whole door after three wrong pairs, with two notes that sink. */
  keysSlam() { if (!on()) return; oak(0, 0.13) },
  keysShut() { if (!on()) return; oak(0, 0.26); tone(330, 0.14, 0.3, 'triangle', 0.09, 311); tone(262, 0.4, 0.5, 'triangle', 0.09, 247) },
  /** Keys: the door creaks open, light comes out as a chord (with a high answer for full marks), and you walk through. */
  keysSwing() { if (!on()) return; tone(300, 0, 0.45, 'sawtooth', 0.014, 420); hiss(0, 0.5, 0.05, 400, 1800) },
  keysLight(full = false) { if (!on()) return; [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.06, i === 3 ? 0.7 : 0.25, 'triangle', 0.1)); if (full) [1319, 1568, 2093].forEach((f, i) => tone(f, 0.34 + i * 0.09, i === 2 ? 0.6 : 0.16, 'triangle', 0.08)) },
  keysStep() { if (!on()) return; oak(0, 0.05) },
  /** Keys: an open lock or a worn-out key: nothing turns. */
  keysBump() { if (!on()) return; tone(300, 0, 0.08, 'triangle', 0.08, 200) },
  /** Keys in the station: brass keys turn over on their pegs, a little jingle that falls. */
  seaFlip(n = 4) { if (!on()) return; for (let i = 0; i < Math.min(n, 7); i++) { tone(1900 - i * 130, i * 0.045, 0.05, 'triangle', 0.045); tone((1900 - i * 130) * 1.51, i * 0.045, 0.07, 'sine', 0.018) } },
  seaPick() { if (!on()) return; tone(1420, 0, 0.05, 'triangle', 0.05); tone(2140, 0.025, 0.12, 'sine', 0.03) },
  /** Keys in the station: both keys go in and the pressure climbs. Exactly the same for a right pair and a wrong one. */
  seaGauge() { if (!on()) return; tone(820, 0, 0.03, 'triangle', 0.08, 500); tone(280, 0.01, 0.12, 'sine', 0.09, 560); hiss(0, 0.1, 0.05, 900, 2600) },
  /** Keys in the station: a clamp springs off the hatch, with the ship's bell, higher for each one open (`n` from 1). */
  seaClamp(n = 1) { if (!on()) return; hull(310, 0, 0.16); boom(150, 0, 0.14, 0.2, 60); const f = SHIP_BELL[Math.min(n, 4) - 1]; tone(f, 0.02, 0.5, 'sine', 0.11); tone(f * 2.4, 0.02, 0.16, 'sine', 0.025) },
  /** Keys in the station: a key's last tooth drops on the deck, ting, ting. */
  seaTooth() { if (!on()) return; tone(2500, 0, 0.08, 'sine', 0.045); tone(2760, 0.11, 0.05, 'sine', 0.025) },
  /** Keys in the station: the lock refuses, a groan in the pipes. Then it is too high, a jet that lands on Pi, or too low, a few drips. */
  seaJam() { if (!on()) return; tone(330, 0, 0.3, 'triangle', 0.1, 205); tone(347, 0, 0.3, 'triangle', 0.06, 196); hull(250, 0.05, 0.06, 0.1) },
  seaJet() { if (!on()) return; hiss(0, 0.55, 0.13, 3800, 1300); hiss(0.14, 0.3, 0.1, 1500, 300); tone(520, 0.14, 0.12, 'sine', 0.1, 190) },
  seaDribble() { if (!on()) return; [[0.1, 620], [0.23, 760], [0.39, 560], [0.6, 680]].forEach(([at, f], i) => tone(f, at, 0.07, 'sine', 0.09 - i * 0.015, f * 1.7)) },
  seaSpit() { if (!on()) return; tone(760, 0, 0.13, 'triangle', 0.06, 340); tone(1900, 0.04, 0.1, 'sine', 0.025) },
  /** Keys in the station: a girder drops across the hatch, and is lifted off again. */
  seaBar() { if (!on()) return; hull(230, 0, 0.24, 0.6); boom(120, 0, 0.3, 0.34, 46); hull(290, 0.13, 0.09, 0.3) },
  seaLift() { if (!on()) return; hiss(0, 0.24, 0.07, 500, 2200); tone(300, 0, 0.22, 'triangle', 0.05, 520) },
  /** Keys in the station: Pi rides the wheel, a ratchet that runs up; `back` runs it down. */
  seaSpin(back = false) { if (!on()) return; for (let i = 0; i < 9; i++) tone(back ? 1080 - i * 70 : 560 + i * 70, back ? 0.5 * (i / 9) ** 1.6 : 0.3 * Math.sqrt(i / 9), 0.03, 'triangle', 0.06) },
  seaSlam() { if (!on()) return; hull(280, 0, 0.12, 0.16) },
  /** Keys in the station: out of hearts. The hatch seals, and two notes sink. */
  seaShut() { if (!on()) return; hull(210, 0, 0.24, 0.5); boom(110, 0, 0.3, 0.3, 42); tone(392, 0.16, 0.3, 'sine', 0.1, 370); tone(294, 0.42, 0.55, 'sine', 0.1, 262) },
  /** Keys in the station: the seal lets go with a long breath, and the hatch swings. */
  seaSwing() { if (!on()) return; hiss(0, 0.5, 0.12, 3200, 500); tone(240, 0.06, 0.4, 'triangle', 0.05, 330) },
  /** Keys in the station: the next room, a chord of sonar pings, each with its echo. Full marks goes on up to the top. */
  seaLight(full = false) { if (!on()) return; const ping = (f: number, at: number, v: number, d: number) => { tone(f, at, d, 'sine', v); tone(f, at + 0.22, d * 0.8, 'sine', v * 0.3) }; [523, 659, 784, 1047].forEach((f, i) => ping(f, i * 0.07, 0.1, i === 3 ? 0.7 : 0.25)); if (full) [1319, 1568, 2093].forEach((f, i) => ping(f, 0.38 + i * 0.1, 0.075, i === 2 ? 0.8 : 0.18)) },
  seaStep() { if (!on()) return; tone(360, 0, 0.05, 'triangle', 0.045, 240); hiss(0, 0.03, 0.03, 1400, 500) },
  seaBump() { if (!on()) return; tone(290, 0, 0.09, 'triangle', 0.09, 200) },
  /** Keys in the station: Ip giggles at the window, muffled by the glass. */
  seaTease() { if (!on()) return; [0, 0.09, 0.18, 0.29].forEach((t, i) => tone(520 - i * 35, t, 0.06, 'sine', 0.045, 640 - i * 45)) },
  /** Fold: the flaps crease up, a papery tick per flap falling 1400 to 800 Hz, 35 ms apart and a little lower each time. */
  foldCrease(flaps = 5) { if (!on()) return; for (let i = 0; i < Math.min(flaps, 6); i++) tone(1400 - i * 90, i * 0.035, 0.05, 'triangle', 0.05, 800 - i * 40) },
  /** Fold: a flap clacks shut against the box, a woody tick, higher for each flap of the five. */
  foldShut(n = 1) { if (!on()) return; const f = 230 * Math.pow(2, (Math.min(n, 5) * 3) / 12); tone(f, 0, 0.06, 'triangle', 0.13, f * 0.7); tone(1500 + n * 120, 0, 0.018, 'square', 0.03) },
  /** Fold: the box springs off the table, a round boing swooping up two octaves. */
  foldHop() { if (!on()) return; tone(210, 0, 0.3, 'sine', 0.12, 840); tone(420, 0.03, 0.2, 'triangle', 0.03, 1260) },
  /** Fold: it lands, a soft thump with a papery slap on top. */
  foldLand() { if (!on()) return; tone(150, 0, 0.14, 'sine', 0.22, 60); tone(700, 0, 0.035, 'triangle', 0.07, 240) },
  /** Fold: a part springs out, a pop on the next note of a pentatonic run (C5 D5 E5 G5 A5). */
  foldSprout(n = 0) { if (!on()) return; const f = [523, 587, 659, 784, 880][Math.min(n, 4)]; tone(f * 0.55, 0, 0.08, 'sine', 0.15, f); tone(f * 2, 0.05, 0.07, 'triangle', 0.05) },
  /** Fold: a sticker is pressed on, a dull pat and a tiny peel; one is peeled off, the other way up. */
  foldStick() { if (!on()) return; tone(260, 0, 0.06, 'sine', 0.16, 130); tone(1200, 0.02, 0.04, 'triangle', 0.05, 1700) },
  foldPeel() { if (!on()) return; tone(500, 0, 0.12, 'sawtooth', 0.025, 1500); tone(900, 0.09, 0.05, 'sine', 0.08, 1300) },
  /** Fold: a silly box flops open again, a slack slide down and a pat on the table. */
  foldFlop() { if (!on()) return; tone(620, 0, 0.26, 'sine', 0.08, 170); tone(180, 0.24, 0.1, 'sine', 0.16, 90) },
  /** Fold: what a pal has to say: a miaow, two croaks, a squeak, a robot's bips, a low grumble or a cheep. */
  foldVoice(who = 0, at = 0) {
    if (!on()) return
    if (who === 0) { tone(620, at, 0.12, 'triangle', 0.1, 980); tone(980, at + 0.11, 0.22, 'triangle', 0.1, 520) }
    else if (who === 1) [0, 0.15].forEach(t => tone(170, at + t, 0.11, 'sawtooth', 0.05, 250))
    else if (who === 2) [0, 0.1].forEach(t => tone(1050, at + t, 0.07, 'sine', 0.1, 1500))
    else if (who === 3) [880, 1320, 660, 1760].forEach((f, i) => tone(f, at + i * 0.07, 0.05, 'square', 0.035))
    else if (who === 4) { tone(110, at, 0.3, 'sawtooth', 0.06, 165); tone(220, at + 0.05, 0.22, 'triangle', 0.08, 300) }
    else [0, 0.09, 0.18].forEach(t => tone(1900, at + t, 0.05, 'triangle', 0.08, 2600))
  },
  /** Fold: everything is in place and the pal wakes up, a bright C major chord and then its voice. */
  foldWake(who = 0) { if (!on()) return; [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.05, 0.26, 'triangle', 0.1)); sfx.foldVoice(who, 0.3) },
  /** Fold: a silly box, two wobbly notes sliding down and a puzzled voice. */
  foldSilly(who = 0) { if (!on()) return; tone(392, 0, 0.2, 'triangle', 0.11, 340); tone(311, 0.19, 0.34, 'triangle', 0.11, 215); sfx.foldVoice(who, 0.55) },
  /** Traffic: a car comes to rest, a soft tyre squeak falling 1500 to 1100 Hz in 50 ms (plays with slide). */
  park() { if (!on()) return; tone(1500, 0, 0.05, 'sine', 0.035, 1100) },
  /** Traffic: your car drives out, a low engine revving 110 to 330 Hz over 0.4 s, then a two-note toot. */
  vroom() { if (!on()) return; tone(110, 0, 0.4, 'sawtooth', 0.04, 330); tone(880, 0.3, 0.07, 'triangle', 0.08); tone(1046, 0.4, 0.1, 'triangle', 0.08) },
  /** Traffic's queue: a car joins the line, a small triangle knock from E5, a whole tone lower for each car further back. */
  queue(n: number) { if (!on()) return; tone(660 * Math.pow(2, (-2 * Math.min(n, 9)) / 12), 0, 0.09, 'triangle', 0.09) },
  /** Traffic, Park it: the show lift. A motor rising 140 to 420 Hz over 0.6 s, then the lot's cars hoot one after another (C5 E5 D5 G5 F5, 120 ms apart). */
  showLift() { if (!on()) return; tone(140, 0, 0.6, 'sawtooth', 0.03, 420); [523, 659, 587, 784, 698].forEach((f, i) => tone(f, 0.5 + i * 0.12, 0.11, 'triangle', 0.08)) },
  /** Traffic: your car can see the way: two quick blips on the throttle. */
  carRev() { if (!on()) return; tone(90, 0, 0.16, 'sawtooth', 0.045, 190); tone(100, 0.2, 0.26, 'sawtooth', 0.05, 260) },
  /** Traffic, Park it: your car backs into its bay, three soft beeps. */
  carReverse() { if (!on()) return; [0, 0.24, 0.48].forEach(t => tone(980, t, 0.11, 'square', 0.022)) },
  /**
   * Traffic: a car's voice. Each has its own note (C5 to G5, trucks an octave
   * down), bent by what it feels: up when it's picked up, a toot and a yelp
   * when it's bumped, two growls when it's boxed in, a gasp when it sees the
   * way, two quick notes for a wink.
   */
  carVoice(feeling: 'held' | 'ouch' | 'stuck' | 'wow' | 'wink', car: number, truck = false) {
    if (!on()) return
    const f = CAR_NOTES[car % CAR_NOTES.length] / (truck ? 2 : 1)
    if (feeling === 'held') tone(f, 0, 0.09, 'triangle', 0.06, f * 1.5)
    else if (feeling === 'ouch') { tone(f, 0, 0.1, 'square', 0.03); tone(f * 1.26, 0, 0.1, 'square', 0.02); tone(f * 1.4, 0.12, 0.12, 'triangle', 0.05, f * 0.8) }
    else if (feeling === 'stuck') [0, 0.1].forEach(t => tone(f * 0.5, t, 0.08, 'sawtooth', 0.03, f * 0.4))
    else if (feeling === 'wow') tone(f, 0, 0.18, 'triangle', 0.07, f * 2)
    else { tone(f * 1.5, 0, 0.06, 'triangle', 0.05); tone(f * 2, 0.07, 0.1, 'triangle', 0.05) }
  },
  /** Traffic: the lot sees you off, up to six cars tooting their own notes 70 ms apart. */
  carCheer(cars: number) { if (!on()) return; for (let k = 0; k < Math.min(cars, 6); k++) { const f = CAR_NOTES[(k + 1) % CAR_NOTES.length]; tone(f, 0.1 + k * 0.07, 0.1, 'triangle', 0.05, f * 1.2) } },
  /** Pi cheats: Pi says its number, that many soft ticks rising a major third each, 70 ms apart; zero is one low bonk. */
  piCount(n: number) { if (!on()) return; if (n === 0) tone(220, 0, 0.16, 'triangle', 0.12, 150); else for (let i = 0; i < Math.min(n, 5); i++) tone(660 * Math.pow(2, (i * 4) / 12), i * 0.07, 0.07, 'triangle', 0.09) },
  /** One Lie: shells crack, up to six quick glassy ticks, falling, one per number hit. */
  shell(n = 1) { if (!on()) return; for (let i = 0; i < Math.min(n, 6); i++) { tone(2400 - i * 160, i * 0.035, 0.04, 'triangle', 0.07); tone(900 - i * 60, i * 0.035 + 0.008, 0.03, 'square', 0.02) } },
  /** One Lie: the lie is unmasked and Pi's nose grows, a slide whistle up (E5 to E6) and back down to C5. */
  fib() { if (!on()) return; tone(659, 0, 0.3, 'sine', 0.12, 1318); tone(1318, 0.34, 0.34, 'sine', 0.12, 523) },
  /** Pi cheats: Pi swaps its word, a quick sine swish up then a triangle flick down. */
  piSwap() { if (!on()) return; tone(700, 0, 0.07, 'sine', 0.1, 1300); tone(1300, 0.07, 0.11, 'triangle', 0.08, 600) },
  /** Pi cheats: words drop out of play, a soft falling pip. */
  piOut() { if (!on()) return; tone(540, 0, 0.1, 'sine', 0.06, 330) },
  /** Pi cheats: Pi is cornered, a sliding sawtooth "uh-oh"; the page plays the win after it. */
  piCaught() { if (!on()) return; tone(880, 0, 0.3, 'sawtooth', 0.05, 260) },
  /** Pi cheats: a word lands in its jar, a little sine rise pitched a minor third higher per jar number. */
  jarDrop(f = 0) { if (!on()) return; const k = Math.pow(2, (Math.min(f, 5) * 3) / 12); tone(392 * k, 0, 0.08, 'sine', 0.1, 520 * k) },
  /** Pi cheats: Pi grabs its jar, a low square click and a bright triangle pop. */
  jarGrab() { if (!on()) return; tone(300, 0, 0.08, 'square', 0.05, 480); tone(980, 0.08, 0.12, 'triangle', 0.1) },
  /** Groups: a word drops into a bin, a soft wooden tock that climbs with how full the bin is (1 to 4 words). */
  groupDrop(n = 1) { if (!on()) return; const f = [392, 440, 494, 523][Math.max(0, Math.min(n, 4) - 1)]; tone(f, 0, 0.06, 'triangle', 0.12); tone(f * 3, 0, 0.02, 'sine', 0.03) },
  /** Groups: four words snap into a group. Four quick triangle plucks up C major (C6 E6 G6 C7), then a soft low thud. */
  groupSnap() { if (!on()) return; [1046, 1318, 1568, 2093].forEach((f, i) => tone(f, i * 0.035, 0.06, 'triangle', 0.08)); tone(190, 0.16, 0.12, 'sine', 0.16, 110) },
  /** Groups: a wrong bin, the four words spring back to the pile. A falling sine glide under a soft double bonk. */
  groupBounce() { if (!on()) return; tone(520, 0, 0.22, 'sine', 0.08, 220); tone(180, 0.02, 0.09, 'square', 0.05); tone(150, 0.11, 0.1, 'square', 0.045) },
  /** Groups: a full bin chews its four. Three crunchy bites a third of a second apart, the same whether the four is right or wrong. */
  groupChew() { if (!on()) return; [0, 0.32, 0.64].forEach((at, i) => { hiss(at, 0.07, 0.08, 2600 - i * 250, 700); tone(170 - i * 12, at, 0.08, 'square', 0.035, 90) }) },
  /** Groups: a right four is swallowed, a low glug that drops. */
  groupGulp() { if (!on()) return; tone(430, 0, 0.15, 'sine', 0.12, 170); tone(230, 0.1, 0.14, 'sine', 0.1, 120) },
  /** Groups: a wrong four is spat back, a puff of air and a short raspberry. */
  groupSpit() { if (!on()) return; hiss(0, 0.13, 0.11, 3400, 900); tone(96, 0.03, 0.24, 'sawtooth', 0.045, 70) },
  /** Rule: a digit goes into the trio, a soft triangle blip pitched by the digit (a whole tone each), so a trio plays as three notes. */
  ruleDigit(v: number) { if (!on()) return; tone(330 * Math.pow(2, (v * 2) / 12), 0, 0.09, 'triangle', 0.1) },
  /** Rule: a trio at the club door, two low knocks with a woody click. */
  ruleKnock() { if (!on()) return; [0, 0.11].forEach(t => { tone(170, t, 0.07, 'sine', 0.18, 95); tone(900, t, 0.02, 'triangle', 0.04) }) },
  /** Rule: the door opens and two beats of the party spill out, a kick and an off-beat chord (C major, then up a fourth). */
  ruleIn() { if (!on()) return; [0, 0.2].forEach((t, k) => { tone(120, t, 0.1, 'sine', 0.2, 55); [523, 659, 784].forEach(f => tone(f * (k ? 4 / 3 : 1), t + 0.1, 0.12, 'triangle', 0.07)) }) },
  /** Rule: turned away, the rope clicks shut and a small "aww" slides down. Never harsh: a no is worth having. */
  ruleAway() { if (!on()) return; tone(1500, 0, 0.02, 'square', 0.03); tone(392, 0.05, 0.16, 'triangle', 0.1, 330); tone(311, 0.2, 0.24, 'triangle', 0.1, 247) },
  /** Rule: cards in the rule book flip over, a flick and a flop each, a little lower every time. */
  ruleFlip(n = 1) { if (!on()) return; for (let i = 0; i < Math.min(n, 6); i++) { tone(900 - i * 60, i * 0.07, 0.05, 'triangle', 0.08, 500 - i * 30); tone(160, i * 0.07 + 0.05, 0.06, 'sine', 0.12, 90) } },
  /** Rule: you take over the door, the cap lands and three notes climb (C5 E5 B5). */
  ruleYours() { if (!on()) return; tone(200, 0, 0.08, 'sine', 0.15, 110); [523, 659, 988].forEach((f, i) => tone(f, 0.1 + i * 0.08, 0.13, 'triangle', 0.12)) },
  /** Compass: a buddy pops up to be studied. A bubbly sine boop that rises a fifth, one step higher up the pentatonic per buddy. */
  compassHello(i = 0) { if (!on()) return; const f = [523, 587, 659, 784, 880, 1046][Math.max(0, i) % 6]; tone(f, 0, 0.1, 'sine', 0.1, f * 1.5); tone(f * 2, 0.05, 0.05, 'sine', 0.03) },
  /** Compass: the pin goes in. A triangle tock falling a fifth (330 to 220 Hz) over a soft low sine thump. */
  compassPin() { if (!on()) return; tone(330, 0, 0.09, 'triangle', 0.14, 220); tone(110, 0.03, 0.12, 'sine', 0.18, 70) },
  /** Compass: the lights go out and the buddies doze off, one soft sine sigh falling an octave each, 70 ms apart. */
  compassSleep(k = 4) { if (!on()) return; for (let i = 0; i < k; i++) tone(1046 - i * 60, i * 0.07, 0.2, 'sine', 0.05, 523 - i * 30) },
  /** Compass: the sky turns, a slow sine swell up a fourth with three dial ticks; a mirror swells down instead. */
  compassTurn(mirror = false) { if (!on()) return; tone(mirror ? 330 : 247, 0, 0.8, 'sine', 0.08, mirror ? 247 : 330); [0.2, 0.45, 0.7].forEach(t => tone(2400, t, 0.025, 'square', 0.025)) },
  /** Compass: a buddy found where it went, a happy squeak (a triangle up an octave) and a chirp, higher for each one found. */
  compassFound(i = 0) { if (!on()) return; const f = 523 * Math.pow(2, (Math.min(i, 8) * 2) / 12); tone(f, 0, 0.1, 'triangle', 0.12, f * 2); tone(f * 2, 0.08, 0.06, 'sine', 0.05) },
  /** Compass: a buddy you missed peeks out, a small falling sine "aww". */
  compassMiss() { if (!on()) return; tone(440, 0, 0.25, 'sine', 0.07, 330) },
  /** Word square: a tile lands, a short wooden plink, higher the fuller its row is. */
  squarePlink(fill = 0) { if (!on()) return; const f = [523, 587, 659, 784, 880, 988, 1047][Math.min(fill, 6)]; tone(f, 0, 0.07, 'triangle', 0.14); tone(f * 2, 0, 0.04, 'sine', 0.05) },
  /** Word square: a row or column becomes a word, a quick major triad that climbs with each word found. */
  squareWord(n = 0) { if (!on()) return; const b = 523 * Math.pow(2, Math.min(n, 9) / 12); tone(b, 0, 0.14, 'triangle', 0.16); tone(b * 1.26, 0.05, 0.14, 'triangle', 0.13); tone(b * 1.5, 0.1, 0.2, 'triangle', 0.12) },
  /** Word square: one tile makes its row and its column words at once. Both chords together, the second a fifth above the first, over a low thump. */
  squareDouble(n = 0) { if (!on()) return; const b = 523 * Math.pow(2, Math.min(n, 9) / 12); tone(130, 0, 0.16, 'sine', 0.16, 70); for (const r of [1, 1.5]) { tone(b * r, 0, 0.3, 'triangle', 0.13); tone(b * r * 1.26, 0.01, 0.3, 'triangle', 0.11); tone(b * r * 1.5, 0.02, 0.36, 'triangle', 0.1) } tone(b * 4, 0.04, 0.3, 'sine', 0.04) },
  /** Word square, Hard: the folded square shuts with every letter on its twin, a soft paper clap and a held fifth. */
  squareMeet() { if (!on()) return; hiss(0, 0.05, 0.09, 3200, 600); tone(392, 0.01, 0.42, 'triangle', 0.1); tone(587, 0.03, 0.42, 'triangle', 0.08); tone(1568, 0.05, 0.3, 'sine', 0.04) },
  /** Word square: a full line that isn't a word, a soft low bonk (gentler than wrong, since it is a normal step). */
  squareBonk() { if (!on()) return; tone(200, 0, 0.12, 'square', 0.06, 150); tone(150, 0.07, 0.14, 'square', 0.05) },
  /** Word square: solved, one rising note per row then per column, 110 ms apart, then a sparkle. */
  squareWin(n = 3) { if (!on()) return; const notes = [523, 587, 659, 784, 880, 988, 1047]; for (let i = 0; i < n * 2; i++) tone(notes[i % notes.length] * (i >= n ? 1.5 : 1), i * 0.11, 0.16, 'triangle', 0.13); tone(2093, n * 0.22 + 0.05, 0.4, 'sine', 0.08) },
  /**
   * Chime: one bell (C5 E5 G5 A5 C6). A bell, not Pattern's triangle pad: a long sine with two inharmonic partials (×2.76, ×5.4)
   * that die fast, and a tiny strike click. Your own tap rings a touch louder than Pi's or the play-along.
   */
  chimeBell(i: number, mine = false, at = 0) {
    if (!on()) return
    const f = BELL_HZ[Math.max(0, Math.min(i, BELL_HZ.length - 1))]
    tone(f, at, 0.9, 'sine', mine ? 0.13 : 0.11); tone(f * 2.76, at, 0.32, 'sine', 0.035); tone(f * 5.4, at, 0.1, 'sine', 0.018); tone(f * 4, at, 0.012, 'triangle', 0.03)
  },
  /** Chime: the metronome, a woodblock tick; higher and louder on the two big beats. */
  chimeTick(down = false, at = 0) { if (!on()) return; tone(down ? 1560 : 1150, at, down ? 0.03 : 0.02, 'square', down ? 0.03 : 0.016) },
  /** Chime, full marks: a small high bell on top of the last lap, C7 on the first big beat and G6 on the second. */
  chimeTop(second = false, at = 0) { if (!on()) return; const f = second ? 1568 : 2093; tone(f, at, 0.8, 'sine', 0.06); tone(f * 2.76, at, 0.2, 'sine', 0.012) },
  /** Chime: a note locks in, a little sparkle (E7 then A7) on top of the bell. */
  chimeLock() { if (!on()) return; tone(2637, 0.04, 0.08, 'triangle', 0.045); tone(3520, 0.09, 0.07, 'sine', 0.025) },
  /** Chime: a slip, a muffled clunk like a hand on the bell. Too early tips up and too late sinks, so the ear can tell them apart as well. */
  chimeSlip(why: 'early' | 'late' | 'empty' | 'bell' = 'empty') {
    if (!on()) return
    if (why === 'early') { tone(230, 0, 0.1, 'sine', 0.11, 330); tone(620, 0, 0.025, 'triangle', 0.03) }
    else if (why === 'late') { tone(270, 0, 0.17, 'sine', 0.11, 120); tone(430, 0, 0.025, 'triangle', 0.03) }
    else { tone(250, 0, 0.11, 'sine', 0.11, 150); tone(520, 0, 0.025, 'triangle', 0.03) }
  },
  /** Chime: a new loop of yours starts, a soft rising whoosh. */
  chimeLap() { if (!on()) return; tone(700, 0, 0.16, 'sine', 0.035, 1300) },
  /** Chime: every note locked, all the bells together and then a quick climb up them. */
  chimeFull(n = 3) { if (!on()) return; for (let i = 0; i < Math.min(n, BELL_HZ.length); i++) { tone(BELL_HZ[i], 0, 1.1, 'sine', 0.07); tone(BELL_HZ[i] * 2, 0.2 + i * 0.06, 0.25, 'triangle', 0.06) } },
  /** Chime: seven birds leave the roof, one flap after another. */
  chimeBirds() { if (!on()) return; for (let i = 0; i < 7; i++) hiss(i * 0.06, 0.05, 0.035, 2600 - i * 180, 700) },
  /** Chime: after the last lap, every bell once more, softly, coming to rest on the lowest (C5). */
  chimeRest(n = 3) { if (!on()) return; for (let i = Math.min(n, BELL_HZ.length) - 1; i >= 0; i--) tone(BELL_HZ[i], 0.02 * i, 1.3, 'sine', i ? 0.035 : 0.09) },
  /** Chime: out of loops, three damped bells stepping down. */
  chimeOut() { if (!on()) return; [783.99, 659.25, 523.25].forEach((f, i) => tone(f, i * 0.14, 0.3, 'sine', 0.08, f * 0.97)) },
  /** Beat Tables: a right answer plays the next note of the track's tune (MIDI), a xylophone bar: a short sine with a bright partial (×3.9) that dies fast. Perfect adds a tiny sparkle. */
  xylo(note: number, perfect = false) {
    if (!on()) return
    const f = 440 * Math.pow(2, (note - 69) / 12)
    tone(f, 0, 0.32, 'sine', 0.16); tone(f * 3.9, 0, 0.06, 'sine', 0.04)
    if (perfect) tone(f * 4, 0.03, 0.06, 'triangle', 0.025)
  },
  /** Beat Tables: a miss, a soft low double thud, quieter than wrong so the beat carries on. */
  beatMiss() { if (!on()) return; tone(160, 0, 0.12, 'square', 0.05); tone(120, 0.07, 0.16, 'square', 0.05) },
  /** Beat Tables: the track speeds up, a short rising whoosh and a bright tick as it lands. */
  faster() { if (!on()) return; tone(300, 0, 0.35, 'sawtooth', 0.03, 1200); tone(1200, 0.3, 0.1, 'triangle', 0.06) },
  /** Cut: two quick strokes of a saw through wood, the second lower; Pi's is a bigger, slower saw. */
  cutSaw(pi = false) {
    if (!on()) return
    const k = pi ? 0.7 : 1
    hiss(0, 0.07, 0.2, 5200 * k, 1500 * k); tone(420 * k, 0, 0.07, 'sawtooth', 0.025, 610 * k)
    hiss(0.09, 0.08, 0.2, 4200 * k, 1000 * k); tone(520 * k, 0.09, 0.08, 'sawtooth', 0.025, 330 * k)
  },
  /** Cut: the wood gives way after the saw's freeze, a dry crack and a low knock. */
  cutCrack(pi = false) { if (!on()) return; hiss(0, 0.05, 0.25, 7000, 1400); boom(pi ? 80 : 105, 0, 0.09, 0.1, 45) },
  /** Cut: one beam hits the dirt. A wooden knock over a low thud: lower for a long beam, louder and deeper for a hard landing. */
  cutLand(hard = 0.5, len = 60) {
    if (!on()) return
    const f = Math.max(170, Math.min(420, 520 - len * 3.2))
    tone(f, 0, 0.06, 'triangle', 0.03 + 0.06 * hard, f * 0.6); boom(120 - 40 * hard, 0, 0.17, 0.05 + 0.22 * hard, 46); hiss(0, 0.1, 0.03 + 0.13 * hard, 800, 130)
  },
  /** Cut: a beam lands on its end and stands in the dirt, one deep thock. */
  cutStick() { if (!on()) return; boom(200, 0, 0.14, 0.2, 85); hiss(0, 0.09, 0.12, 900, 160) },
  /** Cut: a saw with nothing to cut, a thin wobble of the blade; Pi's a fifth lower. */
  cutAir(pi = false) { if (!on()) return; const k = pi ? 2 / 3 : 1; tone(880 * k, 0, 0.09, 'sine', 0.07, 1240 * k); tone(1240 * k, 0.09, 0.1, 'sine', 0.05, 820 * k) },
  /** Cut: a beam that isn't yours to saw, two dull knocks on solid wood. */
  cutKnock() { if (!on()) return; tone(210, 0, 0.05, 'triangle', 0.12, 150); tone(180, 0.09, 0.06, 'triangle', 0.1, 130) },
  /** Cut: beams left over when the duel ends, counted one by one, each a step higher; Pi's an octave down. */
  cutSpare(k = 0, pi = false) { if (!on()) return; const f = 392 * 2 ** (([0, 2, 4, 7, 9][k % 5] + 12 * Math.floor(k / 5)) / 12) * (pi ? 0.5 : 1); tone(f, 0, 0.14, 'triangle', 0.11); tone(f * 2, 0, 0.05, 'sine', 0.04) },
  /** Cut: the crane winds Pi off the site, a hook's clink and a winch climbing. */
  cutCrane() { if (!on()) return; tone(1700, 0, 0.05, 'triangle', 0.07); for (let k = 0; k < 8; k++) tone(130 + k * 16, 0.08 + k * 0.08, 0.07, 'sawtooth', 0.025) },
  /** Cut: a new frame goes up, five taps of a hammer. */
  cutBuild() { if (!on()) return; for (let k = 0; k < 5; k++) { tone(330 + k * 45, k * 0.1, 0.05, 'triangle', 0.07, 210 + k * 30); hiss(k * 0.1, 0.02, 0.04, 3000, 900) } },
  /** Dominoes: a domino lands, wood on a wooden table, a little higher as the board fills. */
  dominoPlace(filled = 0) { if (!on()) return; block(480 * 2 ** (Math.min(filled, 12) / 36)) },
  /** Dominoes: a domino lifted off, a scrape and a small note up. */
  dominoLift() { if (!on()) return; hiss(0, 0.06, 0.05, 1600, 4200); tone(520, 0.02, 0.05, 'triangle', 0.05, 640) },
  /** Dominoes: one stands up on its end under the finger, a light tap of wood. */
  dominoStand() { if (!on()) return; block(700, 0.45) },
  /** Dominoes: it swings to lean the way the finger goes, a small breath up. */
  dominoSwing() { if (!on()) return; tone(420, 0, 0.07, 'sine', 0.05, 560) },
  /** Dominoes: it can't fall that way, wood nudging wood twice. */
  dominoBlock() { if (!on()) return; block(250, 0.6); block(220, 0.45, 0.09) },
  /** Dominoes: a tap on a hole, a hollow drop. */
  dominoHole() { if (!on()) return; tone(240, 0, 0.16, 'sine', 0.1, 110) },
  /** Dominoes: the board is covered and they all wake up, three quick notes up. */
  dominoWake() { if (!on()) return; [523, 659, 784].forEach((f, i) => tone(f, i * 0.05, 0.12, 'triangle', 0.08)) },
  /** Dominoes: number `n` lands in the line, a tiny tap a little higher each time. */
  dominoUp(n = 0) { if (!on()) return; block(560 * 2 ** (Math.min(n, 24) / 24), 0.4) },
  /** Dominoes: the last one falls on the little bell. Played over dominoHome. */
  dominoBell(full = false) { if (!on()) return; tone(1568, 0, full ? 1.2 : 0.7, 'sine', 0.07); tone(3136, 0, 0.5, 'sine', 0.03) },
  /** Dominoes: a square is left with no partner, two hollow knocks, the second lower. */
  dominoStuck() { if (!on()) return; block(360, 0.7); block(310, 0.7, 0.13) },
  /** Dominoes: a square marked for a proof, a short tick a step higher for each one. */
  dominoMark(n = 0) { if (!on()) return; tone(660 * Math.pow(2, (Math.min(n, 12) * 2) / 12) / 2, 0, 0.04, 'triangle', 0.06) },
  /** Dominoes: the chessboard colours wash in, a quick rising shimmer. */
  dominoPaint() { if (!on()) return; [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.05, 0.12, 'sine', 0.06)) },
  /** Dominoes: a partner square linked to its own square in a proof, a soft two-note click rising with each link. */
  dominoPair(k = 0) { if (!on()) return; const f = 440 * Math.pow(2, (Math.min(k, 12) * 2) / 12); tone(f, 0, 0.05, 'triangle', 0.07); tone(f * 1.5, 0.04, 0.07, 'sine', 0.06) },
  /** Dominoes: knock `k` of `of` in the win's chain, each a little higher and louder. */
  dominoTip(k = 0, of = 1) { if (!on()) return; block(420 * 2 ** (k / 24), 0.65 + 0.35 * (k / Math.max(1, of))) },
  /** Dominoes: the last one falls and the chain comes home, a thud, a knock and C. With full marks a whole C chord rings over it. */
  dominoHome(full = false) {
    if (!on()) return
    boom(130, 0, full ? 0.24 : 0.2, full ? 0.3 : 0.26, 60); block(523, 1.2)
    if (full) { [523, 659, 784, 1046].forEach(f => tone(f, 0.03, 0.8, 'triangle', 0.075)); tone(2093, 0.12, 0.6, 'sine', 0.04) }
    else { tone(523, 0.03, 0.5, 'triangle', 0.12); tone(784, 0.03, 0.35, 'sine', 0.05) }
  },
  /** Dominoes: a new best time, on the results screen. Three knocks leaping up, the last two ringing. */
  dominoBest() { if (!on()) return; block(523); block(1046, 1, 0.14); tone(1046, 0.14, 0.2, 'triangle', 0.1); block(1568, 1, 0.3); tone(1568, 0.3, 0.7, 'triangle', 0.1) },
  /** Dominoes: one square of a proof counted; past the partners it can have, a thud. */
  dominoCount(i = 0, over = false) { if (!on()) return; if (over) tone(170, 0, 0.14, 'sine', 0.16, 90); else tone(523 * Math.pow(2, (Math.min(i, 14) * 2) / 12), 0, 0.07, 'triangle', 0.08) },
  /** Cipher: a letter is written in, a tiny square tick then a soft triangle note sliding down, like a rubber stamp. */
  cipherStamp() { if (!on()) return; tone(1200, 0, 0.03, 'square', 0.04); tone(700, 0.02, 0.09, 'triangle', 0.11, 520) },
  /** Cipher: one tile flips over, a quick sine glide up; the page plays one per copy, a semitone higher each time. */
  cipherFlip(k = 0) { if (!on()) return; const f = 500 * Math.pow(2, Math.min(k, 8) / 12); tone(f, 0, 0.07, 'sine', 0.07, f * 1.8) },
  /** Cipher: the saying is cracked, two low clicks like a lock opening, then four bright notes up C major. */
  cipherUnlock() { if (!on()) return; tone(220, 0, 0.06, 'square', 0.06); tone(330, 0.07, 0.06, 'square', 0.06); [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16 + i * 0.07, 0.22, 'triangle', 0.13)) },
  /** Cryptic: a part of the clue clanks into its slot, a low square knock and a bright tick, a step higher for each part (0 meaning, 1 signal, 2 letters). */
  crypticClank(k = 0) { if (!on()) return; tone(180 + k * 40, 0, 0.08, 'square', 0.05, 120); tone(1200 + k * 200, 0.02, 0.06, 'triangle', 0.06) },
  /** Cryptic: the machine runs the wordplay, a sawtooth whirr rising for half a second, then a ding. */
  crypticRun() { if (!on()) return; tone(140, 0, 0.45, 'sawtooth', 0.025, 520); tone(1568, 0.48, 0.5, 'sine', 0.09); tone(2349, 0.48, 0.3, 'sine', 0.04) },
  /** Borders: a square is picked up, a fork on a plate (triangle and sine, 50 ms). */
  bordersPick() { if (!on()) return; tone(1240, 0, 0.05, 'triangle', 0.07); tone(3100, 0, 0.03, 'sine', 0.02) },
  /** Borders: two squares fly past each other, one note falling as the other rises, over a soft whoosh. */
  bordersTrade() { if (!on()) return; tone(520, 0, 0.13, 'sine', 0.12, 290); tone(290, 0.05, 0.13, 'sine', 0.12, 520); hiss(0.14, 0.05, 0.05, 1500, 300) },
  /** Borders: both squares land, a soft thump into sponge (sine 170 to 90 Hz, 90 ms). */
  bordersLand() { if (!on()) return; tone(170, 0, 0.09, 'sine', 0.16, 90); hiss(0, 0.05, 0.05, 700, 200) },
  /** Borders: berries take an area, two notes up (E5, B5). */
  bordersOurs() { if (!on()) return; tone(659, 0, 0.09, 'triangle', 0.09, 740); tone(988, 0.08, 0.17, 'triangle', 0.1) },
  /** Borders: blueberries take one back, two notes down (B4, E4). */
  bordersTheirs() { if (!on()) return; tone(494, 0, 0.09, 'triangle', 0.08, 440); tone(330, 0.08, 0.17, 'triangle', 0.08) },
  /** Borders: a trade that would cut an area in two, a dry crumble and a low bump. */
  bordersCrumble() { if (!on()) return; hiss(0, 0.07, 0.09, 1100, 200); tone(190, 0, 0.09, 'sine', 0.12, 120); hiss(0.09, 0.05, 0.05, 800, 200) },
  /** Borders: the i-th block of cake drops onto the stand, a thump a little higher each time. */
  bordersDrop(i = 0) { if (!on()) return; tone(120 + i * 14, 0, 0.11, 'sine', 0.18, 70); tone(1900 + i * 160, 0.01, 0.06, 'sine', 0.018) },
  /** Borders: the k-th area berries won stands up, a boom under the next note of a C chord. */
  bordersStand(k = 0) { if (!on()) return; const f = [523, 659, 784][k] ?? 1047; boom(150 + 30 * k, 0, 0.12, 0.14, 80); tone(f, 0.03, 0.28, 'triangle', 0.13); tone(f * 2, 0.03, 0.2, 'sine', 0.04) },
  /** Borders: berries line up in a group, a C chord a note at a time; one berry short stops before the last note and sags. */
  bordersGroup(full = true) { if (!on()) return; [523, 659, 784].slice(0, full ? 3 : 2).forEach((f, i) => tone(f, i * 0.09, 0.13, 'triangle', 0.1)); if (!full) tone(311, 0.34, 0.3, 'sine', 0.08, 262) },
  /** Kitchen: the cooks are the band, on the n-th eighth note. The knife ticks, the pan shakes, the oven is the bass, and all three at once get a tune. */
  kitchenBeat(n = 0, cut = false, fry = false, bake = false) {
    if (!on()) return
    const s = n % 8
    if (cut && s % 3 !== 1) { tone(1900, 0, 0.03, 'triangle', 0.035); boom(330, 0, 0.05, 0.05, 210) }
    if (fry) hiss(0, 0.06, s % 2 ? 0.04 : 0.02, 6500, 3800)
    if (bake && s % 3 === 0) boom(s ? 98 : 131, 0, 0.13, 0.13, s ? 82 : 110)
    if (cut && fry && bake) tone([523, 587, 659, 784, 880, 1047, 1175, 1319][(n * 3) % 8], 0, 0.12, 'triangle', 0.05)
  },
  /** Kitchen: a dish is picked up. */
  kitchenGrab() { if (!on()) return; tone(440, 0, 0.07, 'sine', 0.08, 620) },
  /** Kitchen: a dish flies off, a rising whoosh. */
  kitchenFly() { if (!on()) return; tone(330, 0, 0.2, 'sine', 0.06, 880); hiss(0, 0.18, 0.03, 900, 3200) },
  /** Kitchen: a dish let go of drops back on its plate. */
  kitchenDrop() { if (!on()) return; boom(200, 0, 0.09, 0.1, 120) },
  /** Kitchen: thrown at the wrong cook, it's spat straight back. */
  kitchenSpit() { if (!on()) return; boom(420, 0, 0.07, 0.12, 140); hiss(0, 0.07, 0.06, 2600, 700) },
  /** Kitchen: a cook is poked, a rubbery up and down. */
  kitchenPoke() { if (!on()) return; tone(300, 0, 0.09, 'sine', 0.1, 560); tone(560, 0.09, 0.12, 'sine', 0.08, 320) },
  /** Kitchen: a sleeper's bubble bursts. */
  kitchenPop() { if (!on()) return; tone(700, 0, 0.05, 'sine', 0.08, 1500) },
  /** Kitchen: the n-th dish lands on a cook who can't take them all, a thump under a rising note. */
  kitchenStack(n = 1) { if (!on()) return; boom(170, 0, 0.12, 0.15, 90); tone(784 * 2 ** (n / 6), 0.02, 0.18, 'triangle', 0.09) },
  /** Kitchen: hungry guests bang the table. */
  kitchenBang() { if (!on()) return; boom(120, 0, 0.13, 0.18, 55); hiss(0, 0.05, 0.05, 1400, 400) },
  /** Kitchen: one stroke of the knife, a tick and a knock of wood. Heard all the time, so it is tiny. */
  kitchenChop() { if (!on()) return; tone(1900, 0, 0.03, 'triangle', 0.035); boom(330, 0, 0.05, 0.05, 210) },
  /** Kitchen: a station gets a dish. 0 the knife is drawn, 1 the pan sizzles, 2 the oven gulps. */
  kitchenOn(m = 0) {
    if (!on()) return
    if (m === 0) { hiss(0, 0.09, 0.05, 2600, 5200); tone(1500, 0.04, 0.09, 'triangle', 0.06, 2300) }
    else if (m === 1) { boom(420, 0, 0.08, 0.1, 260); hiss(0.03, 0.55, 0.06, 5200, 3000) }
    else { boom(260, 0, 0.16, 0.16, 130); hiss(0.05, 0.3, 0.04, 700, 1500) }
  },
  /** Kitchen: a step is finished, the bell on the counter, one note higher each time (C major pentatonic from C5); a finished dish adds two notes. */
  kitchenDing(n = 1, ready = false) {
    if (!on()) return
    const f = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760][Math.max(0, Math.min(n - 1, 9))]
    tone(f, 0, 0.3, 'sine', 0.13); tone(f * 2.01, 0, 0.16, 'sine', 0.05)
    if (ready) { tone(784, 0.05, 0.14, 'triangle', 0.1); tone(1175, 0.14, 0.26, 'triangle', 0.1) }
  },
  /** Kitchen: that station is busy, two soft knocks going down. */
  kitchenNo() { if (!on()) return; boom(300, 0, 0.09, 0.12, 190); boom(240, 0.1, 0.12, 0.1, 150) },
  /** Kitchen: a move is taken back, the clock spun round. */
  kitchenRewind() { if (!on()) return; tone(700, 0, 0.14, 'triangle', 0.07, 380); hiss(0, 0.12, 0.03, 2500, 900) },
  /** Kitchen: dinner is ready by 7:00, a C chord; at par it runs on up and rings. */
  kitchenServed(best = false) {
    if (!on()) return
    ;(best ? [523, 659, 784, 1047, 1319] : [523, 659, 784]).forEach((f, i) => { tone(f, i * 0.09, 0.45, 'triangle', 0.1); tone(f * 2, i * 0.09, 0.2, 'sine', 0.04) })
    if (best) { hiss(0.45, 0.5, 0.04, 5000, 9000); [1047, 1319, 1568].forEach(f => tone(f, 0.5, 0.8, 'sine', 0.07)) }
  },
  /** Kitchen: dinner is late, two notes down. */
  kitchenLate() { if (!on()) return; tone(494, 0, 0.22, 'triangle', 0.1); tone(392, 0.2, 0.4, 'triangle', 0.1) },
  /** Alibi: a bar moves half an hour, a soft wooden tick (triangle, 50 ms) a little higher later in the evening. */
  alibiStep(slot = 0) { if (!on()) return; tone(520 * Math.pow(2, Math.min(slot, 12) / 24), 0, 0.05, 'triangle', 0.06) },
  /** Alibi: two guests' bars meet as their stories say, a little two-note hello (G5 then C6). */
  alibiMeet() { if (!on()) return; tone(784, 0, 0.09, 'sine', 0.08); tone(1047, 0.07, 0.12, 'sine', 0.08) },
  /** Alibi: a meeting comes apart, the same two notes falling. */
  alibiPart() { if (!on()) return; tone(1047, 0, 0.08, 'sine', 0.05); tone(784, 0.06, 0.1, 'sine', 0.05) },
  /** Alibi: the liar is caught and the timeline snaps together, a bright C major roll up. */
  alibiSnap() { if (!on()) return; [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.07, 0.35, 'triangle', 0.08)) },
  /** Chaser: sticks rain onto the tray, seven triangle clacks running down. */
  chaseDrop() { if (!on()) return; for (let i = 0; i < 7; i++) tone(900 - i * 60, i * 0.05, 0.05, 'triangle', 0.05, 500) },
  /** Chaser: Pi drops in, the deepest thump there is (120 to 38 Hz) with a puff of noise. */
  chaseThud() { if (!on()) return; tone(120, 0, 0.26, 'sine', 0.32, 38); hiss(0, 0.16, 0.2, 900, 120) },
  /** Chaser: your hop, a quick sine up and a pip as you land. */
  chaseStep() { if (!on()) return; tone(520, 0, 0.09, 'sine', 0.11, 980); tone(1318, 0.13, 0.04, 'triangle', 0.05) },
  /** Chaser: you duck and wait, a soft sine sinking. */
  chaseWait() { if (!on()) return; tone(420, 0, 0.12, 'sine', 0.07, 260) },
  /** Chaser: your nose against a stick, a small thud and a little twang. */
  chaseBlocked() { if (!on()) return; tone(200, 0.08, 0.09, 'sine', 0.13, 120); tone(620, 0.1, 0.1, 'triangle', 0.05, 420) },
  /** Chaser: one of Pi's stomps, low sine and noise, the second (nth = 1) with a slightly higher knock. */
  chaseStomp(nth = 0) { if (!on()) return; tone(110, 0, 0.2, 'sine', 0.3, 40); hiss(0, 0.12, 0.14, 700, 150); tone(260 + nth * 60, 0, 0.05, 'triangle', 0.05) },
  /** Chaser: Pi flat against a stick, a smack, then the stick twanging down with three little stars. A step higher for each one in a row; row 0 is the second, softer bump. */
  chaseBonk(row = 1) {
    if (!on()) return
    if (row === 0) { tone(170, 0, 0.07, 'sine', 0.16, 90); tone(420, 0.02, 0.08, 'triangle', 0.05, 330); return }
    const f = 300 * 2 ** (Math.min(row, 6) / 6)
    tone(150, 0, 0.14, 'sine', 0.34, 60); hiss(0, 0.07, 0.24, 3200, 400); tone(330, 0, 0.05, 'square', 0.07)
    for (let i = 0; i < 6; i++) tone(f * (i % 2 ? 1.25 : 1), 0.09 + i * 0.055, 0.07, 'triangle', 0.13 * (1 - i / 7), f * (i % 2 ? 1 : 1.25))
    for (let i = 0; i < 3; i++) tone(2100 + i * 260, 0.3 + i * 0.09, 0.12, 'sine', 0.035)
  },
  /** Chaser: Pi's jaws snap shut right beside you, a click and a squeak going up. */
  chaseNear() { if (!on()) return; hiss(0.02, 0.05, 0.2, 5000, 1200); tone(1500, 0.03, 0.03, 'square', 0.05); tone(700, 0.06, 0.16, 'sine', 0.12, 1500) },
  /** Chaser: safe behind a stick, a breath let out. */
  chasePhew() { if (!on()) return; hiss(0, 0.22, 0.05, 1800, 500); tone(760, 0, 0.2, 'sine', 0.06, 430) },
  /** Chaser: Pi leaps for you, two notes climbing for as long as it's in the air. */
  chaseLeap() { if (!on()) return; tone(180, 0, 0.42, 'sawtooth', 0.045, 760); tone(360, 0, 0.42, 'sine', 0.06, 1200) },
  /** Chaser: caught, a splat, then four sawtooth notes going wah-wah down. */
  chaseCaught() { if (!on()) return; boom(110, 0, 0.34, 0.4, 32); hiss(0, 0.2, 0.32, 2400, 160); tone(900, 0.02, 0.12, 'triangle', 0.08, 200); [392, 370, 349, 311].forEach((f, i) => tone(f, 0.42 + i * 0.13, i === 3 ? 0.4 : 0.12, 'sawtooth', 0.045, i === 3 ? 262 : f)) },
  /** Chaser: the door swings open and you jump, a sine swinging up and two bright notes. */
  chaseDoor() { if (!on()) return; tone(400, 0, 0.18, 'sine', 0.1, 1100); [784, 988].forEach((f, i) => tone(f, 0.08 + i * 0.07, 0.14, 'triangle', 0.09)); tone(500, 0.2, 0.36, 'sine', 0.06, 1500) },
  /** Chaser: the door slams on Pi, a crack of noise over a deep thump, then Pi sliding down it. */
  chaseSlam() { if (!on()) return; boom(95, 0, 0.3, 0.42, 34); hiss(0, 0.14, 0.4, 4200, 250); tone(210, 0, 0.07, 'square', 0.09); tone(620, 0.12, 0.45, 'sine', 0.05, 180) },
  /** Chaser: out, five triangle notes up C major and a soft high chord. */
  chaseEscape() { if (!on()) return; [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, i * 0.075, i === 4 ? 0.5 : 0.18, 'triangle', 0.14)); [1046, 1318, 1568].forEach(f => tone(f, 0.42, 0.5, 'sine', 0.05)) },
  /** Chaser: undo, everyone whisked backwards. */
  chaseUndo() { if (!on()) return; tone(900, 0, 0.2, 'triangle', 0.07, 300); tone(1400, 0, 0.2, 'sawtooth', 0.015, 260) },
  /** Chaser: Gobb rolls, a low rumble climbing for as long as it goes, with a click for every square. */
  chaseRoll(squares = 1) { if (!on()) return; const d = 0.1 + squares * 0.065; tone(70, 0.1, d, 'sawtooth', 0.09, 130); hiss(0.1, d, 0.16, 300, 900); for (let i = 0; i < squares; i++) tone(260 + i * 50, 0.13 + (i / squares) ** 0.67 * d, 0.03, 'square', 0.04) },
  /** Chaser: Gobb hits a stick, a glassy clack over a thump. */
  chaseSmack() { if (!on()) return; tone(1900, 0, 0.05, 'triangle', 0.13); tone(1250, 0.01, 0.12, 'triangle', 0.1, 900); tone(130, 0, 0.16, 'sine', 0.3, 50) },
  /** Chaser: Boing leaps, a jaw-harp spring; the second leap (nth = 1) is higher. */
  chaseSpring(nth = 0) { if (!on()) return; const f = nth ? 210 : 160; tone(f, 0, 0.3, 'triangle', 0.16, f * 3.2); for (let i = 0; i < 4; i++) tone(f * (2 + (i % 2)), 0.04 + i * 0.05, 0.06, 'sine', 0.05, f * (3 - (i % 2))) },
  /** Chaser: Boing lands, a wet slap. */
  chaseSplat() { if (!on()) return; tone(300, 0, 0.1, 'sine', 0.16, 110); hiss(0, 0.07, 0.14, 1200, 400) },
  /** Chaser: Boing's tongue shoots out. */
  chaseLick() { if (!on()) return; tone(300, 0, 0.1, 'sawtooth', 0.05, 1500); hiss(0.05, 0.1, 0.18, 3000, 500) },
  /** Chaser: Boing is too close to leap, two grumbles. */
  chaseSulk() { if (!on()) return; tone(120, 0, 0.13, 'sawtooth', 0.07, 90); tone(140, 0.15, 0.16, 'sawtooth', 0.07, 80) },
  /** Chaser: Floss drifts, a breath of air and two far-off notes sliding up. */
  chaseFloat() { if (!on()) return; hiss(0, 0.4, 0.07, 700, 1800); [660, 698].forEach((f, i) => tone(f, i * 0.12, 0.26, 'sine', 0.05, f * 1.12)) },
  /** Chaser: Gumbo counts its hops, C5 E5 G5. */
  chaseCount(nth = 0) { if (!on()) return; tone([523, 659, 784][nth], 0, 0.16, 'triangle', 0.1) },
  /** Chaser: Gumbo's nap, a yawn sliding down, then one snore. */
  chaseNap() { if (!on()) return; tone(420, 0, 0.4, 'sine', 0.09, 170); hiss(0.45, 0.45, 0.12, 260, 520); tone(75, 0.45, 0.4, 'sawtooth', 0.03, 105) },
  /** Past Me: one turn. Each self on the set has its own note of a G chord (G4 B4 D5), yours the loudest, so more of you makes a fuller step. Under it, snow crunches twice. */
  pastStep(selves = 1) { if (!on()) return; hiss(0, 0.05, 0.11, 2400, 800); hiss(0.075, 0.045, 0.07, 1900, 650); [392, 494, 587].slice(0, selves).forEach((f, i) => tone(f, i * 0.012, 0.07, 'triangle', i === selves - 1 ? 0.09 : 0.035)) },
  /** Past Me: a pad goes down and its ice door sinks open, a low click, two notes up (E5 B5) and a glint of ice. */
  pastOpen() { if (!on()) return; tone(190, 0, 0.05, 'sine', 0.14, 120); [1976, 2637, 3136].forEach((f, i) => tone(f, 0.16 + i * 0.045, 0.2, 'sine', 0.022)); tone(659, 0.05, 0.09, 'triangle', 0.09); tone(988, 0.12, 0.14, 'triangle', 0.09) },
  /** Past Me: the pad is let go, a falling note and a soft thud in the snow as the door shuts. */
  pastShut() { if (!on()) return; hiss(0.09, 0.14, 0.09, 700, 240); tone(659, 0, 0.08, 'triangle', 0.07, 440); tone(150, 0.08, 0.09, 'sine', 0.15, 80) },
  /** Past Me: a shut door rattles, three quick low square knocks. */
  pastLocked() { if (!on()) return; [0, 0.06, 0.12].forEach(t => tone(210, t, 0.04, 'square', 0.04, 160)) },
  /** Past Me: rewind. The snow falls up: footsteps sucked back in, faster and higher, under a rising breath of wind, then a note as the new self appears. `ms` is how long it takes. */
  pastRewind(ms = 380) { if (!on()) return; const s = ms / 1000, n = Math.max(3, Math.round(s * 16)); hiss(0, s, 0.06, 400, 3200); for (let i = 0; i < n; i++) { const at = s * (1 - (1 - i / n) ** 1.5); hiss(at, 0.05, 0.03 + 0.05 * (i / n), 700, 2600); tone(330 * 2 ** (i / n), at, 0.05, 'triangle', 0.035, 392 * 2 ** (i / n)) } tone(1320, s + 0.02, 0.07, 'triangle', 0.09) },
  /** Past Me: somebody says something, a few blips as many as the line is long. Everybody is you, so it is one voice; an earlier self's has a cold echo. */
  pastSay(past: boolean, letters: number, feel?: string) {
    if (!on()) return
    if (feel === 'sad') { [600, 540, 470, 390].forEach((p, i) => { tone(p, i * 0.17, 0.16, 'triangle', 0.055, p * 0.86) }); return }
    for (let i = 0; i < Math.min(6, 2 + Math.round(letters / 7)); i++) { const p = 620 * [1, 1.18, 0.92, 1.26, 1.05, 0.88][i], t = i * 0.085; tone(p, t, 0.07, past ? 'sine' : 'triangle', 0.055, p * 1.14); if (past) { tone(p * 2, t + 0.05, 0.12, 'sine', 0.014); tone(p, t + 0.14, 0.09, 'sine', 0.018) } }
  },
  /** Past Me: out. Every self's note in turn and a high G, then all of them held together. */
  pastOut(selves = 2) { if (!on()) return; const ns = [...[392, 494, 587].slice(0, selves), 784]; ns.forEach((f, i) => { tone(f, i * 0.09, 0.14, 'triangle', 0.12); tone(f, ns.length * 0.09 + 0.05, 0.5, 'triangle', 0.08) }) },
  /** Past Me: "Can't be done", one round of colour spreading, a sine swelling up a fourth, higher each round. */
  pastSpread(round = 0) { if (!on()) return; const f = 330 * Math.pow(2, (round * 4) / 12); tone(f, 0, 0.16, 'sine', 0.12, f * 1.335) },
  /** Achoo: a creature nudged a square, a soft two-step shuffle. */
  achooNudge() { if (!on()) return; tone(300, 0, 0.05, 'triangle', 0.09, 380); tone(380, 0.055, 0.05, 'triangle', 0.07, 470) },
  /** Achoo: "ah… ah…", two rising breaths in the creature's own voice (the elephant is low, the mouse is high). */
  achooGasp(who = 0) { if (!on()) return; const f = SNIFFLE[who % SNIFFLE.length]; tone(f, 0, 0.11, 'triangle', 0.08, f * 1.25); tone(f * 1.2, 0.14, 0.14, 'triangle', 0.1, f * 1.7) },
  /** Achoo: "CHOO!", a fast fall in the same voice over a low thump. */
  achoo(who = 0) { if (!on()) return; const f = SNIFFLE[who % SNIFFLE.length]; tone(f * 3, 0, 0.16, 'sawtooth', 0.045, f * 0.8); tone(f * 1.6, 0, 0.12, 'triangle', 0.12, f * 0.7); tone(130, 0, 0.1, 'sine', 0.18, 60) },
  /** Digit span: the train comes in, four soft chuffs slowing down. */
  trainArrive() { if (!on()) return; [0, 0.2, 0.37, 0.52].forEach((t, i) => hiss(t, 0.11, 0.063 - i * 0.012, 1500, 380)) },
  /** Digit span: wheels over a joint in the rails, clack-clack. The same for every wagon, whatever digit is on it. */
  trainJoint() { if (!on()) return; clack(0.03); clack(0.1, 0.8) },
  /** Digit span: the last wagon is in the tunnel, a low hollow whoosh. */
  trainTunnel() { if (!on()) return; hiss(0, 0.3, 0.05, 900, 240); tone(330, 0, 0.25, 'sine', 0.04, 190) },
  /** Digit span: the no-th wagon called back, a clack and the note of its place in the row. Never of its digit, or of right and wrong. */
  trainRoll(no = 1) { if (!on()) return; clack(0, 0.9); tone(hexNote(no - 1) * 2, 0.02, 0.16, 'triangle', 0.09) },
  /** Digit span: a wagon sent away again, a clack and a small fall. */
  trainBack() { if (!on()) return; clack(0, 0.6); tone(440, 0, 0.08, 'sine', 0.05, 330) },
  /** Digit span: no wagon left to call, two flat toots. */
  trainNone() { if (!on()) return; tone(233, 0, 0.09, 'triangle', 0.08, 220); tone(233, 0.12, 0.12, 'triangle', 0.08, 196) },
  /** Digit span: all right, a toot-toooot on a three-voiced whistle, a little higher and longer with every wagon (4 up). A new best adds a leap up. */
  trainRight(n = 4, best = false) {
    if (!on()) return
    const up = 2 ** (Math.min(8, Math.max(0, n - 4)) / 12), long = 0.26 + Math.min(0.2, n * 0.02)
    for (const [at, dur] of [[0.02, 0.12], [0.18, long]]) { for (const f of [698, 880, 1047]) tone(f * up * 0.97, at, dur, 'triangle', 0.065, f * up); hiss(at, dur * 0.7, 0.03, 4200, 2200) }
    if (best) { tone(784, 0.42, 0.12, 'triangle', 0.12); tone(1568, 0.53, 0.4, 'triangle', 0.12) }
  },
  /** Digit span: somebody pops up in the i-th wagon. */
  trainRide(i = 0) { if (!on()) return; const f = 520 + Math.min(i, 10) * 60; tone(f, 0, 0.06, 'sine', 0.045, f * 1.45) },
  /** Digit span: the train pulls away, chuffs that come faster and faster. */
  trainLeave() { if (!on()) return; [0, 0.13, 0.24, 0.33, 0.41, 0.48].forEach((t, i) => hiss(t, 0.11, 0.07 - i * 0.008, 1500, 380)) },
  /** Digit span: the first wrong wagon stops dead, a short squeal and a knock. Softer when only one was wrong. */
  trainBrake(close = false) { if (!on()) return; tone(1500, 0, 0.16, 'sawtooth', close ? 0.009 : 0.018, 900); tone(330, 0, 0.12, 'triangle', 0.13, 170); hiss(0, 0.08, close ? 0.06 : 0.1, 1400, 300) },
  /** Digit span: the i-th wagon behind it runs into the one in front. */
  trainBump(i = 1) { if (!on()) return; tone(Math.max(220, 374 - i * 14), 0, 0.07, 'triangle', 0.1, 190); hiss(0, 0.03, 0.06, 1800, 500) },
  /** Digit span: the wrong wagons show what was on them, two soft notes falling. */
  trainTruth() { if (!on()) return; tone(392, 0.05, 0.16, 'triangle', 0.08, 370); tone(311, 0.22, 0.28, 'triangle', 0.08, 294) },
  /** Deck Run: Pi tosses you a card. A short papery flick, a hair higher for each. */
  deckDeal(i = 0) { if (!on()) return; hiss(0, 0.07, 0.06, 5200, 1500); tone(900 + i * 45, 0.03, 0.03, 'triangle', 0.03) },
  /** Deck Run: a card leaves your hand. */
  deckLay() { if (!on()) return; hiss(0, 0.05, 0.05, 4200, 1400) },
  /** Deck Run: it lands on the line. A number card slaps down, an operator clicks like a chip. */
  deckLand(num: boolean) { if (!on()) return; if (num) { tone(420, 0, 0.06, 'triangle', 0.12, 210); hiss(0, 0.045, 0.12, 2600, 500) } else clink(0, 0, 0.08) },
  /** Deck Run: the wrong kind of card, or one that is already down. Two dull knocks, like a head shaken. */
  deckOrder() { if (!on()) return; tone(330, 0, 0.06, 'triangle', 0.07, 280); tone(300, 0.08, 0.07, 'triangle', 0.06, 250) },
  /** Deck Run: a card that can't go there bumps the line, 0.15 s after the tap, when it gets there. */
  deckNo() { if (!on()) return; tone(300, 0.15, 0.1, 'triangle', 0.11, 190); hiss(0.15, 0.05, 0.08, 1600, 400) },
  /** Deck Run: and is back in your hand. */
  deckBack() { if (!on()) return; tone(360, 0, 0.05, 'triangle', 0.07, 240); hiss(0, 0.04, 0.05, 2200, 600) },
  /** Deck Run: the line lands on the target. A soft C major hum. */
  deckExact() { if (!on()) return; [523, 659, 784].forEach((f, i) => tone(f, i * 0.04, 0.32, 'sine', 0.06)) },
  /** Deck Run: one card scores, a five-note step higher each, with its chips. A perk rings on top. */
  deckScore(i = 0, perk = false) { if (!on()) return; const f = deckNote(i); tone(f, 0, 0.13, 'triangle', 0.13); clink(0.03, i, 0.045); if (perk) { tone(f * 2, 0.03, 0.2, 'sine', 0.07); tone(f * 3, 0.05, 0.16, 'sine', 0.035) } },
  /** Deck Run: All in, the whole line at once. */
  deckBonus() { if (!on()) return; [784, 988, 1175].forEach(f => tone(f, 0, 0.26, 'triangle', 0.08)) },
  /** Deck Run: par. The last card slams, the bell rings, and a stack of chips lands under a climb to G6. */
  deckPar() { if (!on()) return; tone(150, 0, 0.16, 'sine', 0.26, 60); tone(420, 0, 0.07, 'triangle', 0.14, 200); hiss(0, 0.1, 0.18, 2400, 300); [2093, 4186, 5600].forEach((f, i) => tone(f, 0, 0.9 - i * 0.25, 'sine', 0.09 / (i + 1))); [784, 1046, 1318, 1568].forEach((f, i) => tone(f, 0.1 + i * 0.07, i === 3 ? 0.45 : 0.16, 'triangle', 0.12)); for (let i = 0; i < 6; i++) clink(0.12 + i * 0.045, i, 0.04) },
  /** Deck Run: Pi can't reach the bell. Two soft notes, down. */
  deckShort() { if (!on()) return; tone(440, 0, 0.16, 'triangle', 0.08, 415); tone(349, 0.16, 0.26, 'triangle', 0.08, 330) },
  /** Deck Run: the hand given up, cards swept off the table. */
  deckPass() { if (!on()) return; hiss(0, 0.16, 0.07, 2600, 700) },
  /** Deck Run: Pi slides its own line over. */
  deckSlide() { if (!on()) return; hiss(0, 0.28, 0.07, 1500, 3800) },
  /** Deck Run: one card of it turns over, a step higher each. */
  deckTurn(i = 0) { if (!on()) return; hiss(0, 0.04, 0.06, 5000, 1800); tone(deckNote(i), 0.01, 0.08, 'triangle', 0.06) },
  /** Deck Run: a perk picked, a sparkly run up. */
  perk() { if (!on()) return; [880, 1108, 1318, 1760].forEach((f, i) => tone(f, i * 0.045, 0.14, 'sine', 0.1)) },
  /** Gears: a gear clacks onto its peg, a square click and a low sine thunk, a little lower for a bigger gear (r = 1, 2, 3). */
  gearPlace(r = 1) { if (!on()) return; tone(1500 - r * 200, 0, 0.02, 'square', 0.04); tone(260 - r * 40, 0.01, 0.09, 'sine', 0.14, 140 - r * 20) },
  /** Gears: a gear lifted off its peg, a soft sine falling from 700 to 300 Hz. */
  gearLift() { if (!on()) return; tone(700, 0, 0.1, 'sine', 0.07, 300) },
  /** Gears: the output turning for a second, short square ticks spread over it, 6 per second at ×1 (so ×2 ticks twice as fast), at most 14. */
  gearRun(speed = 1) { if (!on()) return; const n = Math.max(2, Math.min(Math.round(6 * speed), 14)); for (let i = 0; i < n; i++) tone(1900, i / n, 0.012, 'square', 0.025) },
  /** Gears: the machine jams, a low clunk gliding down an octave and a long quiet sawtooth creak. */
  gearJam() { if (!on()) return; tone(170, 0, 0.18, 'sine', 0.16, 85); tone(140, 0.08, 0.45, 'sawtooth', 0.025, 95) },
  /** Gears: the output turns the wrong way, two falling triangle notes. */
  gearWrongWay() { if (!on()) return; tone(520, 0, 0.12, 'triangle', 0.09, 390); tone(390, 0.12, 0.14, 'triangle', 0.08, 300) },
  /** Gears: the machine runs as the goal asks, a quick ratchet of four rising clicks, then C6 E6 G6. */
  gearSolve() { if (!on()) return; [0, 0.05, 0.1, 0.15].forEach((t, i) => tone(1200 + i * 150, t, 0.015, 'square', 0.03)); [1046, 1318, 1568].forEach((f, i) => tone(f, 0.22 + i * 0.08, 0.3, 'triangle', 0.12)) },
}

/**
 * A beat clock on the audio clock, for rhythm games (Beat Tables). Ticks are
 * scheduled ahead on the AudioContext's own time, so they land on the beat
 * however busy the page is; setTimeout only decides when to schedule the next
 * few. `times` are ms from the first tick; `tick(i, when)` plays beat i at
 * audio time `when` (use `tickAt`). Returns `t0`, the performance.now() time of
 * beat 0, for the game's frame loop, and `stop`. With the sound off it plays
 * nothing but still keeps time.
 */
export function beatClock(times: readonly number[], tick: (i: number, when: number) => void, leadMs = 300): { t0: number; stop: () => void } {
  const t0 = performance.now() + leadMs
  if (!on()) return { t0, stop: () => {} }
  const c = ac()
  void c.resume?.()
  const start = c.currentTime + leadMs / 1000
  let next = 0
  const pump = () => {
    const until = c.currentTime + 0.15
    while (next < times.length && start + times[next] / 1000 < until) { tick(next, start + times[next] / 1000); next++ }
  }
  pump()
  const id = window.setInterval(pump, 25)
  return { t0, stop: () => clearInterval(id) }
}

/** Beat Tables' tick for the beat clock: Chime's woodblock, at an exact audio time; higher and louder on the first beat of a bar. */
export function tickAt(when: number, down = false) {
  if (!on()) return
  const c = ac()
  tone(down ? 1560 : 1150, Math.max(0, when - c.currentTime), down ? 0.03 : 0.02, 'square', down ? 0.03 : 0.016)
}

/** How long a sound takes from the audio clock to the speaker, where the browser says. No speaker of its own needs more than 0.3 s. */
const latency = (c: AudioContext) => Math.min(0.3, Math.max(0, c.outputLatency || c.baseLatency || 0))
/** What a Beat (src/lib/beat.ts) listens to: the sound coming out of the speaker now, or nothing while there is none, and the page's own clock. */
export const heard: Source = {
  audio: () => { try { if (!on()) return null; const c = ac(); return c.state === 'running' ? c.currentTime - latency(c) : null } catch { return null } },
  page: () => performance.now() / 1000,
}

export const buzz = (ms: number | number[] = 60) => { try { navigator.vibrate?.(ms) } catch { /* not supported */ } }
