/**
 * Loading a screen's code on demand, without the player noticing.
 *
 * Each game is its own chunk, fetched the first time it opens. Three things keep
 * that smooth:
 * - **Preload on intent.** Home starts the fetch when a finger or pointer lands
 *   on a game's banner, so by the time the tap ends the code is usually there.
 * - **No flash.** The loading screen waits SHOW_AFTER ms before it appears, so a
 *   fast load shows nothing; once it has appeared it stays at least MIN_SHOWN ms,
 *   so a slow load never flickers it on and off.
 * - **Survive a deploy.** A player with an old tab open asks for a chunk the new
 *   deploy removed. The fetch is retried once, then the page reloads (at most once
 *   in RELOAD_GAP ms, so a real outage can't loop) to pick up the new files.
 */

/** How long a load runs before the loading screen appears (ms). */
export const SHOW_AFTER = 200
/** The shortest time the loading screen stays once it has appeared (ms). */
export const MIN_SHOWN = 450
/** Wait before the one retry of a failed fetch (ms). */
export const RETRY_AFTER = 400
/** Two reloads for a missing chunk must be at least this far apart (ms). */
export const RELOAD_GAP = 10_000
export const RELOAD_KEY = 'mathme:chunk-reload'

/** Once the loader has been up this long (ms from the tap), a line about the game's math fades in. */
export const FACT_AT = 1500
/** A load this long brings Pi in, thinking (ms from the tap). */
export const THINK_AT = 3000
/** ...and this long sends Pi to sleep. */
export const SLEEP_AT = 8000

export type LoaderStage = 'build' | 'think' | 'sleepy'
/** What the loader shows after `ms` of waiting: the board building, then Pi thinking, then Pi dozing. */
export function loaderStage(ms: number): LoaderStage {
  return ms >= SLEEP_AT ? 'sleepy' : ms >= THINK_AT ? 'think' : 'build'
}

/** Taps on the loader closer together than this (ms) count as one run, so each boings higher. */
export const TAP_RUN_GAP = 600
/** The step of a tap in a run of quick taps: 0 for a lone tap, +1 for each tap within TAP_RUN_GAP of the last. */
export function tapStep(prev: { step: number; at: number } | null, now: number): number {
  return prev && now - prev.at < TAP_RUN_GAP ? prev.step + 1 : 0
}

let shownAt: number | null = null
/** The loading screen calls this when it becomes visible. */
export function loaderShown(now = Date.now()) { shownAt ??= now }
/** ...and this when it goes away. */
export function loaderHidden() { shownAt = null }

/** How long a finished load should still wait so a loader that appeared at `at` stays up MIN_SHOWN. */
export function holdFor(now: number, at: number | null = shownAt): number {
  return at === null ? 0 : Math.max(0, at + MIN_SHOWN - now)
}

/** Share one fetch between the preload and the real load; a failed fetch is forgotten so it can be tried again. */
export function once<T>(load: () => Promise<T>): () => Promise<T> {
  let p: Promise<T> | null = null
  return () => p ??= load().catch(e => { p = null; throw e })
}

export type Env = {
  wait: (ms: number) => Promise<void>
  reload: () => void
  storage: Pick<Storage, 'getItem' | 'setItem'> | null
  now: () => number
}

/** The real browser: timers, location.reload and sessionStorage (absent or blocked → null). */
export const browserEnv = (): Env => ({
  wait: ms => new Promise(r => setTimeout(r, ms)),
  reload: () => location.reload(),
  storage: (() => { try { return sessionStorage } catch { return null } })(),
  now: Date.now,
})

/**
 * Fetch a chunk, retrying once. If both tries fail, reload the page to pick up a
 * new deploy (the returned promise then never settles, so nothing renders an
 * error over the reload), unless a reload already happened in the last
 * RELOAD_GAP ms: then the error is thrown for the error screen to show.
 */
export async function importWithRetry<T>(load: () => Promise<T>, env: Env = browserEnv()): Promise<T> {
  try { return await load() } catch { /* fall through to one retry */ }
  await env.wait(RETRY_AFTER)
  try { return await load() } catch (e) {
    const last = Number(env.storage?.getItem(RELOAD_KEY) ?? 0)
    if (env.storage && env.now() - last >= RELOAD_GAP) {
      env.storage.setItem(RELOAD_KEY, String(env.now()))
      env.reload()
      return new Promise<T>(() => {})
    }
    throw e
  }
}
