/**
 * What every sound effect is made from (Web Audio): `tone`, `hiss` and `boom`,
 * and the one way out to the speaker that they share. The sounds themselves
 * are in sound.ts.
 */
let ctx: AudioContext | null = null
let master: AudioNode | null = null
export const ac = () => (ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)())

/**
 * A compressor turns itself up by a fixed amount for its settings. This turns
 * it back down, so a sound on its own is as loud as it would be without one
 * (measured in Chromium).
 */
const MAKEUP = 0.69

/**
 * Where every sound goes: a compressor, then the speaker. Alone, a sound passes
 * through as it is. When several pile up, the total is held down instead of
 * crackling.
 */
export function out(): AudioNode {
  if (master) return master
  const c = ac(), cap = c.createDynamicsCompressor(), g = c.createGain()
  cap.threshold.value = -8; cap.knee.value = 6; cap.ratio.value = 12
  cap.attack.value = 0.002; cap.release.value = 0.15
  g.gain.value = MAKEUP
  cap.connect(g).connect(c.destination)
  return (master = cap)
}

/** When the player last touched the page, by performance.now(). */
let touched = -Infinity
/** How long after a touch a sound may still wait for the audio to start, in ms. */
const WAIT = 300

/**
 * Whether a sound asked for now would be heard now. Browsers keep the audio
 * asleep until the first touch, with its clock stopped, so everything asked for
 * before that would play at once when it wakes. Only a sound from a touch just
 * made may wait.
 */
export const awake = () => ac().state === 'running' || performance.now() - touched < WAIT

/**
 * Starts the audio on the first touch or key, and again after a phone call or
 * another app has taken it. A phone allows it only once a touch has ended, so
 * both ends of a touch count. `on` says whether the sound is switched on.
 */
export function wakeOnTouch(on: () => boolean, page: Pick<Window, 'addEventListener'> = window) {
  const wake = () => {
    touched = performance.now()
    if (!on()) return
    try { if (ac().state !== 'running') void ac().resume().catch(() => {}) } catch { /* No audio here. */ }
  }
  for (const e of ['pointerdown', 'pointerup', 'touchend', 'keydown']) page.addEventListener(e, wake, { capture: true, passive: true })
}

/** One note. With `to`, the pitch glides from `freq` to `to` over the note. */
export function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.18, to?: number) {
  if (!awake()) return
  const c = ac()
  const o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(out())
  o.start(c.currentTime + start)
  o.stop(c.currentTime + start + dur + 0.02)
}

/** A puff of noise through a closing filter, for thuds, splats and slams. It fades in over 4 ms, because starting at full volume clicks. */
export function hiss(start: number, dur: number, vol: number, from: number, to: number) {
  if (!awake()) return
  const c = ac(), n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), t = c.currentTime + start
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n)
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
  s.buffer = b; f.type = 'lowpass'; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004)
  s.connect(f).connect(g).connect(out()); s.start(t)
}

/** The lowest note a phone speaker plays well enough to count on, in Hz. */
const PHONE_LOW = 320

/**
 * The two notes that stand in for a low one on a small speaker: neighbouring
 * whole multiples of it, the first at 320 Hz or above. The ear hears two such
 * notes together as belonging to the low one, even when that one is missing.
 */
export function overtones(freq: number): [number, number] {
  const k = Math.max(2, Math.ceil(PHONE_LOW / freq))
  return [k * freq, (k + 1) * freq]
}

/** A deep sine note that falls from `freq` to `to`, with a short upper part so a phone speaker plays it too. */
export function boom(freq: number, start: number, dur: number, vol: number, to: number) {
  tone(freq, start, dur, 'sine', vol, to)
  // The upper part falls less far, or it would drop out of the phone's range as well.
  overtones(freq).forEach((f, i) => tone(f, start, Math.min(dur, 0.14), 'triangle', vol * (i ? 0.14 : 0.24), f * 0.8))
}
