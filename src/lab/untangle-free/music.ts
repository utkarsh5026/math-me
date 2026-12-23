/**
 * Free play's music, all made in code. A tune plays quietly underneath and the
 * balls play on top of it. Whatever the player does lands on notes that fit
 * (C D E G A), so there is no wrong move.
 *
 * Three tunes to compare:
 * - `box`: a slow music-box waltz. Pulling a ball runs up and down a kalimba.
 * - `choir`: doo-wop. The balls hum, clap and "bop"; the one held sings lead.
 * - `groove`: a lazy beat with bass and warm keys. Pulling plays marimba in time.
 *
 * `Band` works on any AudioContext, an offline one included, and only
 * schedules notes: `fill` books everything up to a time, `Player` calls it as
 * time goes by.
 */
export type Tune = 'box' | 'choir' | 'groove'

/** C major pentatonic from C4: step 0 is C4, step 5 is C5… */
const midi = (step: number) => 60 + 12 * Math.floor(step / 5) + [0, 2, 4, 7, 9][((step % 5) + 5) % 5]
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12)
/** The highest step a stretch reaches. */
export const TOP = 13

/** A note the balls mouth along to: from `t` for `dur` seconds. `who` is a singer's number, or −1 for everyone. */
export interface Cue { t: number; dur: number; who: number }

interface Chord { bass: number; notes: readonly number[] }
const C: Chord = { bass: 48, notes: [55, 60, 64] }, Am: Chord = { bass: 45, notes: [57, 60, 64] }, F: Chord = { bass: 41, notes: [57, 60, 65] }, G: Chord = { bass: 43, notes: [55, 60, 62] }
/** beats: per bar; split: how many slots a beat has; swing: how late the second half of a beat's slots come. */
const TUNES: Record<Tune, { bpm: number; beats: number; split: number; swing: number; chords: readonly Chord[] }> = {
  box: { bpm: 92, beats: 3, split: 2, swing: 0, chords: [C, Am, F, G, C, Am, G, C] },
  choir: { bpm: 104, beats: 4, split: 2, swing: 0.3, chords: [C, Am, F, G] },
  groove: { bpm: 92, beats: 4, split: 4, swing: 0.22, chords: [
    { bass: 38, notes: [57, 60, 64, 65] }, { bass: 43, notes: [57, 59, 64, 65] }, { bass: 36, notes: [55, 59, 62, 64] }, { bass: 45, notes: [55, 59, 60, 64] }] },
}
/** The music box's own little melody, three beats a bar, in steps. */
const WALTZ: readonly (number | null)[] = [7, null, 5, 4, 5, null, 5, 6, 7, 6, null, 3, 7, 8, 7, 5, null, 4, 4, 5, 6, 5, null, null]

/** How loud the tune underneath is, next to the balls. */
const UNDER = 1.7

export class Band {
  private c: BaseAudioContext
  private dry: GainNode
  private wet: GainNode
  /** The tune underneath, so it can fade away while the balls' own notes stay loud. */
  private under: GainNode
  private strings = new Map<number, AudioBuffer>()
  private hiss: AudioBuffer
  private slot = 0
  private from = 0
  private lead = new Map<number, Lead>()
  private hands = new Map<number, { step: number; loud: number; at: number }>()
  /** From 0 to 1: how lively the player is. Drums and extra voices come in as it climbs. */
  energy = 0.35
  cues: Cue[] = []
  tune: Tune

  constructor(c: BaseAudioContext, out: AudioNode, tune: Tune, rnd: () => number = Math.random) {
    this.c = c; this.tune = tune
    const glue = c.createDynamicsCompressor(), all = c.createGain(), room = c.createConvolver(), damp = c.createBiquadFilter()
    glue.threshold.value = -16; glue.ratio.value = 4; glue.attack.value = 0.004; glue.release.value = 0.2
    all.gain.value = 1
    this.dry = c.createGain(); this.wet = c.createGain(); this.under = c.createGain()
    this.wet.gain.value = 0.5; this.under.gain.value = 0.0001
    const sr = c.sampleRate, tail = c.createBuffer(2, Math.floor(sr * 1.7), sr)
    for (let ch = 0; ch < 2; ch++) { const d = tail.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (rnd() * 2 - 1) * Math.pow(1 - i / d.length, 3.2) * 0.5 }
    room.buffer = tail
    damp.type = 'lowpass'; damp.frequency.value = 3800
    this.under.connect(this.dry)
    this.dry.connect(glue); this.wet.connect(room).connect(damp).connect(glue)
    glue.connect(all).connect(out)
    this.hiss = c.createBuffer(1, Math.floor(sr * 0.5), sr)
    const h = this.hiss.getChannelData(0)
    for (let i = 0; i < h.length; i++) h[i] = rnd() * 2 - 1
    this.rnd = rnd
  }
  private rnd: () => number

  // ------------------------------------------------------------ instruments

  /** Sends a sound to the speakers and a share of it to the room, a little to the left or right. */
  private place(n: AudioNode, room: number, pan: number, under: boolean) {
    const p = this.c.createStereoPanner(), s = this.c.createGain()
    p.pan.value = Math.max(-0.8, Math.min(0.8, pan)); s.gain.value = room
    n.connect(p)
    p.connect(under ? this.under : this.dry)
    if (room) p.connect(s).connect(under ? this.underWet() : this.wet)
  }
  private uw: GainNode | null = null
  /** The room's share of the tune underneath, faded together with it. */
  private underWet() {
    if (!this.uw) { this.uw = this.c.createGain(); this.uw.gain.value = this.up ? UNDER : 0.0001; this.uw.connect(this.wet) }
    return this.uw
  }
  private up = false

  private osc(type: OscillatorType, freq: number, t: number, dur: number, vol: number, attack = 0.004, to?: number) {
    const o = this.c.createOscillator(), g = this.c.createGain()
    o.type = type; o.frequency.setValueAtTime(freq, t)
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g); o.start(t); o.stop(t + dur + 0.02)
    return g
  }
  /** Kalimba or music box: a pure note with a tiny metal tick on top. */
  private chime(m: number, t: number, vol: number, pan = 0, under = false, long = 1.3) {
    const f = hz(m)
    this.place(this.osc('sine', f, t, long, vol), 0.5, pan, under)
    this.place(this.osc('sine', f * 2, t, long * 0.4, vol * 0.22), 0.3, pan, under)
    this.place(this.osc('sine', f * 5.4, t, 0.09, vol * 0.16, 0.002), 0.2, pan, under)
  }
  /** Marimba: round and short, with a woody knock. */
  private wood(m: number, t: number, vol: number, pan = 0) {
    const f = hz(m)
    this.place(this.osc('sine', f, t, 0.5, vol), 0.3, pan, false)
    this.place(this.osc('sine', f * 4, t, 0.09, vol * 0.3, 0.002), 0.15, pan, false)
  }
  /** A plucked string (Karplus and Strong): a burst of noise going round a loop that softens it each time. Made once for each note. */
  private string(m: number) {
    let b = this.strings.get(m)
    if (b) return b
    const sr = this.c.sampleRate, n = Math.max(2, Math.round(sr / hz(m) - 0.5)), len = Math.floor(sr * 1.4), d = new Float32Array(len)
    let prev = 0
    for (let i = 0; i < n; i++) { prev = prev * 0.55 + (this.rnd() * 2 - 1) * 0.45; d[i] = prev }
    for (let i = n; i < len; i++) d[i] = 0.4985 * (d[i - n] + (i > n ? d[i - n - 1] : d[0]))
    let peak = 0.001
    for (const x of d) peak = Math.max(peak, Math.abs(x))
    for (let i = 0; i < len; i++) d[i] *= (1 - i / len) / peak
    b = this.c.createBuffer(1, len, sr)
    b.copyToChannel(d, 0)
    this.strings.set(m, b)
    return b
  }
  private pluck(m: number, t: number, vol: number, pan = 0, under = false) {
    const s = this.c.createBufferSource(), g = this.c.createGain(), sr = this.c.sampleRate, n = Math.max(2, Math.round(sr / hz(m) - 0.5))
    s.buffer = this.string(m)
    s.playbackRate.value = hz(m) / (sr / (n + 0.5))
    g.gain.value = vol
    s.connect(g); s.start(t)
    this.place(g, 0.35, pan, under)
  }
  private noise(t: number, dur: number, vol: number, type: BiquadFilterType, freq: number, q = 0.8) {
    const s = this.c.createBufferSource(), k = this.c.createBiquadFilter(), g = this.c.createGain()
    s.buffer = this.hiss; k.type = type; k.frequency.value = freq; k.Q.value = q
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    s.connect(k).connect(g); s.start(t, this.rnd() * 0.2, dur + 0.02)
    this.place(g, 0.12, 0, true)
  }
  private kick(t: number, vol: number) { this.place(this.osc('sine', 130, t, 0.24, vol, 0.003, 46), 0, 0, true) }
  private snap(t: number, vol: number) { this.noise(t, 0.06, vol, 'bandpass', 2300, 2.5); this.noise(t + 0.012, 0.09, vol * 0.7, 'bandpass', 1500, 1.5) }
  private bass(m: number, t: number, dur: number, vol: number) {
    this.place(this.osc('triangle', hz(m), t, dur, vol, 0.012), 0, 0, true)
    this.place(this.osc('sine', hz(m) * 2, t, dur * 0.7, vol * 0.5, 0.012), 0, 0, true)
  }
  /** Soft chords underneath: two slightly mistuned waves a note, through a gentle filter. */
  private pad(notes: readonly number[], t: number, dur: number, vol: number) {
    const k = this.c.createBiquadFilter(), g = this.c.createGain()
    k.type = 'lowpass'; k.frequency.value = 850
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.3); g.gain.setValueAtTime(vol, t + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + dur * 1.2)
    for (const m of notes) for (const cents of [-6, 6]) {
      const o = this.c.createOscillator()
      o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = cents
      o.connect(k); o.start(t); o.stop(t + dur * 1.2 + 0.05)
    }
    k.connect(g)
    this.place(g, 0.4, 0, true)
  }
  /** Warm electric keys: a wave bending another wave, less and less. */
  private keys(notes: readonly number[], t: number, dur: number, vol: number) {
    notes.forEach((m, i) => {
      const f = hz(m), o = this.c.createOscillator(), bend = this.c.createOscillator(), depth = this.c.createGain(), g = this.c.createGain(), at = t + i * 0.008
      o.frequency.value = f; bend.frequency.value = f
      depth.gain.setValueAtTime(f * 1.3, at); depth.gain.exponentialRampToValueAtTime(f * 0.15, at + 0.5)
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
      bend.connect(depth).connect(o.frequency); o.connect(g)
      for (const x of [o, bend]) { x.start(at); x.stop(at + dur + 0.02) }
      this.place(g, 0.35, (i - 1.5) * 0.2, true)
    })
  }
  /** One sung syllable: a buzz shaped by a mouth. `ah` 0 is "ooh", 1 is "ah". */
  private sing(m: number, t: number, dur: number, vol: number, ah: number, pan: number, under = true) {
    const v = new Lead(this.c, hz(m), t, ah)
    v.g.gain.setValueAtTime(0.0001, t)
    v.g.gain.linearRampToValueAtTime(vol, t + Math.min(0.07, dur * 0.3)); v.g.gain.setValueAtTime(vol, t + dur * 0.75); v.g.gain.linearRampToValueAtTime(0.0001, t + dur)
    v.end(t + dur + 0.05)
    this.place(v.g, 0.45, pan, under)
  }

  // ------------------------------------------------------------ the tune

  /** Seconds in a slot. */
  private get beat() { return 60 / TUNES[this.tune].bpm }
  private timeOf(slot: number) {
    const { split, swing } = TUNES[this.tune], one = this.beat / split
    return this.from + slot * one + (slot % 2 ? swing * one : 0)
  }
  /** Where the music is in its beat (0 to 1) and which beat it is, for the dancing. */
  phase(now: number) { const b = Math.max(0, now - this.from) / this.beat; return { n: Math.floor(b), at: b % 1 } }

  /** Starts the tune from the top at time t, fading in. */
  begin(t: number) {
    this.from = t; this.slot = 0; this.cues = []; this.up = true
    for (const g of [this.under, this.underWet()]) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(UNDER, t, 0.5) }
  }
  /** Fades the tune away. */
  fade(t: number, secs = 3) {
    this.up = false
    for (const g of [this.under, this.underWet()]) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0.0001, t, secs / 4) }
  }
  /** Books every note of the tune that starts before `until`. */
  fill(until: number) {
    const now = this.c.currentTime
    if (this.cues.length > 60) this.cues = this.cues.filter(q => q.t + q.dur > now - 0.5)
    for (;; this.slot++) {
      const t = this.timeOf(this.slot)
      if (t >= until) return
      if (t < now - 0.05) continue
      this[this.tune](this.slot, Math.max(t, now))
    }
  }
  private at(slot: number) {
    const { beats, split, chords } = TUNES[this.tune], per = beats * split
    return { s: slot % per, bar: Math.floor(slot / per), chord: chords[Math.floor(slot / per) % chords.length], len: beats * this.beat }
  }
  private cue(t: number, dur: number, who: number) { this.cues.push({ t, dur, who }) }

  private box(slot: number, t: number) {
    const { s, bar, chord, len } = this.at(slot)
    if (s === 0) { this.pad(chord.notes, t, len, 0.022); this.chime(chord.bass, t, 0.13, 0, true, 1.6) }
    if (s === 2 || s === 4) for (const m of chord.notes.slice(1)) this.chime(m, t, 0.035, -0.2, true, 0.5)
    // Every ball gets its own notes of the melody, and opens its mouth for them. It steps back while the player plays.
    const step = s % 2 ? null : WALTZ[(bar * 3 + s / 2) % WALTZ.length]
    if (step !== null && !this.busy(t)) { this.chime(midi(step + 5), t, 0.075, 0.25, true); this.cue(t, 0.32, step) }
    if (s % 2 && this.energy > 0.55) this.chime(chord.notes[(slot >> 1) % 3] + 24, t, 0.022, 0.5, true, 0.6)
  }
  private choir(slot: number, t: number) {
    const { s, bar, chord } = this.at(slot), b = this.beat
    // "Doo, doo-doo" down low, held "ooh" chords, snaps on 2 and 4, then "bop bop" once it gets lively.
    const low = [0, null, null, 7, 0, null, 12, 7][s]
    if (low !== null) { this.sing(chord.bass + low, t, b * 0.42, 0.15, 0.15, 0, true); this.cue(t, b * 0.4, 0) }
    if (s === 0 || (s === 4 && bar % 2)) {
      const dur = b * (bar % 2 ? 1.9 : 3.7)
      chord.notes.forEach((m, i) => { this.sing(m, t + i * 0.012, dur, 0.055, 0.1, (i - 1) * 0.5); this.cue(t, dur * 0.8, i + 1) })
    }
    if (s === 2 || s === 6) this.snap(t, 0.16)
    if (this.energy > 0.5 && (s === 3 || s === 7)) { chord.notes.forEach((m, i) => this.sing(m + 12, t, 0.13, 0.05, 1, (i - 1) * 0.6)); this.cue(t, 0.16, 4) }
    if (this.energy > 0.7) this.noise(t, 0.035, s % 2 ? 0.02 : 0.035, 'highpass', 6500)
  }
  private groove(slot: number, t: number) {
    const { s, bar, chord } = this.at(slot), b = this.beat
    if (s === 0) { this.keys(chord.notes, t, b * 2.4, 0.045); this.cue(t, 0.3, -1) }
    if (s === 10) { this.keys(chord.notes, t, b * 1.2, 0.034); this.cue(t, 0.22, -1) }
    const low = ({ 0: 0, 6: 0, 8: 7, 14: bar % 2 ? 10 : 12 } as Record<number, number>)[s]
    if (low !== undefined) this.bass(chord.bass + low, t, b * 0.6, 0.2)
    if (this.energy > 0.2) {
      if (s === 0 || s === 7 || s === 10) this.kick(t, 0.3)
      if (s === 4 || s === 12) this.snap(t, 0.2)
    }
    if (this.energy > 0.4 && s % 2 === 0) this.noise(t, 0.04, s % 4 === 2 ? 0.05 : 0.028, 'highpass', 7000)
    // The hands on the balls: notes in time, higher the further a ball is stretched.
    for (const h of this.hands.values()) if (h.loud > 0.12 && t - h.at < 0.35) this.wood(midi(h.step + [0, 2, 1, 3][s % 4]), t, 0.1 + 0.12 * h.loud, 0.2)
  }
  /** Whether the player is playing just now. */
  private busy(t: number) { for (const h of this.hands.values()) if (h.loud > 0.12 && t - h.at < 0.5) return true; return false }

  // ------------------------------------------------------------ the balls

  /** A ball is held by finger `id` and stretched to `step`, moving as fast as `loud` (0 to 1). Call it as it moves. */
  hold(id: number, step: number, loud: number, pan: number) {
    const t = this.c.currentTime, h = this.hands.get(id)
    if (this.tune === 'choir') {
      let v = this.lead.get(id)
      if (!v) { v = new Lead(this.c, hz(midi(step)), t, 0.3); v.g.gain.value = 0.0001; this.place(v.g, 0.5, pan, false); this.lead.set(id, v) }
      v.to(hz(midi(step)), t, loud > 0.05 ? 0.09 + 0.09 * loud : 0.035, 0.15 + 0.85 * (step / TOP))
    } else if (this.tune === 'groove') { if (!h) this.wood(midi(step), t, 0.2, pan) }
    // The music box plays each new step it is pulled to, but never a blur of them.
    else if (h && (h.step === step || t - h.at < 0.08)) { this.energy = Math.min(1, this.energy + loud * 0.004); return }
    else this.chime(midi(step), t, 0.1 + 0.08 * loud, pan, false, 1)
    this.hands.set(id, { step, loud, at: t })
    this.energy = Math.min(1, this.energy + loud * 0.004)
  }
  /** The finger lets go. */
  free(id: number) {
    const v = this.lead.get(id), t = this.c.currentTime
    if (v) { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0.0001, t, 0.05); v.end(t + 0.4); this.lead.delete(id) }
    this.hands.delete(id)
  }
  /** Bands are plucked, low to high, a hair apart, like a strum. */
  strum(steps: readonly number[], loud: number, pan: number) {
    const t = this.c.currentTime
    ;[...new Set(steps)].sort((a, b) => a - b).slice(0, 6).forEach((s, i) => this.pluck(midi(s), t + i * 0.028, 0.16 + 0.22 * loud, pan))
    this.energy = Math.min(1, this.energy + 0.06)
  }
  /** A ball hits something: a soft knock on its own note, or a "bop" in the choir. */
  bonk(step: number, force: number, pan: number) {
    const t = this.c.currentTime, v = Math.min(1, force / 2200)
    if (this.tune === 'choir') this.sing(midi(step), t, 0.12, 0.05 + 0.08 * v, 0.9, pan, false)
    else this.wood(midi(step) - 12, t, 0.08 + 0.2 * v, pan)
  }
  /** A ball is poked: a giggle that climbs with each quick poke. */
  giggle(step: number, n: number, pan: number) {
    const t = this.c.currentTime, up = Math.min(n, 6)
    for (let i = 0; i < 3; i++) this.sing(midi(step + 5) + up + [0, 4, 2][i], t + i * 0.085, 0.075, 0.12, 0.75, pan, false)
    this.energy = Math.min(1, this.energy + 0.05)
  }
  /** A new ball drops in, or one pops. */
  arrive(step: number, pan: number) { const t = this.c.currentTime; this.place(this.osc('sine', 300, t, 0.09, 0.16, 0.004, 900), 0.2, pan, false); this.chime(midi(step + 5), t + 0.07, 0.16, pan) }
  pop(pan: number) { const t = this.c.currentTime; this.place(this.osc('sine', 900, t, 0.07, 0.25, 0.002, 180), 0.3, pan, false); this.chime(84, t + 0.05, 0.05, pan) }
  /** Lets every hand go at once. */
  hush() { for (const id of [...this.lead.keys(), ...this.hands.keys()]) this.free(id) }
}

/** A singing voice: a buzzing string shaped by three mouth resonances, sliding from "ooh" to "ah", with a little wobble. */
class Lead {
  g: GainNode
  private o: OscillatorNode
  private wob: OscillatorNode
  private mouth: BiquadFilterNode[] = []
  private amp: GainNode[] = []
  constructor(c: BaseAudioContext, freq: number, t: number, ah: number) {
    this.o = c.createOscillator(); this.wob = c.createOscillator(); this.g = c.createGain()
    const depth = c.createGain()
    this.o.type = 'sawtooth'; this.o.frequency.setValueAtTime(freq, t)
    this.wob.frequency.value = 5.4; depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(14, t + 0.35)
    this.wob.connect(depth).connect(this.o.detune)
    for (let i = 0; i < 3; i++) {
      const f = c.createBiquadFilter(), a = c.createGain()
      f.type = 'bandpass'; f.Q.value = [5, 7, 8][i]
      const [hzAt, vol] = shape(i, ah)
      f.frequency.setValueAtTime(hzAt, t); a.gain.setValueAtTime(vol, t)
      this.o.connect(f).connect(a).connect(this.g)
      this.mouth.push(f); this.amp.push(a)
    }
    this.o.start(t); this.wob.start(t)
  }
  to(freq: number, t: number, vol: number, ah: number) {
    this.o.frequency.setTargetAtTime(freq, t, 0.03)
    this.g.gain.cancelScheduledValues(t + 0.001)
    this.g.gain.setTargetAtTime(vol, t, 0.04)
    // Held still, the voice runs out of breath by itself.
    this.g.gain.setTargetAtTime(0.0001, t + 0.9, 0.25)
    this.mouth.forEach((f, i) => { const [h, v] = shape(i, ah); f.frequency.setTargetAtTime(h, t, 0.05); this.amp[i].gain.setTargetAtTime(v, t, 0.05) })
  }
  end(t: number) { this.o.stop(t); this.wob.stop(t) }
}
/** The three resonances of a small mouth: [Hz, loudness], from "ooh" (0) to "ah" (1). */
const shape = (i: number, ah: number): [number, number] => {
  const [a, b, va, vb] = ([[380, 900, 2.6, 2], [900, 1450, 0.7, 1.5], [2700, 3100, 0.12, 0.5]] as const)[i]
  return [a * Math.pow(b / a, ah), va + (vb - va) * ah]
}

/**
 * The band, live: makes the audio when it is first needed, keeps the tune
 * booked a moment ahead, and stops when nobody is there to hear it. Every call
 * is safe with the sound off or before the phone allows audio.
 */
export class Player {
  private c: AudioContext | null = null
  private band: Band | null = null
  private timer = 0
  private playing = false
  private tune: Tune
  private on: () => boolean
  constructor(tune: Tune, on: () => boolean) { this.tune = tune; this.on = on }

  /** Gets the audio ready. Phones only let it run after a touch has ended, so call this at the start and the end of every touch. */
  wake() {
    if (!this.on()) { this.rest(0.1); return }
    this.c ??= new AudioContext({ latencyHint: 'interactive' })
    if (this.c.state !== 'running') void this.c.resume().catch(() => {})
    this.band ??= new Band(this.c, this.c.destination, this.tune)
  }
  /** Starts the tune if it isn't playing. */
  start() {
    this.wake()
    if (this.playing || !this.c || !this.band) return
    this.playing = true
    this.band.begin(this.c.currentTime + 0.12)
    const pump = () => {
      if (!this.c || !this.band) return
      this.band.energy = Math.max(0.12, this.band.energy - 0.0008)
      this.band.fill(this.c.currentTime + 0.2)
    }
    pump()
    this.timer = window.setInterval(pump, 40)
  }
  /** Fades the tune away. */
  rest(secs = 3) {
    if (!this.playing) return
    this.playing = false
    clearInterval(this.timer)
    if (this.c) this.band?.fade(this.c.currentTime, secs)
  }
  change(tune: Tune) {
    this.tune = tune
    if (!this.c || !this.band) return
    const was = this.playing
    clearInterval(this.timer)
    this.band.hush(); this.band.fade(this.c.currentTime, 0.4)
    this.playing = false
    this.band = new Band(this.c, this.c.destination, tune)
    if (was) this.start()
  }
  /** Plays something now, if the phone lets us. */
  play(f: (b: Band) => void) { if (this.on() && this.band && this.c?.state === 'running') f(this.band) }
  /** Quiet at once: the page is hidden. */
  pause() { this.band?.hush(); this.rest(0.2); void this.c?.suspend().catch(() => {}) }
  close() { this.band?.hush(); clearInterval(this.timer); this.playing = false; void this.c?.close().catch(() => {}); this.c = null; this.band = null }

  /** What the ear hears right now, for the dancing: the beat, how lively it is, and which singers have their mouths open. Null when it is quiet. */
  hear(): { n: number; at: number; energy: number; sings: (v: number, of: number) => boolean } | null {
    const { c, band } = this
    if (!this.playing || !c || !band || c.state !== 'running') return null
    const now = c.currentTime - (c.outputLatency || 0), cues = band.cues.filter(q => now >= q.t && now < q.t + q.dur)
    return { ...band.phase(now), energy: band.energy, sings: (v, of) => cues.some(q => q.who < 0 || q.who % of === v) }
  }
}
