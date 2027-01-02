import { afterEach, describe, expect, it, vi } from 'vitest'
import { AHEAD, Beat, LATE } from './beat'
import { seeded } from './rng'

afterEach(() => { vi.useRealTimers() })

describe('Beat: one clock for sound and picture', () => {
  it('keeps the picture on what the speaker plays, when the audio clock is late, slow and jumps', () => {
    // 0.5% slow, moving in jumps of 21 ms, heard 120 ms late, under page frames that stutter.
    const rate = 0.995, late = 0.12, rnd = seeded(3)
    let page = 50
    const audio = () => Math.floor((page * rate) / 0.0213) * 0.0213, beat = new Beat({ audio: () => audio() - late, page: () => page })
    beat.now()
    const heard: number[] = [], seen: number[] = []
    beat.start(0.3, 0.3, (s, inSec) => { heard[s] = audio() + inSec; return true })
    let frame = 0
    while (page < 90) {
      frame = 0.008 + rnd() * 0.03; page += frame
      beat.pump()
      const t = beat.now()
      heard.forEach((_, s) => { if (seen[s] === undefined && t >= s * 0.3) seen[s] = page * rate - late })
    }
    beat.stop()
    expect(seen.length).toBeGreaterThan(125)
    // A frame here is up to 38 ms, so a picture can't do better than that.
    seen.forEach((at, s) => { if (s > 2) expect(Math.abs(at + late - heard[s]), `step ${s}`).toBeLessThan(0.075) })
  })

  it('keeps time on the page alone with the sound off, and carries on when the audio stops and comes back', () => {
    let page = 10, audio: number | null = null
    const beat = new Beat({ audio: () => audio, page: () => page })
    beat.start(0.5, 0.25, () => true)
    expect(beat.now()).toBeCloseTo(-0.5)
    page += 1; expect(beat.now()).toBeCloseTo(0.5)
    audio = 3; page += 0.1; expect(beat.now()).toBeCloseTo(0.6)
    // The audio runs ahead by a little: it is pulled over a bit at a time. By a lot: it jumps.
    page += 0.1; audio += 0.12; const near = beat.now(); expect(near).toBeGreaterThan(0.7); expect(near).toBeLessThan(0.72)
    page += 0.1; audio += 0.4; expect(beat.now()).toBeCloseTo(1.1, 1)
    audio = null; const before = beat.now(); page += 0.2; expect(beat.now()).toBeCloseTo(before + 0.2)
    audio = 0.05; page += 0.2; expect(beat.now()).toBeCloseTo(before + 0.4)
    beat.stop()
  })

  it('books each step once, a little ahead, and asks again about one that is not settled until it is too late', () => {
    vi.useFakeTimers()
    let page = 0
    const booked: [number, number][] = [], asked: number[] = [], beat = new Beat({ audio: () => null, page: () => page })
    beat.start(0, 0.5, (s, inSec) => { if (s === 6) { asked.push(page); return false } booked.push([s, inSec]); return true }, 4)
    for (let i = 0; i < 80; i++) { page += 0.025; vi.advanceTimersByTime(25) }
    expect(booked.map(b => b[0])).toEqual([4, 5, 7, 8])
    for (const [, inSec] of booked) { expect(inSec).toBeGreaterThanOrEqual(0); expect(inSec).toBeLessThanOrEqual(AHEAD) }
    expect(asked[0]).toBeGreaterThanOrEqual(1 - AHEAD - 1e-9); expect(asked.at(-1)!).toBeGreaterThanOrEqual(1 + LATE - 1e-9); expect(asked.at(-1)!).toBeLessThan(1 + LATE + 0.03)
    // Once stopped, time goes on and nothing more is booked.
    const n = booked.length, t = beat.now()
    beat.stop(); page += 2; vi.advanceTimersByTime(2000); beat.pump()
    expect(booked).toHaveLength(n); expect(beat.now()).toBeCloseTo(t + 2)
  })
})
