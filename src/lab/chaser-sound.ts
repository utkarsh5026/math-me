import { getData } from '../lib/storage'

/** The lab's own sounds for the livelier Chaser, made the way src/lib/sound.ts makes them. They move into `sfx` if this gets built. */
let ctx: AudioContext | null = null
const on = () => { try { return getData().sound && typeof AudioContext !== 'undefined' } catch { return false } }
/** The intro can play before the first tap, when a browser keeps sound off; waking it on every sound picks it up from the first tap on. */
const ac = () => { ctx ??= new AudioContext(); if (ctx.state === 'suspended') void ctx.resume(); return ctx }

function tone(freq: number, start: number, dur: number, type: OscillatorType, vol: number, to = freq) {
  const c = ac(), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + start
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02)
}
/** A puff of noise through a filter, for thuds, splats and slams. */
function hiss(start: number, dur: number, vol: number, from: number, to: number) {
  const c = ac(), n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), t = c.currentTime + start
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n)
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
  s.buffer = b; f.type = 'lowpass'; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(vol, t)
  s.connect(f).connect(g).connect(c.destination); s.start(t)
}
const play = (go: () => void) => { if (on()) go() }

export const sounds = {
  drop: () => play(() => { for (let i = 0; i < 7; i++) tone(900 - i * 60, i * 0.05, 0.05, 'triangle', 0.05, 500) }),
  thud: () => play(() => { tone(120, 0, 0.26, 'sine', 0.32, 38); hiss(0, 0.16, 0.2, 900, 120) }),
  step: () => play(() => { tone(520, 0, 0.09, 'sine', 0.11, 980); tone(1318, 0.13, 0.04, 'triangle', 0.05) }),
  wait: () => play(() => tone(420, 0, 0.12, 'sine', 0.07, 260)),
  blocked: () => play(() => { tone(200, 0.08, 0.09, 'sine', 0.13, 120); tone(620, 0.1, 0.1, 'triangle', 0.05, 420) }),
  hop: (big: boolean, nth: number) => play(() => { tone(big ? 110 : 190, 0, big ? 0.2 : 0.11, 'sine', big ? 0.3 : 0.2, big ? 40 : 95); hiss(0, big ? 0.12 : 0.05, big ? 0.14 : 0.06, 700, 150); tone(260 + nth * 60, 0, 0.05, 'triangle', 0.05) }),
  /** The stick twangs a step higher each time Pi falls for it again. */
  bonk: (row: number) => play(() => {
    const f = 300 * 2 ** (Math.min(row, 6) / 6)
    tone(150, 0, 0.14, 'sine', 0.34, 60); hiss(0, 0.07, 0.24, 3200, 400); tone(330, 0, 0.05, 'square', 0.07)
    for (let i = 0; i < 6; i++) tone(f * (i % 2 ? 1.25 : 1), 0.09 + i * 0.055, 0.07, 'triangle', 0.13 * (1 - i / 7), f * (i % 2 ? 1 : 1.25))
    for (let i = 0; i < 3; i++) tone(2100 + i * 260, 0.3 + i * 0.09, 0.12, 'sine', 0.035)
  }),
  tap: () => play(() => { tone(170, 0, 0.07, 'sine', 0.16, 90); tone(420, 0.02, 0.08, 'triangle', 0.05, 330) }),
  near: () => play(() => { hiss(0.02, 0.05, 0.2, 5000, 1200); tone(1500, 0.03, 0.03, 'square', 0.05); tone(700, 0.06, 0.16, 'sine', 0.12, 1500) }),
  phew: () => play(() => { hiss(0, 0.22, 0.05, 1800, 500); tone(760, 0, 0.2, 'sine', 0.06, 430) }),
  leap: () => play(() => { tone(180, 0, 0.42, 'sawtooth', 0.045, 760); tone(360, 0, 0.42, 'sine', 0.06, 1200) }),
  caught: () => play(() => { tone(110, 0, 0.34, 'sine', 0.4, 32); hiss(0, 0.2, 0.32, 2400, 160); tone(900, 0.02, 0.12, 'triangle', 0.08, 200); [392, 370, 349, 311].forEach((f, i) => tone(f, 0.42 + i * 0.13, i === 3 ? 0.4 : 0.12, 'sawtooth', 0.045, i === 3 ? 262 : f)) }),
  door: () => play(() => { tone(400, 0, 0.18, 'sine', 0.1, 1100); [784, 988].forEach((f, i) => tone(f, 0.08 + i * 0.07, 0.14, 'triangle', 0.09)); tone(500, 0.2, 0.36, 'sine', 0.06, 1500) }),
  slam: () => play(() => { tone(95, 0, 0.3, 'sine', 0.42, 34); hiss(0, 0.14, 0.4, 4200, 250); tone(210, 0, 0.07, 'square', 0.09); tone(620, 0.12, 0.45, 'sine', 0.05, 180) }),
  won: () => play(() => { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, i * 0.075, i === 4 ? 0.5 : 0.18, 'triangle', 0.14)); [1046, 1318, 1568].forEach(f => tone(f, 0.42, 0.5, 'sine', 0.05)) }),
  undo: () => play(() => { tone(900, 0, 0.2, 'triangle', 0.07, 300); tone(1400, 0, 0.2, 'sawtooth', 0.015, 260) }),
}
