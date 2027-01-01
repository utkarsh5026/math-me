import { boom, hiss, tone } from '../../lib/audio'
import { on, sfx } from '../../lib/sound'
import type { Tell } from '../../components/rollShow'

/**
 * Proposed sounds for Roll's two new places. Only the die changes its voice:
 * stuffed felt lands with a soft, deep flump, and the brass lantern with a
 * thud and a ring. What they don't cover keeps today's sound. They move into
 * `sfx` when a look is picked.
 */
export type Place = 'basket' | 'lamp'
/** A bag of wool set down: nearly all breath, with a low note a phone can play. */
const flump = (v: number, at = 0) => { boom(118, at, 0.2, 0.3 * v, 52); hiss(at, 0.16, 0.2 * v, 620, 120); tone(196, at, 0.08, 'sine', 0.09 * v, 120) }
/** Brass: three notes that don't belong together, the high ones gone first. */
const ring = (f: number, v: number, at = 0) => { tone(f, at, 0.55, 'sine', 0.06 * v); tone(f * 2.41, at, 0.3, 'sine', 0.03 * v); tone(f * 3.9, at, 0.1, 'sine', 0.018 * v) }
const SOUNDS: Record<Place, Partial<Record<Tell['k'], (e: Tell) => void>>> = {
  basket: {
    thud: () => { flump(1.15); flump(0.4, 0.2) }, land: () => { flump(1) }, drop: () => { flump(0.35) }, lean: () => { hiss(0, 0.09, 0.05, 700, 1300) },
    roll: () => { for (let i = 0; i < 4; i++) hiss(i * 0.045, 0.05, 0.035 + i * 0.008, 900 + i * 180, 500) },
    blocked: () => { flump(0.6, 0.08); tone(420, 0.08, 0.05, 'triangle', 0.09, 300); tone(640, 0.15, 0.03, 'triangle', 0.04) }, misfit: () => { flump(0.5); tone(260, 0.05, 0.16, 'sine', 0.08, 190) },
  },
  lamp: {
    thud: () => { boom(122, 0, 0.24, 0.3, 46); ring(392, 1.2) }, land: () => { boom(112, 0, 0.24, 0.32, 42); hiss(0, 0.07, 0.12, 1200, 200); ring(349, 0.9) }, drop: () => { ring(440, 0.4) }, lean: () => { tone(523, 0, 0.1, 'sine', 0.03, 587) },
    roll: () => { for (let i = 0; i < 3; i++) tone(330 + i * 30, i * 0.05, 0.05, 'triangle', 0.03) },
    blocked: () => { flump(0.5, 0.08); ring(294, 0.7, 0.08) }, misfit: () => { ring(311, 1); ring(293, 0.8, 0.12) },
  },
}
export function rollSound(place: Place, e: Tell) {
  const own = SOUNDS[place][e.k]
  if (own) { if (on()) own(e); return }
  switch (e.k) {
    case 'toss': sfx.rollToss(); break
    case 'tick': sfx.tick(e.now); break
    case 'leap': sfx.rollLeap(); break
    case 'home': sfx.rollHome(e.stars); break
    case 'nope': sfx.rollNope(); break
    case 'chess': sfx.rollChess(); break
    case 'turn': sfx.rollTurn(e.nth); break
    case 'proved': sfx.rollProved(); break
    case 'undo': sfx.rollUndo(); break
    case 'yawn': sfx.rollYawn(); break
    case 'patter': sfx.rollPatter(); break
  }
}
