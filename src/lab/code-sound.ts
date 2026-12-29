import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'
import { mayPlay } from '../components/show/stage'
import type { Look, Tell } from './code-show'

/** The lab's own sounds, made like the ones in src/lib/sound.ts: iron, wood and feathers. The owls keep the voices they have. They move into `sfx` with the look that is picked. */
let ctx: AudioContext | null = null
function tone(freq: number, start: number, dur: number, type: OscillatorType, vol: number, to?: number) {
  const c = (ctx ??= new AudioContext()), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + start
  o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02)
}
function hiss(start: number, dur: number, vol: number, from: number, to: number) {
  const c = (ctx ??= new AudioContext()), n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), t = c.currentTime + start
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n)
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
  s.buffer = b; f.type = 'lowpass'; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(vol, t)
  s.connect(f).connect(g).connect(c.destination); s.start(t)
}

/** When each kind of sound last played, so a stream of them never turns to mush. */
const last: Partial<Record<Tell['k'], number>> = {}
export function play(e: Tell, look: Look) {
  if (!mayPlay()) return
  const now = performance.now()
  if (now - (last[e.k] ?? -99) < 45) return
  last[e.k] = now
  // The owls' voices are the game's own, and mind the sound setting themselves.
  switch (e.k) {
    case 'look': sfx.ponder(); return
    case 'answer': sfx.hoot(e.j, e.yes); buzz(e.yes ? 12 : 25); return
    case 'again': case 'doze': case 'wake': sfx.ruffle(); return
    case 'puff': sfx.hoot(e.j, false); return
    case 'hello': sfx.hoot(e.j, true); return
    case 'cheer': sfx.hootChorus(); return
  }
  if (e.k === 'tick') buzz(6); else if (e.k === 'clank') buzz(60); else if (e.k === 'open') buzz(35)
  if (!getData().sound) return
  switch (e.k) {
    // A digit goes by: a dry click with a small wooden knock under it, a little higher for a bigger digit.
    case 'tick': tone(1100 + e.v * 70, 0, 0.025, 'square', 0.026); tone(250 + e.v * 14, 0, 0.05, 'sine', 0.1, 170); break
    // It drops into place.
    case 'stop': tone(150, 0, 0.07, 'sine', 0.13, 80); hiss(0, 0.03, 0.05, 1800, 400); break
    case 'flap': hiss(0, 0.09, 0.07, 900, 260); hiss(0.12, 0.08, 0.05, 800, 240); if (e.far) hiss(0.24, 0.07, 0.03, 700, 220); break
    case 'perch': if (e.on === 'branch') { tone(230, 0, 0.06, 'sine', 0.12, 120); tone(620, 0.03, 0.09, 'triangle', 0.018, 520) } else { tone(300, 0, 0.05, 'sine', 0.12, 170); tone(1240, 0, 0.1, 'triangle', 0.02) } break
    case 'pull': [0, 0.035, 0.07].forEach((t, i) => tone(420 + i * 60, t, 0.02, 'square', 0.03)); break
    // Iron stops dead: a low knock and two notes that don't agree, cut short.
    case 'clank': tone(120, 0, 0.13, 'sine', 0.26, 55); tone(611, 0, 0.16, 'triangle', 0.08); tone(873, 0, 0.12, 'triangle', 0.06); hiss(0, 0.06, 0.16, 3000, 400); break
    case 'click': tone(1500, 0, 0.02, 'square', 0.05); tone(700, 0.04, 0.05, 'triangle', 0.12); tone(180, 0.04, 0.08, 'sine', 0.18, 90); break
    case 'open':
      sfx.win()
      if (look === 'door') tone(170, 0, 0.45, 'sawtooth', 0.02, 330); else if (look === 'padlock') [0, 0.05, 0.1].forEach((t, i) => tone(520 + i * 240, t, 0.12, 'triangle', 0.06, 900 + i * 300)); else { tone(300, 0, 0.3, 'triangle', 0.08, 900); tone(900, 0.3, 0.25, 'triangle', 0.05, 420) }
  }
}
