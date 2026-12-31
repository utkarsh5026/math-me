import bin from './buddies.bin?url'

/**
 * Pi and Ip in 3D, fetched only when a screen asks for them: the code
 * (shows.ts and everything behind it) and one small file of models. Nothing in
 * this file pulls them in, so it is safe to import anywhere.
 */
export type Buddies = typeof import('./shows')

/** Worth trying here? Not on a browser that can't draw them, nor for somebody saving data. */
const able = () => typeof DecompressionStream !== 'undefined' && typeof WebGL2RenderingContext !== 'undefined'
  && !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData

let asked: Promise<Buddies | null> | null = null
/** Both of them, or null when they can't be shown and the still picture stays. Asking twice costs nothing. */
export function buddies(): Promise<Buddies | null> {
  return asked ??= able()
    ? Promise.all([import('./shows'), import('./painter').then(m => m.loadModels(bin, true))]).then(([m]) => (m.canDraw() ? m : null), () => { asked = null; return null })
    : Promise.resolve(null)
}

/** Once the browser has nothing better to do, or after a second and a half. Returns a way to call it off. */
export function whenIdle(fn: () => void) {
  if ('requestIdleCallback' in window) { const id = requestIdleCallback(fn, { timeout: 1500 }); return () => cancelIdleCallback(id) }
  const id = globalThis.setTimeout(fn, 400); return () => clearTimeout(id)
}
