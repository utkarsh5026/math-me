import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'
import type { Kind } from './chaser-monsters'
import type { Tell } from './chaser-monster-show'

/**
 * Chaser, prototype: the sound of every moment. The real game's sounds where
 * the moment is the same, and new ones made the way src/lib/sound.ts makes
 * its own (short tones and noise, no files). They move into `sfx` if the
 * monsters are built.
 */
let ctx: AudioContext | null = null
const ac = () => { ctx ??= new AudioContext(); if (ctx.state === 'suspended') void ctx.resume(); return ctx }

function tone(f: number, at: number, dur: number, type: OscillatorType, vol: number, to?: number) {
  const c = ac(), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02)
}
function hiss(at: number, dur: number, vol: number, from: number, to: number) {
  const c = ac(), n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), t = c.currentTime + at
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / n) * Math.PI)
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
  s.buffer = b; f.type = 'bandpass'; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(vol, t)
  s.connect(f).connect(g).connect(c.destination); s.start(t)
}

export function play(e: Tell, kind: Kind) {
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return
  // The page's sound switch covers these too.
  const loud = getData().sound
  switch (e.k) {
    case 'drop': sfx.chaseDrop(); break
    case 'thud': sfx.chaseThud(); buzz(35); break
    case 'step': sfx.chaseStep(); break
    case 'wait': sfx.chaseWait(); break
    case 'blocked': sfx.chaseBlocked(); buzz(12); break
    case 'hop':
      buzz(14)
      // Boing lands with a wet slap; Gumbo counts up C, E, G.
      if (kind === 'boing') { if (loud) { tone(300, 0, 0.1, 'sine', 0.16, 110); hiss(0, 0.07, 0.2, 900, 400) } } else { sfx.chaseStomp(Math.min(e.nth, 1)); if (kind === 'gumbo' && loud) tone([523, 659, 784][e.nth], 0, 0.16, 'triangle', 0.1) }
      break
    case 'bonk': sfx.chaseBonk(e.row); if (e.row) buzz(45); break
    case 'near': sfx.chaseNear(); buzz(25); break
    case 'phew': sfx.chasePhew(); break
    case 'leap': sfx.chaseLeap(); break
    case 'caught': sfx.chaseCaught(); buzz(130); break
    case 'door': sfx.chaseDoor(); break
    case 'slam': sfx.chaseSlam(); buzz(90); break
    case 'won': sfx.chaseEscape(); break
    case 'undo': sfx.chaseUndo(); break
    // Gobb: a rumble, longer the further it rolls, with a click for each square; then a glassy clack.
    case 'roll': if (loud) { const d = 0.1 + e.squares * 0.065; tone(70, 0.1, d, 'sawtooth', 0.09, 130); hiss(0.1, d, 0.3, 200, 700); for (let i = 0; i < e.squares; i++) tone(260 + i * 50, 0.13 + (i / e.squares) ** 0.67 * d, 0.03, 'square', 0.04) } break
    case 'smack': buzz(40); if (loud) { tone(1900, 0, 0.05, 'triangle', 0.13); tone(1250, 0.01, 0.12, 'triangle', 0.1, 900); tone(130, 0, 0.16, 'sine', 0.3, 50) } break
    // Boing: a jaw-harp spring, the second one higher.
    case 'spring': if (loud) { const f = e.nth ? 210 : 160; tone(f, 0, 0.3, 'triangle', 0.16, f * 3.2); for (let i = 0; i < 4; i++) tone(f * (2 + (i % 2)), 0.04 + i * 0.05, 0.06, 'sine', 0.05, f * (3 - (i % 2))) } break
    case 'lick': if (loud) { tone(300, 0, 0.1, 'sawtooth', 0.05, 1500); hiss(0.05, 0.1, 0.3, 2400, 500) } break
    case 'sulk': if (loud) { tone(120, 0, 0.13, 'sawtooth', 0.07, 90); tone(140, 0.15, 0.16, 'sawtooth', 0.07, 80) } break
    // Floss: a breath of air and a wobbling, far-off hum.
    case 'float': if (loud) { hiss(0, 0.4, 0.22, 500, 1500); [660, 698].forEach((f, i) => tone(f, i * 0.12, 0.26, 'sine', 0.05, f * 1.12)) } break
    // Gumbo: a yawn sliding down, then one snore.
    case 'nap': if (loud) { tone(420, 0, 0.4, 'sine', 0.09, 170); hiss(0.45, 0.45, 0.3, 180, 420); tone(75, 0.45, 0.4, 'sawtooth', 0.03, 105) } break
  }
}
