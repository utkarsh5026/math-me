import { describe, expect, it } from 'vitest'
import { advance, begin, MAX_CAPTION_WORDS, replay, STEP_RANGE, stillShot } from './howto'
import { expected } from './memory'
import { DEMO_KEYS, MEMORY_HOWTO, memoryScript } from './memoryHowto'
import { showEnds } from './memoryTime'

describe("Digit span's How to play", () => {
  it('has two to four steps with short captions', () => {
    expect(MEMORY_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0]); expect(MEMORY_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const s of MEMORY_HOWTO) expect(s.caption.split(' ').length).toBeLessThanOrEqual(MAX_CAPTION_WORDS)
  })
  it('lets the whole train pass before anything is typed, at the speed of the game', () => {
    for (const s of MEMORY_HOWTO) {
      expect(s.frames[0]).toEqual({ ms: showEnds(s.seq.length, s.dir) })
      for (const x of replay(s)) if (x.demo.typed) expect(x.demo.gone).toBe(true)
    }
  })
  it('types one key at a time, the one the hand is on, and checks with the real rules', () => {
    for (const s of MEMORY_HOWTO) {
      let was = begin<typeof s.start, string>(s.start)
      for (const f of s.frames) {
        const now = advance(was, f)
        if (now.demo.typed !== was.demo.typed) { expect(f.tap).toBe(true); expect(now.demo.typed).toBe(was.demo.typed + was.hand!.slice(1)); expect(DEMO_KEYS).toContain(now.demo.typed.at(-1)) }
        if (now.demo.ok !== was.demo.ok) { expect(was.hand).toBe('kok'); expect(now.demo.ok).toBe(now.demo.typed === expected(s.seq, s.dir)) }
        was = now
      }
      expect(was.demo.typed).toHaveLength(s.seq.length); expect(was.demo.ok).not.toBeNull()
    }
  })
  it('shows a train in order, one reversed and one with a single wrong wagon', () => {
    expect(MEMORY_HOWTO.map(s => [s.dir, replay(s).at(-1)!.demo.ok])).toEqual([['forward', true], ['backward', true], ['forward', false]])
    const miss = MEMORY_HOWTO[2], typed = replay(miss).at(-1)!.demo.typed
    expect([...typed].filter((k, i) => k !== miss.seq[i])).toHaveLength(1)
    // What the reversed step says in words is what it does.
    const back = MEMORY_HOWTO[1]
    expect(back.sub).toContain(`${[...back.seq].join(' ')} is typed ${[...expected(back.seq, 'backward')].join(' ')}`)
  })
  it('each still frame is a moment the replay reaches', () => {
    for (const s of MEMORY_HOWTO) { const { demo } = stillShot(s); expect(replay(s).some(x => x.demo.gone === demo.gone && x.demo.typed === demo.typed && x.demo.ok === demo.ok), s.caption).toBe(true) }
  })
  it("won't write a demo that breaks the rules", () => {
    expect(() => memoryScript('472', 'forward').type('4722')).toThrow()
    expect(() => memoryScript('472', 'forward').type('9')).toThrow()
    expect(() => memoryScript('472', 'forward').check()).toThrow()
    expect(() => memoryScript('472', 'forward').type('4').check().type('7')).toThrow()
  })
})
