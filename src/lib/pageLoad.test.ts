import { describe, expect, it, vi } from 'vitest'
import { browserEnv, FACT_AT, holdFor, loaderStage, SLEEP_AT, TAP_RUN_GAP, tapStep, THINK_AT, importWithRetry, loaderHidden, loaderShown, MIN_SHOWN, once, RELOAD_GAP, RELOAD_KEY, RETRY_AFTER, type Env } from './pageLoad'

function env(now = 100_000, stored: Record<string, string> = {}) {
  const map = new Map(Object.entries(stored))
  const e = {
    wait: vi.fn(async () => {}),
    reload: vi.fn(),
    storage: { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v) } },
    now: () => now,
  } satisfies Env
  return { e, map }
}

const settled = async (p: Promise<unknown>) => {
  let done = false
  p.then(() => { done = true }, () => { done = true })
  await new Promise(r => setTimeout(r, 0))
  return done
}

describe('holdFor', () => {
  it('waits nothing when the loader never appeared', () => {
    expect(holdFor(5000, null)).toBe(0)
  })
  it('keeps a loader that just appeared up for MIN_SHOWN', () => {
    expect(holdFor(1000, 1000)).toBe(MIN_SHOWN)
    expect(holdFor(1100, 1000)).toBe(MIN_SHOWN - 100)
  })
  it('waits nothing once the loader has been up long enough', () => {
    expect(holdFor(1000 + MIN_SHOWN, 1000)).toBe(0)
    expect(holdFor(9999, 1000)).toBe(0)
  })
  it('follows loaderShown and loaderHidden, keeping the first time shown', () => {
    loaderShown(1000)
    loaderShown(1300)
    expect(holdFor(1000)).toBe(MIN_SHOWN)
    loaderHidden()
    expect(holdFor(1000)).toBe(0)
    loaderShown()
    expect(holdFor(Date.now())).toBeGreaterThan(0)
    loaderHidden()
  })
})

describe('once', () => {
  it('shares one fetch between callers', async () => {
    const load = vi.fn(async () => 'mod')
    const get = once(load)
    expect(await Promise.all([get(), get()])).toEqual(['mod', 'mod'])
    await get()
    expect(load).toHaveBeenCalledTimes(1)
  })
  it('forgets a failed fetch so the next call tries again', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue('mod')
    const get = once(load)
    await expect(get()).rejects.toThrow('offline')
    expect(await get()).toBe('mod')
    expect(load).toHaveBeenCalledTimes(2)
  })
})

describe('importWithRetry', () => {
  it('returns the module on the first try without waiting', async () => {
    const { e } = env()
    expect(await importWithRetry(async () => 'mod', e)).toBe('mod')
    expect(e.wait).not.toHaveBeenCalled()
  })
  it('retries once after RETRY_AFTER', async () => {
    const { e } = env()
    const load = vi.fn().mockRejectedValueOnce(new Error('blip')).mockResolvedValue('mod')
    expect(await importWithRetry(load, e)).toBe('mod')
    expect(e.wait).toHaveBeenCalledWith(RETRY_AFTER)
    expect(e.reload).not.toHaveBeenCalled()
  })
  it('reloads the page when both tries fail, and never settles', async () => {
    const { e, map } = env(100_000)
    const p = importWithRetry(() => Promise.reject(new Error('gone')), e)
    expect(await settled(p)).toBe(false)
    expect(e.reload).toHaveBeenCalledTimes(1)
    expect(map.get(RELOAD_KEY)).toBe('100000')
  })
  it('throws instead of reloading again within RELOAD_GAP', async () => {
    const { e } = env(100_000, { [RELOAD_KEY]: String(100_000 - RELOAD_GAP + 1) })
    await expect(importWithRetry(() => Promise.reject(new Error('gone')), e)).rejects.toThrow('gone')
    expect(e.reload).not.toHaveBeenCalled()
  })
  it('reloads again once RELOAD_GAP has passed', async () => {
    const { e } = env(100_000, { [RELOAD_KEY]: String(100_000 - RELOAD_GAP) })
    const p = importWithRetry(() => Promise.reject(new Error('gone')), e)
    expect(await settled(p)).toBe(false)
    expect(e.reload).toHaveBeenCalledTimes(1)
  })
  it('throws when there is no storage to guard against a reload loop', async () => {
    const { e } = env()
    await expect(importWithRetry(() => Promise.reject(new Error('gone')), { ...e, storage: null })).rejects.toThrow('gone')
    expect(e.reload).not.toHaveBeenCalled()
  })
})

describe('browserEnv', () => {
  it('uses timers, location.reload and sessionStorage', async () => {
    const reload = vi.fn()
    const store = { getItem: vi.fn(), setItem: vi.fn() }
    vi.stubGlobal('location', { reload })
    vi.stubGlobal('sessionStorage', store)
    vi.useFakeTimers()
    try {
      const e = browserEnv()
      expect(e.storage).toBe(store)
      e.reload()
      expect(reload).toHaveBeenCalled()
      expect(e.now()).toBe(Date.now())
      let done = false
      void e.wait(RETRY_AFTER).then(() => { done = true })
      await vi.advanceTimersByTimeAsync(RETRY_AFTER - 1)
      expect(done).toBe(false)
      await vi.advanceTimersByTimeAsync(1)
      expect(done).toBe(true)
    } finally {
      vi.useRealTimers()
      vi.unstubAllGlobals()
    }
  })
  it('has no storage where sessionStorage is blocked', () => {
    vi.stubGlobal('sessionStorage', undefined)
    Object.defineProperty(globalThis, 'sessionStorage', { get() { throw new Error('blocked') }, configurable: true })
    try {
      expect(browserEnv().storage).toBeNull()
    } finally {
      delete (globalThis as { sessionStorage?: unknown }).sessionStorage
      vi.unstubAllGlobals()
    }
  })
  it('is what importWithRetry uses by default', async () => {
    expect(await importWithRetry(async () => 'mod')).toBe('mod')
  })
})

describe('loaderStage', () => {
  it('builds the board first, then Pi thinks, then Pi dozes', () => {
    expect(loaderStage(0)).toBe('build')
    expect(loaderStage(THINK_AT - 1)).toBe('build')
    expect(loaderStage(THINK_AT)).toBe('think')
    expect(loaderStage(SLEEP_AT - 1)).toBe('think')
    expect(loaderStage(SLEEP_AT)).toBe('sleepy')
    expect(loaderStage(60_000)).toBe('sleepy')
  })
  it('shows the fact before Pi arrives, and Pi before the doze', () => {
    expect(FACT_AT).toBeLessThan(THINK_AT)
    expect(THINK_AT).toBeLessThan(SLEEP_AT)
  })
})

describe('tapStep', () => {
  it('starts at 0 for a first or lone tap', () => {
    expect(tapStep(null, 1000)).toBe(0)
    expect(tapStep({ step: 5, at: 1000 }, 1000 + TAP_RUN_GAP)).toBe(0)
  })
  it('climbs by one for each quick tap', () => {
    expect(tapStep({ step: 0, at: 1000 }, 1000 + TAP_RUN_GAP - 1)).toBe(1)
    expect(tapStep({ step: 3, at: 1000 }, 1100)).toBe(4)
  })
})
