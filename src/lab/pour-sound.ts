import { ac, awake, boom, hiss, out, tone } from '../lib/audio'
import { getData } from '../lib/storage'

/**
 * Pour's water, made the way real water sounds: air in a jug rings higher the
 * less of it is left, so the note climbs as the jug fills. It follows only how
 * full the jug is, which is printed under it, never the amount to make, so no
 * jug sounds "right" before the board is done.
 */
const on = () => { try { return getData().sound } catch { return false } }
/** The note of the air in a jug `f` full, in Hz. */
export const airNote = (f: number) => 270 / (1.02 - 0.76 * Math.max(0, Math.min(1, f)))
let noise: AudioBuffer | null = null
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
const rim = (f: number, at: number, dur: number, v: number) => { tone(f, at, dur, 'sine', v); tone(f * 1.004, at, dur, 'sine', v * 0.7); tone(f * 2.76, at, dur * 0.4, 'sine', v * 0.16) }

export const water = {
  /** Water runs for `dur` seconds and takes the jug from `f0` to `f1` full. */
  flow(how: 'fill' | 'pour' | 'empty' | 'water', dur: number, f0: number, f1: number) {
    if (!on()) return
    const a = airNote(f0), b = airNote(f1), n = Math.max(2, Math.round(dur / 0.065))
    rush(dur, a, b, how === 'fill' ? 0.2 : 0.15); tone(a, 0, dur, 'sine', 0.055, b)
    for (let i = 0; i < n; i++) { const f = a * (b / a) ** (i / n) * (0.9 + Math.random() * 0.3); tone(f, (i / n) * dur + Math.random() * 0.02, 0.045, 'sine', 0.05, f * 1.55) }
    if (how === 'empty') [340, 270, 210].forEach((f, i) => tone(f, dur + 0.05 + i * 0.075, 0.06, 'sine', 0.08, f * 1.5))
  },
  /** Glass picked up, put down, and set on the slats. */
  lift() { if (on()) { tone(1480, 0, 0.05, 'triangle', 0.05); tone(2230, 0.012, 0.09, 'sine', 0.03) } },
  down() { if (on()) { tone(980, 0, 0.05, 'triangle', 0.06); hiss(0, 0.03, 0.03, 3000, 800) } },
  deal(i: number) { if (on()) { tone(620 + i * 90, 0, 0.06, 'triangle', 0.08, 420); tone(2100 + i * 160, 0.01, 0.14, 'sine', 0.03) } },
  brim() { if (on()) tone(1568, 0.02, 0.09, 'triangle', 0.05) },
  no() { if (on()) { tone(250, 0, 0.09, 'triangle', 0.09, 200); tone(1200, 0, 0.03, 'sine', 0.03) } },
  /** A move drips into Pi's bucket, `f` full now. */
  drip(f: number) { if (on()) { const n = airNote(f) * 1.5; tone(n, 0, 0.06, 'sine', 0.1, n * 1.6) } },
  /** The cellar floods a step: heavier the less is left. */
  rise(left: number) { if (on()) { boom(left <= 2 ? 95 : 130, 0, 0.3, 0.2, 48); rush(0.45, 500, 240, 0.16); [0, 0.09].forEach((t, i) => tone(left <= 2 ? 740 : 520, 0.12 + t, 0.07, 'triangle', 0.05, left <= 2 ? 690 + i * 60 : 470)) } },
  bail() { if (on()) { tone(260, 0, 0.3, 'sine', 0.1, 820); [880, 1175].forEach((f, i) => tone(f, 0.3 + i * 0.08, 0.14, 'triangle', 0.09)) } },
  nose() { if (on()) { tone(330, 0, 0.16, 'triangle', 0.1, 262); tone(262, 0.17, 0.3, 'triangle', 0.1, 196); tone(150, 0.72, 0.34, 'sine', 0.14, 620) } },
  /** A finger round the rim, one glass after another; full marks adds the highest glass and lets it ring. */
  win(stars: number) { if (on()) { const s = [523, 659, 784, 1046].slice(0, stars + 1); s.forEach((f, i) => rim(f, i * 0.11, 0.75 + i * 0.1, 0.075)); if (stars === 3) rim(1568, 0.5, 1.3, 0.06) } },
  grow() { if (on()) [392, 440, 494, 587, 659].forEach((f, i) => tone(f, i * 0.1, 0.12, 'triangle', 0.06, f * 1.06)) },
  bloom(stars: number, gnome: boolean) { if (!on()) return; if (gnome) { tone(196, 0, 0.3, 'triangle', 0.12, 392); tone(784, 0.2, 0.2, 'triangle', 0.07) } else [784, 988, 1175, 1568].slice(0, stars + 1).forEach((f, i) => tone(f, i * 0.045, 0.32, 'triangle', 0.08)) },
  visitor() { if (on()) [1318, 1568, 1318, 1760].forEach((f, i) => tone(f, i * 0.07, 0.08, 'sine', 0.07)) },
}
