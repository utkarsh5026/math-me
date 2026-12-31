import { describe, expect, it } from 'vitest'
import { isCold, LEVELS, nimSum, piMove, taken, winningMoves, type Level } from './nim'
import { NimDuel, type DuelEvent, type Pick } from './nimDuel'
import { seeded } from './rng'

const run = (d: NimDuel, secs: number) => { for (let t = 0; t < secs; t += 1 / 30) d.update(1 / 30) }
const until = (d: NimDuel, ok: () => boolean) => { let t = 0; while (!ok() && t < 30) { d.update(1 / 30); t += 1 / 30 } expect(ok()).toBe(true) }
const best = (h: readonly number[]): Pick => { const m = winningMoves(h)[0]; if (m) { const heap = h.findIndex((v, i) => v !== m[i]); return { heap, from: m[heap] } } const heap = h.findIndex(v => v > 0); return { heap, from: h[heap] - 1 } }
/** Hears everything, and checks each take against the rules as it happens. */
const watch = (d: NimDuel) => { const seen: DuelEvent[] = []; d.on(e => seen.push(e)); return seen }
/** Plays a whole duel, perfectly or not. */
const duel = (level: Level, seed: number, well: boolean) => {
  const d = new NimDuel(level, false, seeded(seed)), seen = watch(d), path = [d.heaps]
  d.on(e => { if (e.kind === 'take') path.push(d.heaps) })
  let guard = 0
  while (d.phase !== 'won' && d.phase !== 'lost' && guard++ < 400) { if (d.phase === 'you') { const heap = d.heaps.findIndex(v => v > 0); expect(d.play(well ? best(d.heaps) : { heap, from: d.heaps[heap] - 1 })).toBe(true) } run(d, 0.5) }
  return { d, seen, path }
}

describe('a duel', () => {
  it('takes turns, moves legally, and ends when the last macaron goes', () => {
    for (const level of LEVELS) for (let seed = 1; seed < 15; seed++) for (const well of [true, false]) {
      const { d, seen, path } = duel(level, seed, well), takes = seen.filter(e => e.kind === 'take')
      takes.forEach((e, i) => { expect(e.who).toBe(i % 2); expect(taken(path[i], path[i + 1])).toBe(e.n); expect(e.n).toBeGreaterThan(0); expect(path[i + 1].filter((v, k) => v !== path[i][k])).toHaveLength(1); expect(e.last).toBe(i === takes.length - 1) })
      expect(d.winner).toBe(takes[takes.length - 1].who); expect(d.phase).toBe(d.winner ? 'lost' : 'won')
      // Every macaron is in one bowl, once.
      expect([...d.bowls[0], ...d.bowls[1]].sort()).toEqual(d.dealt.flatMap((n, h) => Array.from({ length: n }, (_, i) => `${h}-${i}`)).sort())
      expect(d.moves).toBe(takes.filter(e => e.who === 0).length)
      // A normal duel starts where moving first wins.
      if (well) expect(d.phase).toBe('won')
    }
  })
  it('Ip plays the move the rules say, on the heap it went to and took hold of', () => {
    for (let seed = 1; seed < 12; seed++) {
      const { seen, path } = duel('Hard', seed, seed % 2 === 0); let k = 0, at: Pick | null = null, held: Pick | null = null
      for (const e of seen) {
        if (e.kind === 'go') at = e.to
        if (e.kind === 'grip') { held = e; expect(at).toEqual({ heap: e.heap, from: e.from }) }
        if (e.kind === 'take') { if (e.who) { expect(held).toMatchObject({ heap: e.heap, from: e.from }); expect(path[k + 1]).toEqual(piMove(path[k], 0)) } k++ }
      }
    }
  })
  it('gives Ip a true face: worried only when it can’t win', () => {
    for (let seed = 1; seed < 15; seed++) {
      const d = new NimDuel('Easy', false, seeded(seed)); let checked = 0
      d.on(e => { if (e.kind === 'gulp') expect(nimSum(d.heaps)).toBe(0); if (e.kind !== 'take' || e.last) return; checked++; if (e.who) expect(d.ip).toBe(isCold(d.heaps) ? 'cheeky' : 'oops'); else expect(d.ip).toBe(isCold(d.heaps) ? 'shock' : 'plot') })
      for (let k = 0; k < 6 && d.phase !== 'won' && d.phase !== 'lost'; k++) { if (d.phase === 'you') d.play(k % 2 ? best(d.heaps) : { heap: d.heaps.findIndex(v => v > 0), from: 0 }); run(d, 3) }
      expect(checked).toBeGreaterThan(0)
    }
  })
  it('stays worried while you think, but stops being cheeky', () => {
    const lost = new NimDuel('Hard', false, () => 0.5, [1, 2, 4]); lost.play({ heap: 2, from: 0 }); until(lost, () => lost.phase === 'you'); expect(lost.ip).toBe('cheeky'); run(lost, 2); expect(lost.ip).toBe('wait')
    const won = new NimDuel('Hard', false, () => 0.5, [1, 2, 4]); won.play({ heap: 2, from: 3 }); until(won, () => won.phase === 'you'); expect(won.ip).toBe('oops'); run(won, 2); expect(won.ip).toBe('oops')
  })
  it('answers within three seconds even when it dithers, and sooner with reduced motion', () => {
    const time = (calm: boolean) => { const d = new NimDuel('Hard', false, () => 0.5, [1, 2, 4]); d.calm = calm; d.play({ heap: 2, from: 3 }); let t = 0; while (d.phase !== 'you') { d.update(1 / 60); t += 1 / 60 } return t }
    expect(time(false)).toBeLessThan(3.3); expect(time(true)).toBeLessThan(time(false) - 0.8)
  })
})

describe('your hand', () => {
  it('lifts what a take would take, and only on your turn', () => {
    const d = new NimDuel('Easy', false, () => 0.5, [3, 1]), seen = watch(d)
    d.point({ heap: 0, from: 1 }); expect(d.aim).toEqual({ heap: 0, from: 1, who: 0 }); d.point({ heap: 0, from: 1 }); expect(seen.filter(e => e.kind === 'point')).toHaveLength(1)
    for (const bad of [{ heap: 0, from: 3 }, { heap: 5, from: 0 }, { heap: 0, from: -1 }]) { d.point(bad); expect(d.aim).toEqual({ heap: 0, from: 1, who: 0 }); expect(d.play(bad)).toBe(false) }
    d.point(null); expect(d.aim).toBeNull(); expect(d.heaps).toEqual([3, 1])
    expect(d.play({ heap: 0, from: 1 })).toBe(true); expect(d.play({ heap: 1, from: 0 })).toBe(false); d.point({ heap: 1, from: 0 }); expect(d.aim).toBeNull()
  })
  it('says every move in full for a screen reader', () => {
    const d = new NimDuel('Hard', false, () => 0.5, [3, 1]); d.play({ heap: 0, from: 1 }); expect(d.note).toBe('You take 2 from heap 1, leaving 1.')
    until(d, () => d.phase === 'you'); expect(d.note).toBe('Ip takes 1 from heap 1, leaving 0. Your move.'); d.play({ heap: 1, from: 0 }); expect(d.note).toContain('You win!')
    const e = new NimDuel('Hard', false, () => 0.5, [1, 1]); e.play({ heap: 0, from: 0 }); until(e, () => e.phase === 'lost'); expect(e.note).toContain('Ip took the last one and wins')
  })
})

describe('a tricky start', () => {
  it('waits for you to choose, and is lost for whoever goes first', () => {
    const d = new NimDuel('Hard', true, seeded(3)); expect(isCold(d.heaps)).toBe(true); expect(d.phase).toBe('ask'); expect(d.play({ heap: 0, from: 0 })).toBe(false); run(d, 3); expect(d.phase).toBe('ask')
    d.begin(true); expect(d.phase).toBe('ip'); until(d, () => d.phase === 'you'); expect(d.bowls[1].length).toBeGreaterThan(0); expect(isCold(d.heaps)).toBe(false); d.begin(false); expect(d.phase).toBe('you')
    const e = new NimDuel('Hard', true, seeded(3)); e.begin(false); expect(e.phase).toBe('you')
  })
})

describe('Pi’s coaching', () => {
  it('lights up a winning move when there is one, says so when there isn’t, and remembers you asked', () => {
    const d = new NimDuel('Hard', false, () => 0.5, [1, 2, 4]); expect(d.coached).toBe(false); d.coach()
    expect(d.coached).toBe(true); expect(d.hint).toEqual({ heap: 2, from: 3 }); expect(d.tip).toBe('Take the glowing one!'); run(d, 3); expect(d.hint).not.toBeNull()
    d.play({ heap: 2, from: 0 }); expect(d.hint).toBeNull(); d.coach(); expect(d.tip).toBe('')
    until(d, () => d.phase === 'you'); d.coach(); expect(d.hint).toBeNull(); expect(d.tip).toContain('Nothing wins'); expect(d.pi).toBe('oops')
  })
})

it('stops telling whoever stops listening', () => { const d = new NimDuel('Easy', false, () => 0.5, [2]); let n = 0; const off = d.on(() => { n++ }); d.point({ heap: 0, from: 0 }); off(); d.point(null); expect(n).toBe(1) })
it('ends just as well with reduced motion', () => { const d = new NimDuel('Easy', false, () => 0.5, [2]); d.calm = true; const seen = watch(d); d.play({ heap: 0, from: 0 }); run(d, 6); expect(d.phase).toBe('won'); expect(d.ip).toBe('sulk'); expect(seen.map(e => e.kind)).toEqual(expect.arrayContaining(['take', 'eat', 'over'])) })
it('after a long pause, does what is due in the right order', () => {
  const d = new NimDuel('Hard', false, () => 0.5, [1, 2, 4]), seen = watch(d); d.play({ heap: 2, from: 0 }); d.update(1); d.update(10); d.update(10)
  // Going over, taking hold and taking were all due together.
  expect(seen.flatMap(e => (e.kind === 'go' || e.kind === 'grip' || e.kind === 'take' ? [e.kind] : []))).toEqual(['take', 'go', 'grip', 'take', 'go']); expect(d.phase).toBe('you')
})
it('Pi comforts you after a loss', () => { const d = new NimDuel('Hard', false, () => 0.5, [1, 1]); d.play({ heap: 0, from: 0 }); until(d, () => d.phase === 'lost'); expect(d.pi).toBe('sad'); run(d, 4); expect(d.pi).toBe('love') })
it('keeps pointing at a coached move while you think, however many it takes', () => {
  const d = new NimDuel('Hard', false, () => 0.5, [5, 2, 2]); d.coach(); expect(d.tip).toBe('Take the 5 glowing ones!'); expect(d.hint).toEqual({ heap: 0, from: 0 })
  // Asked for just after Ip's move, the hint outlasts the settling down.
  const e = new NimDuel('Hard', false, () => 0.5, [1, 2, 4]); e.play({ heap: 2, from: 3 }); until(e, () => e.phase === 'you'); e.coach(); run(e, 3); expect(e.hint).not.toBeNull(); expect(e.pi).toBe('point')
})
