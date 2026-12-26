import { BPM, chordAt, notesAt, PARTS, pitch, rung, SWING, type Note, type Part } from './untangleGroove'
import { TOP } from './untangleFree'

/**
 * The band that plays Untangle's free play: fourteen instruments made in code
 * (Web Audio, no audio files) that play the groove in untangleGroove.ts, and
 * the sounds the balls make on top of it when they are pulled, plucked, poked
 * or bumped.
 *
 * `Band` only books notes on the audio clock, so it works on any context, an
 * offline one included. `Player` is the live one: it makes the audio when it is
 * first needed, books a moment ahead as time goes by, and is safe to call with
 * the sound off or before the phone allows audio.
 */

const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12)
/** Seconds in a slot of the groove. */
export const SLOT = 60 / BPM / 4

/** How each part sits in the mix: its volume, its share of the room and of the echo, and whether the kick pushes it down. */
const MIX: Record<Part, { vol: number; room: number; echo: number; pump?: true }> = {
  drums: { vol: 1.1, room: 0.08, echo: 0 }, bass: { vol: 0.72, room: 0, echo: 0, pump: true }, keys: { vol: 1.55, room: 0.3, echo: 0.06, pump: true },
  'hi-hat': { vol: 1.5, room: 0.05, echo: 0 }, marimba: { vol: 0.95, room: 0.3, echo: 0.22 }, guitar: { vol: 1.1, room: 0.2, echo: 0.1 },
  claps: { vol: 1.3, room: 0.3, echo: 0 }, flute: { vol: 0.7, room: 0.5, echo: 0.3 }, congas: { vol: 0.8, room: 0.2, echo: 0 },
  strings: { vol: 1.2, room: 0.5, echo: 0, pump: true }, bells: { vol: 0.9, room: 0.5, echo: 0.35 }, singers: { vol: 0.8, room: 0.5, echo: 0.1, pump: true },
  shaker: { vol: 1.5, room: 0.05, echo: 0 }, brass: { vol: 0.95, room: 0.3, echo: 0.15 },
}

/** A note a part has just played: from `t` for `dur` seconds, so its ball can mouth along. */
export interface Cue { part: number; t: number; dur: number }
/** The band on the board: each ball's part, where it stands (−1 left to 1 right), and how loud next to the others. */
export type Lineup = readonly { part: number; x: number; loud: number }[]
interface Seat { in: GainNode; pan: StereoPannerNode }

export class Band {
  private c: BaseAudioContext
  private rnd: () => number
  /** Everything, the room, the echo, and the groove underneath, which can fade away while the balls' own notes stay. */
  private dry: GainNode
  private room: GainNode
  private echo: GainNode
  private under: GainNode
  /** What the kick pushes down for a moment, so the beat breathes. */
  private pump: GainNode
  private seats = new Map<Part, Seat>()
  /** The balls' own notes. */
  private solo: Seat
  private hiss: AudioBuffer
  private strings = new Map<number, AudioBuffer>()
  private slot = 0
  private from = 0
  private hands = new Map<number, { step: number; loud: number; at: number }>()
  cues: Cue[] = []
  /** What to play in each slot: the groove, unless a game brings its own (Pattern's band in the lab). */
  private sheet: (slot: number) => readonly Note[]

  constructor(c: BaseAudioContext, out: AudioNode, rnd: () => number = Math.random, sheet: (slot: number) => readonly Note[] = notesAt) {
    this.c = c; this.rnd = rnd; this.sheet = sheet
    const glue = c.createDynamicsCompressor(), hall = c.createConvolver(), damp = c.createBiquadFilter(), sr = c.sampleRate
    glue.threshold.value = -18; glue.knee.value = 12; glue.ratio.value = 4; glue.attack.value = 0.006; glue.release.value = 0.16
    const gain = (v: number, to: AudioNode) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g }
    glue.connect(gain(0.8, out))
    this.dry = gain(1, glue)
    const tail = c.createBuffer(2, Math.floor(sr * 1.1), sr)
    for (let ch = 0; ch < 2; ch++) { const d = tail.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (rnd() * 2 - 1) * Math.pow(1 - i / d.length, 3.4) * 0.45 }
    hall.buffer = tail; damp.type = 'lowpass'; damp.frequency.value = 4200
    hall.connect(damp).connect(glue)
    this.room = gain(0.5, hall)
    // The echo comes back three slots later, softer and darker each time, so it plays in rhythm.
    const wait = c.createDelay(1), dull = c.createBiquadFilter()
    wait.delayTime.value = SLOT * 3; dull.type = 'lowpass'; dull.frequency.value = 2400
    wait.connect(dull).connect(glue)
    dull.connect(gain(0.42, wait))
    this.echo = gain(1, wait)
    this.under = gain(0.0001, this.dry)
    this.pump = gain(1, this.under)
    this.solo = this.seat(this.dry, 0.32, 0.26)
    this.hiss = c.createBuffer(1, sr, sr)
    const h = this.hiss.getChannelData(0)
    for (let i = 0; i < h.length; i++) h[i] = rnd() * 2 - 1
  }

  /** A place in the band: a volume, a spot from left to right, and shares sent to the room and the echo. */
  private seat(to: AudioNode, room: number, echo: number): Seat {
    const g = this.c.createGain(), pan = this.c.createStereoPanner()
    g.connect(pan); pan.connect(to)
    for (const [share, bus] of [[room, this.room], [echo, this.echo]] as const) {
      if (!share) continue
      const s = this.c.createGain()
      s.gain.value = share
      pan.connect(s).connect(bus)
    }
    return { in: g, pan }
  }
  private at(part: Part): Seat {
    let s = this.seats.get(part)
    if (!s) { const m = MIX[part]; s = this.seat(m.pump ? this.pump : this.under, m.room, m.echo); s.in.gain.value = 0; this.seats.set(part, s) }
    return s
  }
  /** Who is playing. A part not in the list goes quiet. */
  line(up: Lineup) {
    const t = this.c.currentTime, on = new Set<Part>()
    for (const { part, x, loud } of up) {
      const name = PARTS[part], s = this.at(name)
      on.add(name)
      s.in.gain.setTargetAtTime(MIX[name].vol * loud, t, 0.06)
      // Low sounds stay near the middle: a bass in one ear sounds broken.
      s.pan.pan.setTargetAtTime(x * (part < 2 ? 0.15 : 0.7), t, 0.08)
    }
    for (const [name, s] of this.seats) if (!on.has(name)) s.in.gain.setTargetAtTime(0, t, 0.08)
    this.playing = on
  }
  private playing = new Set<Part>()

  // ------------------------------------------------------------ instruments

  private env(t: number, vol: number, attack: number, dur: number) {
    const g = this.c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    return g
  }
  private osc(to: AudioNode, type: OscillatorType, freq: number, t: number, dur: number, vol: number, attack = 0.004, end?: number) {
    const o = this.c.createOscillator()
    o.type = type; o.frequency.setValueAtTime(freq, t)
    if (end) o.frequency.exponentialRampToValueAtTime(end, t + Math.min(dur, 0.12))
    o.connect(this.env(t, vol, attack, dur)).connect(to)
    o.start(t); o.stop(t + dur + 0.02)
  }
  private noise(to: AudioNode, t: number, dur: number, vol: number, type: BiquadFilterType, freq: number, q = 0.8, attack = 0.001) {
    const s = this.c.createBufferSource(), k = this.c.createBiquadFilter()
    s.buffer = this.hiss; k.type = type; k.frequency.value = freq; k.Q.value = q
    s.connect(k).connect(this.env(t, vol, attack, dur)).connect(to)
    s.start(t, this.rnd() * 0.3, dur + 0.02)
  }
  /** Bent through a filter that opens and closes: the bass and the brass. */
  private buzz(to: AudioNode, freqs: readonly number[], t: number, dur: number, vol: number, low: number, high: number, attack: number) {
    const k = this.c.createBiquadFilter(), g = this.c.createGain()
    // Moving a filter in steps is plenty here, and far cheaper on a phone.
    k.type = 'lowpass'; k.Q.value = 2.5; k.frequency.automationRate = 'k-rate'
    k.frequency.setValueAtTime(low, t); k.frequency.exponentialRampToValueAtTime(high, t + attack + 0.02); k.frequency.exponentialRampToValueAtTime(low, t + attack + 0.2)
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.setTargetAtTime(vol * 0.6, t + attack, 0.1); g.gain.setTargetAtTime(0.0001, t + dur, 0.03)
    for (const f of freqs) { const o = this.c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(k); o.start(t); o.stop(t + dur + 0.2) }
    k.connect(g).connect(to)
  }
  /** Kalimba and bells: a pure note with a tiny metal tick on top. */
  private chime(to: AudioNode, m: number, t: number, vol: number, dur = 1.2) {
    const f = hz(m)
    this.osc(to, 'sine', f, t, dur, vol); this.osc(to, 'sine', f * 2, t, dur * 0.4, vol * 0.25); this.osc(to, 'sine', f * 5.4, t, 0.08, vol * 0.14, 0.002)
  }
  /** Marimba: round and short, with a woody knock. */
  private wood(to: AudioNode, m: number, t: number, vol: number) {
    const f = hz(m)
    this.osc(to, 'sine', f, t, 0.5, vol); this.osc(to, 'sine', f * 4, t, 0.09, vol * 0.3, 0.002)
  }
  /** Warm electric keys: a wave bending another wave, less and less. */
  private keys(to: AudioNode, m: number, t: number, dur: number, vol: number) {
    const f = hz(m), o = this.c.createOscillator(), bend = this.c.createOscillator(), depth = this.c.createGain()
    o.frequency.value = f; bend.frequency.value = f
    depth.gain.setValueAtTime(f * 1.5, t); depth.gain.exponentialRampToValueAtTime(f * 0.2, t + 0.45)
    bend.connect(depth).connect(o.frequency); o.connect(this.env(t, vol, 0.01, dur)).connect(to)
    for (const x of [o, bend]) { x.start(t); x.stop(t + dur + 0.02) }
    this.osc(to, 'sine', f * 4, t, 0.12, vol * 0.18, 0.002)
  }
  /** A plucked string (Karplus and Strong): a burst of noise going round a loop that softens it each time. Made once for each note. */
  private string(m: number) {
    let b = this.strings.get(m)
    if (b) return b
    const sr = this.c.sampleRate, n = this.loop(m), len = Math.floor(sr * 1.3), d = new Float32Array(len)
    let prev = 0, peak = 0.001
    for (let i = 0; i < n; i++) { prev = prev * 0.55 + (this.rnd() * 2 - 1) * 0.45; d[i] = prev }
    for (let i = n; i < len; i++) d[i] = 0.4985 * (d[i - n] + d[Math.max(0, i - n - 1)])
    for (const x of d) peak = Math.max(peak, Math.abs(x))
    for (let i = 0; i < len; i++) d[i] *= (1 - i / len) / peak
    b = this.c.createBuffer(1, len, sr)
    b.copyToChannel(d, 0)
    this.strings.set(m, b)
    return b
  }
  private loop(m: number) { return Math.max(2, Math.round(this.c.sampleRate / hz(m) - 0.5)) }
  private pluck(to: AudioNode, m: number, t: number, vol: number, dur = 1.3) {
    const s = this.c.createBufferSource(), g = this.c.createGain()
    s.buffer = this.string(m)
    s.playbackRate.value = hz(m) / (this.c.sampleRate / (this.loop(m) + 0.5))
    g.gain.setValueAtTime(vol, t); g.gain.setTargetAtTime(0.0001, t + dur * 0.7, dur * 0.12)
    s.connect(g).connect(to); s.start(t); s.stop(t + dur * 1.4)
  }
  /** Soft and slow: two slightly mistuned waves through a gentle filter. */
  private bow(to: AudioNode, m: number, t: number, dur: number, vol: number) {
    const k = this.c.createBiquadFilter(), g = this.c.createGain()
    k.type = 'lowpass'; k.frequency.value = 1500
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.3); g.gain.setValueAtTime(vol, t + dur * 0.75); g.gain.linearRampToValueAtTime(0.0001, t + dur * 1.15)
    for (const cents of [-7, 7]) { const o = this.c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = cents; o.connect(k); o.start(t); o.stop(t + dur * 1.15 + 0.02) }
    k.connect(g).connect(to)
  }
  /** Flute: a round tone that starts to shake a little, with breath in it. */
  private flute(to: AudioNode, m: number, t: number, dur: number, vol: number) {
    const f = hz(m), o = this.c.createOscillator(), shake = this.c.createOscillator(), depth = this.c.createGain(), g = this.c.createGain()
    o.type = 'triangle'; o.frequency.setValueAtTime(f * 0.985, t); o.frequency.linearRampToValueAtTime(f, t + 0.06)
    shake.frequency.value = 5.2; depth.gain.setValueAtTime(0, t + 0.12); depth.gain.linearRampToValueAtTime(16, t + 0.45)
    shake.connect(depth).connect(o.detune)
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.05); g.gain.setValueAtTime(vol, t + dur * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(to)
    for (const x of [o, shake]) { x.start(t); x.stop(t + dur + 0.02) }
    this.noise(to, t, Math.min(0.12, dur), vol * 0.25, 'bandpass', f * 2, 2, 0.01)
  }
  /** One sung syllable: a buzz shaped by three resonances of a small mouth. `ah` 0 is "ooh", 1 is "ah". */
  private sing(to: AudioNode, m: number, t: number, dur: number, vol: number, ah: number) {
    const o = this.c.createOscillator(), g = this.c.createGain()
    o.type = 'sawtooth'; o.frequency.setValueAtTime(hz(m), t)
    for (const [ooh, wide, a, b] of [[380, 900, 2.6, 2], [900, 1450, 0.7, 1.5], [2700, 3100, 0.12, 0.5]] as const) {
      const f = this.c.createBiquadFilter(), v = this.c.createGain()
      f.type = 'bandpass'; f.Q.value = 6; f.frequency.value = ooh * Math.pow(wide / ooh, ah); v.gain.value = a + (b - a) * ah
      o.connect(f).connect(v).connect(g)
    }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.08, dur * 0.3)); g.gain.setValueAtTime(vol, t + dur * 0.75); g.gain.linearRampToValueAtTime(0.0001, t + dur)
    g.connect(to); o.start(t); o.stop(t + dur + 0.02)
  }

  /** Plays one note of the groove. */
  private note(n: Note, t: number, dur: number) {
    const to = this.at(n.part).in, v = n.loud * (0.92 + 0.16 * this.rnd())
    switch (n.hit) {
      case 'kick':
        this.osc(to, 'sine', 155, t, 0.3, 0.62 * v, 0.002, 50); this.osc(to, 'triangle', 900, t, 0.02, 0.12 * v, 0.001)
        this.pump.gain.cancelScheduledValues(t); this.pump.gain.setTargetAtTime(0.6, t, 0.008); this.pump.gain.setTargetAtTime(1, t + 0.05, 0.07)
        return
      case 'snare': this.noise(to, t, 0.07 + 0.1 * n.loud, 0.34 * v, 'bandpass', 2100, 0.7); this.osc(to, 'triangle', 210, t, 0.1, 0.24 * v, 0.002, 165); return
      case 'tom': this.osc(to, 'sine', 210, t, 0.22, 0.4 * v, 0.002, 110); return
      case 'crash': this.noise(to, t, 1.3, 0.1 * v, 'highpass', 5200); return
      case 'hat': this.noise(to, t, 0.04, 0.13 * v, 'highpass', 7800); return
      case 'open': this.noise(to, t, 0.24, 0.12 * v, 'highpass', 7000); return
      case 'clap': for (const d of [0, 0.011, 0.024]) this.noise(to, t + d, d ? 0.13 : 0.03, 0.26 * v, 'bandpass', 1500, 1.2); return
      case 'rim': this.osc(to, 'triangle', 1680, t, 0.035, 0.2 * v, 0.001); this.osc(to, 'sine', 820, t, 0.03, 0.12 * v, 0.001); return
      case 'shake': this.noise(to, t, 0.06, 0.08 * v, 'bandpass', 6200, 1, 0.014); return
      case 'conga': this.osc(to, 'sine', n.loud > 0.9 ? 262 : 208, t, 0.26, 0.34 * v, 0.002, n.loud > 0.9 ? 248 : 196); return
      case 'slap': this.osc(to, 'sine', 390, t, 0.07, 0.2 * v, 0.001); this.noise(to, t, 0.03, 0.1 * v, 'bandpass', 2600, 1.5); return
    }
    n.pitches.forEach((m, i) => {
      const f = hz(m)
      switch (n.part) {
        // The fifth harmonic up is what a phone's small speaker can play, so the bass has a buzz as well as a boom.
        case 'bass': this.buzz(to, [f], t, dur, 0.24 * v, 190, 1100, 0.006); this.osc(to, 'sine', f, t, dur + 0.05, 0.3 * v, 0.008); this.osc(to, 'triangle', f * 2, t, dur, 0.12 * v, 0.008); break
        case 'keys': this.keys(to, m, t + i * 0.007, Math.max(0.35, dur * 1.2), 0.085 * v); break
        case 'marimba': this.wood(to, m, t, 0.24 * v); break
        case 'guitar': this.pluck(to, m, t + i * 0.009, 0.17 * v, 0.11); break
        case 'flute': this.flute(to, m, t, dur, 0.13 * v * (this.busy(t) ? 0.35 : 1)); break
        case 'strings': this.bow(to, m, t, dur, 0.028 * v); break
        case 'bells': this.chime(to, m, t, 0.1 * v, 0.9); break
        case 'singers': this.sing(to, m, t, Math.max(0.14, dur), 0.075 * v, dur < 0.3 ? 1 : 0.15); break
        default: this.buzz(to, [f, f * 1.004], t, dur, 0.055 * v, 500, 3200, 0.02)
      }
    })
  }

  /** Plays one note of a part right now, outside the groove. */
  now(n: Note) { this.note(n, this.c.currentTime + 0.005, n.len * SLOT) }

  // ------------------------------------------------------------ the groove

  private timeOf(slot: number) { return this.from + (slot + (slot % 2 ? SWING : 0)) * SLOT }
  /** Which beat it is and how far into it (0 to 1), for the dancing. */
  phase(now: number) { const b = Math.max(0, now - this.from) / (4 * SLOT); return { n: Math.floor(b), at: b % 1 } }

  /** Starts the groove from the top at time t. */
  begin(t: number) {
    this.from = t; this.slot = 0; this.cues = []
    this.under.gain.cancelScheduledValues(t); this.under.gain.setTargetAtTime(1, t - 0.05, 0.05)
  }
  /** Fades the groove away. */
  fade(t: number, secs: number) { this.under.gain.cancelScheduledValues(t); this.under.gain.setTargetAtTime(0.0001, t, secs / 4) }
  /** Books everything that starts before `until`. Slots missed while the page was busy are skipped, never bunched up. */
  fill(until: number) {
    const now = this.c.currentTime
    this.cues = this.cues.filter(q => q.t + q.dur > now - 0.4)
    for (; this.timeOf(this.slot) < until; this.slot++) {
      const t = this.timeOf(this.slot)
      if (t < now) continue
      for (const n of this.sheet(this.slot)) {
        if (!this.playing.has(n.part)) continue
        const dur = n.len * SLOT
        this.note(n, t + this.rnd() * 0.004, dur)
        this.cues.push({ part: PARTS.indexOf(n.part), t, dur: Math.max(0.1, Math.min(0.5, dur * 0.8)) })
      }
      // Pulled balls play in time, faster the harder they move, and higher the further they stretch.
      for (const h of this.hands.values()) {
        if (h.loud < 0.12 || t - h.at > 0.35 || (h.loud < 0.45 && this.slot % 2)) continue
        const m = pitch(h.step + [0, 2, 1, 3][this.slot % 4])
        this.lead(m, t, 0.1 + 0.1 * h.loud)
      }
    }
  }
  /** The voice of a pulled ball: marimba with a kalimba's ring. */
  private lead(m: number, t: number, vol: number) { this.wood(this.solo.in, m, t, vol); this.chime(this.solo.in, m + 12, t, vol * 0.3, 0.5) }
  private busy(t: number) { for (const h of this.hands.values()) if (h.loud > 0.12 && t - h.at < 0.5) return true; return false }
  private chord() { return chordAt(this.slot) }
  private lean(x: number) { this.solo.pan.pan.setTargetAtTime(x * 0.7, this.c.currentTime, 0.03) }

  // ------------------------------------------------------------ the balls

  /** Finger `id` holds a ball stretched to `step` (0 to TOP), moving as fast as `loud` (0 to 1). Call it as it moves. */
  hold(id: number, step: number, loud: number, x: number) {
    const t = this.c.currentTime
    if (!this.hands.has(id)) this.lead(pitch(step), t, 0.16)
    this.hands.set(id, { step, loud, at: t }); this.lean(x)
  }
  free(id: number) { this.hands.delete(id) }
  hush() { this.hands.clear() }
  /** Bands are strummed, low to high, a hair apart, on the chord the band is playing. */
  strum(steps: readonly number[], loud: number, x: number) {
    const t = this.c.currentTime, c = this.chord(), rungs = new Set(steps.map(s => Math.round((s / TOP) * 8)))
    this.lean(x)
    ;[...rungs].sort((a, b) => a - b).slice(0, 6).forEach((k, i) => this.pluck(this.solo.in, rung(c, k), t + i * 0.028, 0.18 + 0.22 * loud))
  }
  /** A ball bumps into something: a soft knock on a note of the chord. */
  bonk(who: number, force: number, x: number) {
    this.lean(x)
    this.wood(this.solo.in, rung(this.chord(), who % 4) - 12, this.c.currentTime, 0.1 + 0.22 * Math.min(1, force / 2200))
  }
  /** A ball is poked: a giggle that climbs with each quick poke. */
  giggle(who: number, n: number, x: number) {
    const t = this.c.currentTime, up = Math.min(n, 5)
    this.lean(x)
    ;[0, 2, 1].forEach((k, i) => this.sing(this.solo.in, pitch(5 + (who % 5) + up + k), t + i * 0.085, 0.075, 0.13, 0.75))
  }
  /** A new ball drops in. */
  arrive(who: number, x: number) {
    const t = this.c.currentTime, c = this.chord()
    this.lean(x)
    this.osc(this.solo.in, 'sine', 300, t, 0.09, 0.18, 0.004, 900)
    ;[0, 1, 2].forEach(k => this.chime(this.solo.in, rung(c, k + (who % 3)) + 12, t + 0.06 + k * 0.055, 0.1, 0.8))
  }
  pop(x: number) {
    const t = this.c.currentTime
    this.lean(x)
    this.osc(this.solo.in, 'sine', 900, t, 0.08, 0.3, 0.002, 180); this.noise(this.solo.in, t, 0.05, 0.12, 'bandpass', 2500)
  }
}

/** What the ear hears right now: the beat, and which parts are sounding. */
export interface Ear { n: number; at: number; plays: ReadonlySet<number> }

export class Player {
  private c: AudioContext | null = null
  private band: Band | null = null
  private timer = 0
  private going = false
  /** Someone wants the groove, though the phone may not allow it yet. */
  private wanted = false
  private up: Lineup = []
  private on: () => boolean
  /** `on` says whether the sound is switched on. */
  constructor(on: () => boolean) { this.on = on }

  /**
   * Starts the groove if it isn't playing. A phone lets sound run only once a
   * touch has ended, and even then a moment later, so call this at the start
   * and the end of every touch: it begins as soon as it may.
   */
  start() {
    if (!this.on()) { this.rest(0.1); return }
    this.wanted = true
    const c = (this.c ??= new AudioContext({ latencyHint: 'interactive' }))
    this.band ??= new Band(c, c.destination)
    if (c.state === 'running') this.begin()
    else void c.resume().then(() => { if (this.wanted && this.c === c && c.state === 'running') this.begin() }).catch(() => {})
  }
  private begin() {
    const { c, band } = this
    if (this.going || !c || !band) return
    this.going = true
    band.line(this.up)
    band.begin(c.currentTime + 0.1)
    const pump = () => band.fill(c.currentTime + 0.22)
    pump()
    this.timer = window.setInterval(pump, 45)
  }
  /** Who is in the band now. */
  line(up: Lineup) { this.up = up; if (this.going) this.band?.line(up) }
  /** Fades the groove away. */
  rest(secs = 3) {
    this.wanted = false
    if (!this.going) return
    this.going = false
    clearInterval(this.timer)
    if (this.c) this.band?.fade(this.c.currentTime, secs)
  }
  /** Plays something now, if the phone lets us. */
  play(f: (b: Band) => void) { if (this.on() && this.band && this.c?.state === 'running') f(this.band) }
  /** Quiet at once: the page is hidden. */
  pause() { this.band?.hush(); this.rest(0.1); void this.c?.suspend().catch(() => {}) }
  close() { clearInterval(this.timer); this.going = this.wanted = false; void this.c?.close().catch(() => {}); this.c = null; this.band = null }
  /** What is sounding, or null when it is quiet. */
  hear(): Ear | null {
    const { c, band } = this
    if (!this.going || !c || !band || c.state !== 'running') return null
    const now = c.currentTime - (c.outputLatency || 0)
    return { ...band.phase(now), plays: new Set(band.cues.filter(q => now >= q.t && now < q.t + q.dur).map(q => q.part)) }
  }
}
