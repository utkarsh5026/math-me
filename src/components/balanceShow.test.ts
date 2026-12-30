import { describe, expect, it } from 'vitest'
import { accuse, canWeigh, coachPlace, coinCount, LEVEL, LEVELS, OUTS, piPick, splitOf, startHyps, statusOf, suspectsOf, type Hyp, type Level, type Out, type Place, type Side } from '../lib/balance'
import { BALANCE_HOWTO } from '../lib/balanceHowto'
import { replay } from '../lib/howto'
import { seeded, type Rng } from '../lib/rng'
import { demoShow, followDemo } from './BalanceHowTo'
import artText from './balanceArt.ts?raw'
import showText from './balanceShow.ts?raw'
import { BalanceShow, H, HOLD, homeAt, leanOf, spotsOf, W, type Tell } from './balanceShow'

// The show throws coins about, but the rules decide where they stand and which
// way the trays go. These tests play whole games with no canvas and hold the
// picture against src/lib/balance.ts.

const DT = 1 / 30
const blank = (level: Level): Place => Array(coinCount(level)).fill(null)
const show = (place: Place, o: { level?: Level; calm?: boolean; quick?: boolean; told?: Tell[]; dice?: Rng } = {}) =>
  new BalanceShow({ place, spare: LEVEL[o.level ?? 'Easy'].spare, calm: o.calm, quick: o.quick ?? true, dice: o.dice ?? seeded(5), tell: e => o.told?.push(e) })
function settle(s: BalanceShow) { for (let i = 0; s.busy; i++) { if (i > 900) throw new Error('it never stops'); s.update(DT) } }
const run = (s: BalanceShow, secs: number) => { for (let t = 0; t < secs; t += DT) s.update(DT) }
const clearedIn = (hyps: readonly Hyp[], level: Level) => Array.from({ length: LEVEL[level].suspects }, (_, c) => c).filter(c => !suspectsOf(hyps).includes(c))
const kinds = (told: Tell[]) => told.map(e => e.k)
/** Everyone stands where they belong: on their own spot (a cleared one up on its tub), or in their seat on a tray. */
function stands(s: BalanceShow, place: Place, tilt: Out | null, cleared: readonly number[], why = '') {
  expect(s.angle, why).toBeCloseTo(tilt ?? leanOf(place), 1)
  spotsOf(place, tilt).forEach((q, c) => {
    const at = s.at(c), up = place[c] === null && cleared.includes(c) ? 9 : 0
    expect(Math.abs(at.x - q.x), `${why}: coin ${c} x`).toBeLessThan(0.6); expect(Math.abs(at.y - (q.y - up)), `${why}: coin ${c} y`).toBeLessThan(0.6)
  })
}
const random = (n: number, rnd: Rng): Place => Array.from({ length: n }, () => { const k = rnd(); return k < 0.3 ? 'L' : k < 0.6 ? 'R' : null })
const SIX: Place = ['L', 'L', 'L', 'R', 'R', 'R', null, null, null]

describe('Balance: the show', () => {
  it('after any move, every coin stands where the page says and the trays lean toward the fuller one', () => {
    for (let seed = 1; seed <= 24; seed++) {
      const level = LEVELS[seed % 3], rnd = seeded(seed), s = show(blank(level), { level, calm: seed % 4 === 0, quick: seed % 2 === 0 })
      for (let k = 0; k < 6; k++) {
        const place = random(coinCount(level), rnd)
        s.put(place)
        // Sometimes the next move comes while the last is still in the air.
        if (rnd() < 0.5) { run(s, rnd() * 0.3); continue }
        settle(s); stands(s, place, null, [], `${seed}/${k}`)
      }
      const last = random(coinCount(level), rnd)
      s.put(last); settle(s); stands(s, last, null, [], `${seed}: end`)
    }
  })

  it('whole games against Pi end every weighing the way the rules say', () => {
    for (let seed = 1; seed <= 18; seed++) {
      const level = LEVELS[seed % 3], n = coinCount(level), told: Tell[] = [], rnd = seeded(seed), calm = seed % 5 === 0, s = show(blank(level), { level, told, calm })
      let hyps = startHyps(level)
      for (let w = LEVEL[level].weighs; w > 0 && hyps.length > 1; w--) {
        const place = coachPlace(hyps, n, w)!
        s.put(place); if (seed % 2) settle(s)
        const out = piPick(hyps, place, rnd), next = splitOf(hyps, place)[out], was = clearedIn(hyps, level)
        let done = 0
        told.length = 0
        s.weigh(out, clearedIn(next, level).filter(c => !was.includes(c)), () => { done++; expect(s.angle).toBeCloseTo(out, 5) })
        settle(s)
        expect(done).toBe(1)
        expect(kinds(told).filter(k => k === 'hush' || k === 'shiver' || k === 'tip' || k === 'even')).toEqual(['hush', 'shiver', out ? 'tip' : 'even'])
        hyps = next
        stands(s, place, out, clearedIn(hyps, level), `${seed}/${w}`)
      }
      const [h] = hyps
      expect(accuse(hyps, h.c, h.d).ok).toBe(true)
      let done = 0
      told.length = 0; s.catchIt(h.c, h.d, seed % 2 === 0, () => done++); settle(s)
      expect(done).toBe(1)
      for (const k of ['sneak', 'caught', 'spin', 'thud'] as const) expect(kinds(told).filter(x => x === k), k).toHaveLength(1)
      expect(told.find(e => e.k === 'thud')).toMatchObject({ heavy: h.d === 1, full: seed % 2 === 0 })
    }
  })

  it('nothing gives the result away before the trays drop, and a weighing is as long as it always was', () => {
    // The same dice and the same coins: whichever way it will go, every frame of the hush is the same.
    const film = (out: Out) => {
      const s = show(SIX, { dice: seeded(9) }), told: Tell[] = [], frames: unknown[] = []
      let landed = -1
      s.weigh(out, [6, 7, 8], () => { landed = frames.length })
      for (let i = 0; landed < 0; i++) { s.update(1 / 100); frames.push([s.angle, told.length, ...SIX.map((_, c) => [s.at(c), s.faceOf(c)])]) }
      return { hush: JSON.stringify(frames.slice(0, Math.round(HOLD * 100) - 1)), landed }
    }
    const films = OUTS.map(film)
    expect(films[1].hush).toBe(films[0].hush); expect(films[2].hush).toBe(films[0].hush)
    expect(HOLD).toBe(0.8)
    for (const f of films) { expect(f.landed / 100).toBeGreaterThanOrEqual(0.78); expect(f.landed / 100).toBeLessThan(1) }
  })

  it('no face depends on which coin Pi might pick: in the same place, coins still in question all feel the same', () => {
    for (let seed = 1; seed <= 24; seed++) {
      const level = LEVELS[seed % 3], n = coinCount(level), rnd = seeded(seed * 7), s = show(blank(level), { level })
      let hyps = startHyps(level)
      const alike = (place: Place, why: string) => {
        for (const spot of ['L', 'R', null] as const) {
          const faces = new Set(suspectsOf(hyps).filter(c => place[c] === spot).map(c => s.faceOf(c)))
          expect(faces.size, `${why}, ${spot ?? 'in line'}: ${[...faces]}`).toBeLessThanOrEqual(1)
        }
      }
      for (let w = LEVEL[level].weighs; w > 0 && hyps.length > 1; w--) {
        // Any weighing at all, not only a good one.
        const each = 1 + Math.floor(rnd() * Math.floor(n / 2)), order = Array.from({ length: n }, (_, c) => c).sort(() => rnd() - 0.5), place = Array<Side | null>(n).fill(null)
        order.slice(0, each).forEach(c => { place[c] = 'L' }); order.slice(each, 2 * each).forEach(c => { place[c] = 'R' })
        expect(canWeigh(place)).toBe(true)
        s.put(place); settle(s); alike(place, `${seed}/${w} before`)
        const out = piPick(hyps, place, rnd), next = splitOf(hyps, place)[out], was = clearedIn(hyps, level)
        let landed = false
        s.weigh(out, clearedIn(next, level).filter(c => !was.includes(c)), () => { landed = true; hyps = next })
        for (let i = 0; i < 90; i++) { s.update(DT); alike(place, `${seed}/${w} frame ${i}${landed ? '' : ', holding'}`) }
        settle(s); run(s, 2); alike(place, `${seed}/${w} after`)
        // Only a coin the rules have cleared ever sits down.
        for (let c = 0; c < LEVEL[level].suspects; c++) { const q = statusOf(hyps, c); expect(s.faceOf(c) === 'home', `${seed}/${w} coin ${c}`).toBe(!q.heavy && !q.light) }
      }
    }
  })

  it('is never told what Pi could still pick: it takes only types from the rules', () => {
    for (const text of [showText, artText]) {
      const from = text.split('\n').filter(l => l.includes("'../lib/balance'"))
      expect(from).toHaveLength(1)
      expect(from[0]).toMatch(/^import type \{ [^}]*\}/)
      expect(from[0]).not.toMatch(/Hyp/)
      expect(text).not.toMatch(/hyps|suspect/i)
    }
  })

  it('coins moved in the middle of the drop still end up right, and a tap hurries the hush', () => {
    for (let at = 0; at < 1.6; at += 0.1) {
      const s = show(SIX), next: Place = [null, 'L', null, 'R', null, null, 'L', 'R', null]
      let landed = false
      s.weigh(1, [3, 4, 5, 6, 7, 8], () => { landed = true })
      while (!landed) s.update(DT)
      run(s, at); s.put(next); settle(s)
      stands(s, next, null, [3, 4, 5, 6, 7, 8], `moved at ${at.toFixed(1)}`)
    }
    const time = (hurry: boolean) => { const s = show(SIX); let on = true, t = 0; s.weigh(0, [], () => { on = false }); if (hurry) s.hurry(); while (on) { s.update(1 / 100); t += 1 / 100 } return t }
    expect(time(true)).toBeLessThan(time(false) / 2)
    // Hurrying when nothing is going on changes nothing later.
    const s = show(SIX); s.hurry(); let on = true, t = 0; s.weigh(0, [], () => { on = false }); while (on) { s.update(1 / 100); t += 1 / 100 }
    expect(t).toBeCloseTo(time(false), 1)
  })

  it('a weighing that is not ready is told once and moves no coin', () => {
    for (const calm of [false, true]) {
      const place: Place = ['L', 'L', 'R', null, null, null, null, null, null], told: Tell[] = [], s = show(place, { told, calm })
      settle(s); told.length = 0
      s.refuse(); settle(s)
      expect(kinds(told)).toEqual(['no'])
      stands(s, place, null, [])
    }
  })

  it('a coin carried about and let go where it was goes back', () => {
    const told: Tell[] = [], s = show(SIX, { told })
    s.carry(7, 100, 60); run(s, 0.1); expect(s.at(7).x).toBe(100)
    s.drop(7); settle(s); stands(s, SIX, null, [])
  })

  it('named too early, only the coin the rules point at puts its hand up', () => {
    const hyps: Hyp[] = [{ c: 2, d: 1 }, { c: 6, d: 1 }], r = accuse(hyps, 2, 1), told: Tell[] = [], s = show(blank('Easy'), { told })
    s.choose(2); told.length = 0; s.tooEarly(r.other!.c); settle(s)
    expect(kinds(told).filter(k => k === 'me')).toHaveLength(1)
    for (let c = 0; c < 9; c++) expect(s.faceOf(c) === 'me').toBe(c === 6)
  })

  it('everyone stays in the picture, even six a side at the top of a throw, and taps are big enough', () => {
    const six = Array.from({ length: 12 }, (_, c) => (c < 6 ? 'L' : 'R')) as Side[]
    for (const out of [1, -1] as const) {
      const s = show(six, { level: 'Medium' })
      s.weigh(out, [], () => {})
      for (let i = 0; i < 150; i++) { s.update(DT); six.forEach((_, c) => { const { x, y } = s.at(c); expect(x).toBeGreaterThan(8); expect(x).toBeLessThan(W - 8); expect(y).toBeGreaterThan(24); expect(y).toBeLessThan(H) }) }
    }
    for (const n of [9, 12, 14]) for (let a = 0; a < n; a++) for (let b = 0; b < a; b++) { const p = homeAt(a, n), q = homeAt(b, n); expect(Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y))).toBeGreaterThanOrEqual(48) }
  })

  it('with reduced motion a still picture rests, and wakes for a change', () => {
    const s = show(SIX, { calm: true }), cv = new Proxy({}, { get: (_, k) => (k === 'getTransform' ? () => ({ a: 1 }) : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true }) as CanvasRenderingContext2D
    const Old = globalThis.Path2D
    globalThis.Path2D = class { moveTo() {} lineTo() {} bezierCurveTo() {} quadraticCurveTo() {} ellipse() {} arc() {} closePath() {} addPath() {} } as unknown as typeof Path2D
    try {
      s.update(DT); s.draw(cv, W, H); s.update(DT); expect(s.resting).toBe(true)
      s.select(7); expect(s.resting).toBe(false); s.draw(cv, W, H); expect(s.resting).toBe(true)
      s.weigh(1, [6, 7, 8], () => {}); expect(s.resting).toBe(false)
      for (let i = 0; i < 120; i++) { s.update(DT); if (!s.resting) s.draw(cv, W, H) }
      expect(s.resting).toBe(true); stands(s, SIX, 1, [6, 7, 8])
    } finally { globalThis.Path2D = Old }
  })

  it('leaning to look round never slides a coin out from under its button, and reduced motion keeps still', () => {
    for (const calm of [false, true]) for (const x of [-1, 1]) for (const y of [-1, 1]) for (const out of [1, -1] as const) {
      const s = show(SIX, { calm }); s.weigh(out, [], () => {}); s.tilting = { x: x * 3, y: y * 3 }; run(s, 3)
      let most = 0
      SIX.forEach((p, c) => {
        const q = s.slide(c); most = Math.max(most, Math.hypot(q.x, q.y))
        expect(Math.abs(q.x)).toBeLessThan(8); expect(Math.abs(q.y)).toBeLessThan(6)
        // The trays are where the eye turns about.
        if (p) expect(Math.hypot(q.x, q.y)).toBeLessThan(0.01)
      })
      if (calm) expect(most).toBe(0); else expect(most).toBeGreaterThan(2)
    }
  })

  it('How to play ends where its script says', () => {
    for (const step of BALANCE_HOWTO) {
      const shots = replay(step).map(x => x.demo), s = demoShow(shots[0])
      let t = 0
      for (let k = 1; k < shots.length; k++) { if (shots[k] !== shots[k - 1]) followDemo(s, step, shots[k - 1], shots[k]); t = step.frames[k - 1]?.ms ?? 0; run(s, t / 1000) }
      const end = shots.at(-1)!
      if (end.phase === 'won') expect(s.faceOf(end.picked!)).toBe('caught')
      else { settle(s); stands(s, end.place, end.chosen, clearedOf(end.hyps, step.coins), step.caption) }
      if (end.phase === 'lost') expect(s.faceOf(end.reveal!)).toBe('me')
    }
  })
})
const clearedOf = (hyps: readonly Hyp[], n: number) => Array.from({ length: n }, (_, c) => c).filter(c => !hyps.some(h => h.c === c))
