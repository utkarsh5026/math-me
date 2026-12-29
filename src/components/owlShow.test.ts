import { describe, expect, it } from 'vitest'
import { answer, codeOf, digits, FAMILIES, generate, LEVELS, whoSaysNo } from '../lib/code'
import { CODE_DEMO_BOARD, CODE_HOWTO } from '../lib/codeHowto'
import { replay } from '../lib/howto'
import { seeded } from '../lib/rng'
import { cares, DOWN, OwlShow, PEER, type Options, type Tell } from './owlShow'

// The show flies owls about and rolls barrels, but it decides nothing. These
// tests play it with no canvas, hold it against what the page was told, and
// check that nobody on the branch gives anything away.

const make = (o: Partial<Options> & { told?: Tell[] } = {}) => new OwlShow({ fams: [0, 1, 2, 3], dial: [1, 2, 3], quick: true, ...o, tell: e => o.told?.push(e) })
const run = (s: OwlShow, sec: number) => { for (let t = 0; t < sec; t += 1 / 60) s.update(1 / 60) }
const settle = (s: OwlShow) => { for (let i = 0; s.busy; i++) { if (i > 1500) throw new Error('it never stops'); s.update(1 / 60) } }
const count = (told: readonly Tell[], k: Tell['k']) => told.filter(e => e.k === k).length
/** Everything that is on screen (the show keeps it to itself, so look at it as data). */
function picture(s: OwlShow) {
  const { birds, barrels, branch, marks, value } = s, x = s as unknown as Record<string, unknown>
  return JSON.stringify([birds.map(b => [b.p, b.pose, b.sq, b.near, b.behind, b.antic, b.mood, b.look]), barrels, [...branch.y], marks, value, ...['cam', 'pull', 'hit', 'bulge', 'stools', 'peek', 'drift', 'bubbles', 'bits'].map(k => x[k])])
}
/** Every barrel rests exactly on the digit the page was told, and every owl is on the branch. */
function atRest(s: OwlShow, why: string) {
  settle(s)
  s.barrels.forEach((b, i) => { expect(Number.isInteger(b.rot), why).toBe(true); expect((((b.rot % 5) + 5) % 5) + 1, why).toBe(s.value[i]) })
  expect(s.birds.every(b => b.at === 'branch' && !b.fl && !b.behind && b.near === 0), why).toBe(true)
}

describe('Code: the show', () => {
  it('however the dials are swiped, thrown, tapped or set, they stop exactly on the digits the page was told', () => {
    for (const calm of [false, true]) {
      const told: Tell[] = [], s = make({ calm, told }), rnd = seeded(calm ? 3 : 4), page = [1, 2, 3], any = () => 1 + Math.floor(rnd() * 5)
      for (let k = 0; k < 400; k++) {
        const i = Math.floor(rnd() * 3), a = rnd()
        told.length = 0
        if (a < 0.4) { const was = s.value[i], step = rnd() < 0.5 ? -1 : 1; s.turn(i, step); expect(s.value[i]).toBe(((was - 1 + step + 5) % 5) + 1) }
        else if (a < 0.5) { const d = [any(), any(), any()]; s.dial(d); expect(s.value).toEqual(d) }
        else {
          const speed = (rnd() - 0.5) * 2400
          s.hold(i)
          for (let f = 0, y = 0; f < 1 + rnd() * 12; f++) { y += speed / 60; s.drag(i, y, speed); s.update(1 / 60) }
          s.drop(i)
        }
        for (const e of told) if (e.k === 'value') page[e.i] = e.v
        expect(s.value).toEqual(page)
        if (rnd() < 0.3) run(s, rnd() * 0.4)
        if (k % 5 === 4) atRest(s, `${calm} ${k}`)
      }
    }
  })

  it('a swipe of one digit clicks once, and one let go of half way still lands on a digit', () => {
    const told: Tell[] = [], s = make({ told })
    s.hold(1); for (let y = 0; y >= -42; y -= 6) { s.drag(1, y, -60); s.update(1 / 60) } s.drag(1, -42, 0); s.drop(1); atRest(s, 'one')
    expect(s.value).toEqual([1, 3, 3]); expect(count(told, 'tick')).toBe(1); expect(count(told, 'stop')).toBe(1)
    s.hold(1); s.drag(1, -19, 0); s.update(1 / 60); s.drop(1); atRest(s, 'half'); expect(s.value).toEqual([1, 3, 3])
  })

  it('a yes and a no are the same picture until the owl nods or shakes its head', () => {
    for (const calm of [false, true]) for (let k = 0; k < 12; k++) {
      const { fams } = generate('Medium', seeded(k)), j = k % fams.length, A = make({ fams, calm }), B = make({ fams, calm })
      run(A, k * 0.7); run(B, k * 0.7); A.ask(j, true); B.ask(j, false)
      const due = calm ? 0.22 : DOWN + PEER
      let t = 0
      while (t < due - 0.02) { A.update(1 / 60); B.update(1 / 60); t += 1 / 60; expect(picture(A), `${calm} ${k} at ${t}`).toBe(picture(B)) }
      run(A, 0.1); run(B, 0.1); expect(picture(A)).not.toBe(picture(B))
    }
  })

  it('an owl looks only at the dials its public topic is about', () => {
    FAMILIES.forEach((f, i) => {
      // A dial matters to a topic if turning it alone can change which rule fits.
      const matters = [0, 1, 2].filter(d => Array.from({ length: 125 }, (_, t) => digits(t)).some(c => [1, 2, 3, 4, 5].some(v => f.of(c.map((x, q) => (q === d ? v : x))) !== f.of(c))))
      expect([...cares(i)], f.topic).toEqual(matters)
    })
  })

  it('turning a dial makes them look and nothing more, on the right code as on any other', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const b = generate(LEVELS[seed % 3], seeded(seed)), told: Tell[] = [], s = make({ fams: b.fams, told }), all = [b.secret, (b.secret + 31) % 125, (b.secret + 62) % 125]
      for (const t of all) {
        s.dial(digits(t)); expect(s.now()).toBe(t)
        for (let f = 0; f < 90; f++) { s.update(1 / 60); expect(s.birds.every(x => x.mood.m === 'idle' && x.at === 'branch')).toBe(true) }
      }
      expect(told.every(e => ['tick', 'value', 'stop', 'knock'].includes(e.k))).toBe(true)
      expect(s.marks.every(m => m === null)).toBe(true)
    }
  })

  it('nobody waits: questions asked all at once are all answered, in order, for the code at the time', () => {
    for (const calm of [false, true]) {
      const told: Tell[] = [], s = make({ fams: [0, 1, 2, 3, 4], calm, told }), want: unknown[] = []
      for (let j = 0; j < 5; j++) { want.push({ k: 'answer', j, code: s.now(), yes: j % 2 === 0 }); s.ask(j, j % 2 === 0); s.turn(j % 3, 1) }
      let t = 0
      while (count(told, 'answer') < 5) { s.update(1 / 60); t += 1 / 60; expect(t).toBeLessThan(3.6) }
      expect(told.filter(e => e.k === 'answer')).toEqual(want)
      atRest(s, 'home again')
      // The same question twice takes no flight.
      told.length = 0; s.again(2); run(s, 1); expect(told.map(e => e.k).filter(k => k !== 'knock')).toEqual(['again'])
    }
  })

  it('a wrong try is one clank, and only the owl the rules name gives itself away', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const b = generate(LEVELS[seed % 3], seeded(seed)), wrong = (b.secret + 40 + seed) % 125, j = whoSaysNo(b, wrong), told: Tell[] = [], s = make({ fams: b.fams, dial: digits(wrong), told, calm: seed === 6 })
      expect(answer(b.fams[j], b.truth[j], wrong)).toBe(false)
      s.guess(j)
      for (let f = 0; f < 120; f++) { s.update(1 / 60); for (const o of s.birds) expect(o.j === j ? ['idle', 'puff'] : ['idle', 'gasp']).toContain(o.mood.m) }
      expect(count(told, 'clank')).toBe(1); expect(told.filter(e => e.k === 'puff')).toEqual([{ k: 'puff', j }]); expect(s.state).toBe('play')
      atRest(s, `${seed}`); expect(s.now()).toBe(wrong)
    }
  })

  it('the door opens once, tells each part of it once, and full marks get the leap and the party', () => {
    for (const calm of [false, true]) for (const stars of [1, 3]) {
      const told: Tell[] = [], s = make({ calm, told })
      s.ask(1, true); s.guess(null, stars, 2)
      // A dial or a question after that does nothing.
      s.turn(0, 1); s.ask(0, true); s.hold(1); s.guess(1)
      expect(s.value).toEqual([1, 2, 3])
      let t = 0
      while (!count(told, 'done')) { s.update(1 / 60); t += 1 / 60; expect(t).toBeLessThan(6) }
      for (const k of ['answer', 'click', 'open', 'cheer', 'guest', 'done'] as const) expect(count(told, k), k).toBe(1)
      expect(count(told, 'plate')).toBe(3); expect(count(told, 'party')).toBe(+(stars === 3)); expect(count(told, 'leap')).toBe(+(stars === 3 && !calm))
      atRest(s, 'all back'); run(s, 3); expect(s.birds.every(b => b.mood.m === 'win')).toBe(true)
    }
  })

  it('left alone, somebody knocks and an owl nods off, whatever the owls said before, and a touch wakes it', () => {
    const lives = [true, false].map(() => { const told: Tell[] = [], s = make({ told }); run(s, 30); return told.map(e => e.k).join() })
    expect(lives[0]).toBe(lives[1]); expect(lives[0]).toContain('knock'); expect(lives[0]).toContain('doze')
    const told: Tell[] = [], s = make({ told }); run(s, 14); told.length = 0; s.turn(0, 1); expect(told.map(e => e.k)).toContain('wake')
  })

  it('with reduced motion nothing shakes, bends, falls or sways, and the camera stays put', () => {
    const s = make({ calm: true }), x = s as unknown as { cam: { x: number; y: number; zoom: number }; clock: { shake: number }; drift: unknown[]; bits: { bits: unknown[] } }
    s.ask(0, true); s.guess(1); s.guess(null, 3)
    for (let f = 0; f < 400; f++) { s.update(1 / 60); expect([x.cam.x, x.cam.y, x.cam.zoom, x.clock.shake, x.drift.length, x.bits.bits.length]).toEqual([0, 0, 0, 0, 0, 0]); expect(s.branch.y.every(v => v === 0)).toBe(true) }
  })

  it('the page has a button for every owl, dial and the ring, inside the picture and none on top of another owl', () => {
    for (let n = 3; n <= 6; n++) {
      const { owls, dials, ring } = OwlShow.spots(n), num = (x: string) => parseFloat(x)
      expect(owls).toHaveLength(n); expect(dials).toHaveLength(3)
      for (const q of [...owls, ...dials, ring]) { expect(num(q.left)).toBeGreaterThanOrEqual(0); expect(num(q.left) + num(q.width)).toBeLessThanOrEqual(100.001); expect(num(q.top) + num(q.height)).toBeLessThanOrEqual(100) }
      owls.slice(1).forEach((q, i) => expect(num(q.left) + 0.01).toBeGreaterThanOrEqual(num(owls[i].left) + num(owls[i].width)))
    }
  })

  it('the How to play, made in the show, ends where its script says', () => {
    const B = CODE_DEMO_BOARD
    for (const st of CODE_HOWTO) {
      const told: Tell[] = [], s = make({ fams: B.fams, dial: st.start.dial, told }), shots = replay(st)
      shots.forEach((x, k) => {
        const d = x.demo, last = shots[k - 1]?.demo ?? st.start
        if (d.dial !== last.dial) s.dial(d.dial)
        if (d.busy !== null && last.busy === null) s.ask(d.busy, answer(B.fams[d.busy], B.truth[d.busy], codeOf(d.dial)))
        if (d.caught !== null && last.caught === null) s.guess(d.caught)
        if (d.won && !last.won) s.guess(null, 3)
      })
      settle(s)
      const end = shots.at(-1)!.demo
      expect(s.value).toEqual([...end.dial]); expect(s.state === 'open').toBe(end.won)
      expect(told.filter(e => e.k === 'answer').map(e => (e.k === 'answer' ? { owl: e.j, code: e.code, yes: e.yes } : null))).toEqual([...end.asked])
    }
  })

  it('tilting the phone moves the view and nothing else, and not at all with reduced motion', () => {
    for (const calm of [false, true]) {
      const A = make({ calm }), B = make({ calm }), seen = (s: OwlShow) => JSON.stringify([s.birds.map(b => [b.p, b.pose]), s.barrels, [...s.branch.y], s.value]), from = (s: OwlShow) => (s as unknown as { cam: { x: number; y: number } }).cam
      for (let k = 0; k < 90; k++) { B.tilt = { x: 0.9, y: -0.6 }; A.update(1 / 60); B.update(1 / 60); expect(seen(B)).toBe(seen(A)) }
      if (calm) expect([from(B).x, from(B).y]).toEqual([0, 0])
      else { expect(from(B).x).toBeGreaterThan(0.6); expect(from(B).y).toBeLessThan(-0.3); B.tilt = null; run(B, 6); expect(Math.abs(from(B).x)).toBeLessThan(0.6) }
    }
  })
})
