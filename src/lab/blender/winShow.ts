import { clamp, ease } from '../../components/show/clock'
import { I, mix, put, rgb, type Mood, type V3 } from '../../components/show/solid3d'
import { DARK, LIGHT, PiBody, WHITE, type Feel, type Pen } from '../../components/buddies/body'
import { PiShow } from '../../components/buddies/shows'

/** Where it happens: on the page itself, under three stars to catch, or out on the hills. */
export type Look = 'page' | 'stars' | 'hill'
export type End = 'perfect' | 'solved' | 'best' | 'duel' | 'over'
/** How each ending goes: the stars earned (0 for a game that has none), and what Pi (and Ip) act out, one after another, in seconds. The last one stays. */
const ACTS: Record<End, { pi: readonly (readonly [number, Feel])[]; ip?: readonly (readonly [number, Feel])[]; stars: number }> = {
  perfect: { stars: 3, pi: [[0, 'party'], [5, 'star'], [7.2, 'happy'], [11, 'wait']] },
  solved: { stars: 2, pi: [[0, 'happy'], [4, 'proud'], [9.5, 'wait']] },
  best: { stars: 0, pi: [[0, 'aha'], [1.1, 'proud'], [6.4, 'party'], [11.4, 'wait']] },
  duel: { stars: 0, pi: [[0, 'party'], [5, 'cheeky'], [9.2, 'happy'], [13, 'wait']], ip: [[0, 'shock'], [0.9, 'fume'], [5.8, 'sulk'], [13, 'cross']] },
  over: { stars: 0, pi: [[0, 'sad'], [2, 'love'], [5, 'point'], [8, 'wait']] },
}
/** Seconds between two stars, and from Pi's crouch to its head reaching one. */
const EACH = 0.95, REACH = 0.62
const STARS: readonly V3[] = [[-1.45, 3.2, 0], [0, 3.42, 0], [1.45, 3.2, 0]]
/** The star is made of gold; these take the gold out of one nobody has caught yet. */
const DULL: V3 = [0.8, 0.95, 4.2], DULL_NIGHT: V3 = [0.46, 0.5, 2.6]
const lead = (at: readonly (readonly [number, Feel])[], t: number) => { let f = at[0][1]; for (const [s, x] of at) if (s <= t) f = x; return f }

/** Pi at the end of a game, with Ip there too when it was Ip you beat. */
export class WinShow extends PiShow {
  readonly twin = new PiBody()
  /** Pi's head has reached this star. */
  onStar?: (i: number) => void
  private t = 0; private caught = 0; private hits = [-9, -9, -9]; private readonly start: number; private readonly plain: string
  constructor(readonly look: Look, readonly end: End, plain = '#f4f0ff') {
    super(); this.plain = plain; this.twin.sly = true
    this.start = this.catching ? 0.35 + ACTS[end].stars * EACH + 0.35 : 0
    for (const b of [this.pi, this.twin]) { b.floor = true; b.room = 0.3 }
    if (this.duo) { this.pi.home = [this.spot, 0, 0.1]; this.twin.home = [-1.05, 0, -0.1] } else { this.pi.room = look === 'hill' ? 0.8 : look === 'page' ? 0.6 : 0.4; if (!this.start) this.pi.home = [this.spot, 0, 0.1] }
    if (!this.start) this.pi.set(ACTS[end].pi[0][1])
  }
  private get catching() { return this.look === 'stars' && ACTS[this.end].stars > 0 }
  /** Where Pi ends up: to one side when Ip is there, or when its words need the other. */
  private get spot() { return this.duo ? 1 : this.look === 'stars' ? -0.85 : 0 }
  get duo() { return this.end === 'duel' }
  /** Everybody has settled down. */
  get quiet() { return this.pi.feel === 'wait' && this.pi.since > 1 }
  poke(left: boolean) { const b = this.duo && left ? this.twin : this.pi; b.set(b.sly ? 'fume' : 'giggle') }
  override update(dt: number) {
    const { pi, twin } = this, A = ACTS[this.end], calm = pi.calm, was = this.t; this.t += dt; twin.calm = calm
    const t = this.t - this.start, w = was - this.start, cue = (b: PiBody, list: readonly (readonly [number, Feel])[]) => { for (const [s, f] of list) if (s <= t && (s > w || (!was && !s))) b.set(f) }
    if (calm) { const f = this.end === 'over' ? 'love' : lead(A.pi, 0); if (pi.feel !== f) pi.set(f); if (twin.feel !== 'sulk') twin.set('sulk'); this.caught = A.stars; pi.home = [this.spot, 0, 0.1]; pi.crown = this.end === 'best' }
    else {
      cue(pi, A.pi); if (A.ip) cue(twin, A.ip)
      if (this.end === 'best' && t > 0.5) pi.crown = true
      // One leap for each star, off the top of its head.
      if (this.catching && t < 0) {
        const s = this.t - 0.35, i = Math.floor(s / EACH), u = s - i * EACH
        pi.led = true
        if (i >= 0 && i < A.stars) { pi.home = [STARS[i][0], 0, 0]; if (u < dt) pi.set('aha'); if (u >= REACH && this.caught === i) { this.caught = i + 1; this.hits[i] = this.t; this.onStar?.(i) } }
        else if (i < 0) pi.home = [STARS[0][0], 0, 0]
      } else if (pi.led) { pi.led = false; this.caught = A.stars; pi.home = [this.spot, 0, 0.1] }
    }
    pi.look = this.catching && t < 0 ? [0, 0.9] : this.end === 'solved' && this.look === 'stars' && pi.feel === 'wait' ? [0.6, 0.8] : this.at ?? [0, 0]; twin.look = this.at ?? [0.6, 0]
    pi.update(dt); twin.update(dt)
  }
  protected override get mood(): Mood {
    if (this.look === 'page') return { ...(this.dark ? DARK : LIGHT), top: rgb(this.plain), low: rgb(this.plain) }
    return this.dark ? { ...DARK, top: rgb('#4b3a72'), low: rgb('#a37196') } : this.look === 'hill' ? { ...LIGHT, top: rgb('#ffc7b8'), low: rgb('#fff0d2') } : LIGHT
  }
  protected override aim(aspect: number) {
    const fit = (tall: number, wide: number) => Math.max(tall, wide / aspect) / (2 * Math.tan(0.26))
    if (this.look === 'page') this.lens.look([0, 1.42, 0], 0, 0.1, fit(3.85, this.duo ? 5 : 3.6), 0.52, aspect)
    else if (this.look === 'stars') this.lens.look([0, this.catching ? 1.9 : 1.6, 0], 0, 0.08, this.catching ? fit(4.95, 5) : fit(4.2, 4.7), 0.52, aspect)
    else this.lens.look([0, 1.75, 0], 0, 0.1, fit(4.7, 4.9), 0.52, aspect)
  }
  protected override head(): V3 { const [x, y, z] = this.pi.at; return [x, y + 1.17, z] }
  protected override solids(P: Pen) {
    const T = this.pi.calm ? 0 : this.t, G = put(I, 0, 1.17, 0), n = this.dark ? 1 : 0, tint = (a: string, b: string) => mix(rgb(a), rgb(b), n)
    const orb = (at: V3, size: V3, a: string, b: string) => P.draw('orb', put(I, ...at, 0, 0, 0, ...size), tint(a, b), { shine: 0.05 })
    if (this.look === 'page') orb([0, -0.16, 0], [this.duo ? 2.35 : 1.75, 0.2, 1.3], '#ffffff', '#4a3c78')
    else if (this.look === 'stars') P.draw('stage', I, this.dark ? '#d9c8ea' : WHITE)
    else {
      orb([-3.6, -1.2, -5], [3.4, 3, 1.8], '#e6c4f0', '#8f7fc4'); orb([3.7, -1.4, -4.2], [3.2, 2.7, 1.6], '#ffd0bd', '#8a78bd'); orb([0, -5, 0], [7.5, 5.03, 5], '#c3f0d4', '#7fc0a6')
      P.draw('tree', put(I, -2.35, 0.1, -2.2, 0, 0.4, 0, 0.85), WHITE); P.draw('tree', put(I, 2.5, 0, -2.6, 0, 2, 0, 0.7), WHITE)
      for (const [x, z, k] of [[-1.5, 1.5, 0.8], [1.35, 1.7, 0.7], [2, 0.9, 0.9], [-2.1, 0.7, 0.7]]) P.draw('flower', put(I, x, -0.3, z, 0, x, Math.sin(T * 1.3 + x) * 0.06, k), x > 0 ? '#ffd9ec' : WHITE)
      const s = put(I, -1.3, 4.3, -6.5, 0, 0, T * 0.15, 0.75); P.draw(this.dark ? 'moony' : 'sunny', s, WHITE, { shadow: false, glow: 0.75 })
    }
    if (this.look !== 'page') for (let i = 0; i < 3; i++) P.draw('cloud', put(I, ((i * 3.1 + T * 0.06 + 1) % 9) - 4.5, 3.4 + (i % 2) * 0.7, -5.5, 0, 0, 0, 0.55), tint('#ffffff', '#c9b2d8'), { shadow: false })
    if (this.catching) STARS.forEach(([x, y, z], i) => {
      const on = i < this.caught, k = on && !this.pi.calm ? this.t - this.hits[i] : 9, up = on ? Math.exp(-k * 4) * Math.sin(k * 16) * 0.35 : 0, turn = on && k < 1 ? ease(clamp(k / 0.9, 0, 1)) * Math.PI * 2 : 0
      P.draw('star', put(I, x, y + up + Math.sin(T * 1.7 + i) * 0.04, z, 0, turn + Math.sin(T * 1.2 + i) * 0.18, (i - 1) * -0.14, 0.52 * (1 + up)), on ? WHITE : n ? DULL_NIGHT : DULL, on ? { shine: 0.8, glow: 0.35 } : { shine: 0.1 })
      if (k < 0.6) for (let j = 0; j < 8; j++) { const a = j * 0.785; P.draw('glint', put(I, x + Math.cos(a) * (0.5 + k * 1.5), y + Math.sin(a) * (0.5 + k * 1.5), z + 0.2, 0, 0, a, 0.24 * (1 - k / 0.6)), '#fff0a8', { glow: 1, shadow: false }) }
    })
    this.pi.draw(P, G); if (this.duo) this.twin.draw(P, G)
  }
}
