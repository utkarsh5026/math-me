import { lazy, type ComponentType } from 'react'
import { holdFor, importWithRetry, once } from './lib/pageLoad'

/**
 * Every screen except Home, each loaded on demand as its own chunk. App turns
 * this into routes; Home calls preloadPage when a finger lands on a banner, so
 * the chunk is usually in by the time the tap ends (see lib/pageLoad.ts).
 */

type Mod = { default: ComponentType }
export type Page = { Page: ComponentType; preload: () => Promise<Mod> }

function page(load: () => Promise<Mod>): Page {
  const get = once(() => importWithRetry(load))
  const Page = lazy(async () => {
    const m = await get()
    // If the loading screen has just appeared, let it stay up long enough to read as a moment, not a flicker.
    const wait = holdFor(Date.now())
    if (wait) await new Promise(r => setTimeout(r, wait))
    return m
  })
  return { Page, preload: get }
}

export const PAGES: Record<string, Page> = {
  '/today': page(() => import('./pages/Today')),
  '/c/:link': page(() => import('./pages/Challenge')),
  '/sprint': page(() => import('./pages/Sprint')),
  '/zen': page(() => import('./pages/Zen')),
  '/survival': page(() => import('./pages/Survival')),
  '/daily': page(() => import('./pages/Daily')),
  '/tricks': page(() => import('./pages/Tricks')),
  '/tricks/:id': page(() => import('./pages/TrickDetail')),
  '/review': page(() => import('./pages/Review')),
  '/compare': page(() => import('./pages/Compare')),
  '/pop': page(() => import('./pages/Pop')),
  '/gates': page(() => import('./pages/GateRunner')),
  '/beat': page(() => import('./pages/BeatTables')),
  '/checkout': page(() => import('./pages/Checkout')),
  '/shop': page(() => import('./pages/Shopkeeper')),
  '/boss': page(() => import('./pages/BossBattle')),
  '/deckrun': page(() => import('./pages/DeckRun')),
  '/target': page(() => import('./pages/Target')),
  '/memory': page(() => import('./pages/Memory')),
  '/slide': page(() => import('./pages/Slide')),
  '/glow': page(() => import('./pages/Glow')),
  '/sumtrail': page(() => import('./pages/SumTrail')),
  '/pour': page(() => import('./pages/Pour')),
  '/nim': page(() => import('./pages/Nim')),
  '/hex': page(() => import('./pages/Hex')),
  '/cut': page(() => import('./pages/Cut')),
  '/balance': page(() => import('./pages/Balance')),
  '/dots': page(() => import('./pages/Dots')),
  '/roll': page(() => import('./pages/Roll')),
  '/pancakes': page(() => import('./pages/Pancakes')),
  '/curtain': page(() => import('./pages/Curtain')),
  '/liars': page(() => import('./pages/Liars')),
  '/alibi': page(() => import('./pages/Alibi')),
  '/untangle': page(() => import('./pages/Untangle')),
  '/dominoes': page(() => import('./pages/Dominoes')),
  '/keys': page(() => import('./pages/Keys')),
  '/groups': page(() => import('./pages/Groups')),
  '/fold': page(() => import('./pages/Fold')),
  '/traffic': page(() => import('./pages/Traffic')),
  '/pattern': page(() => import('./pages/Pattern')),
  '/rule': page(() => import('./pages/Rule')),
  '/compass': page(() => import('./pages/Compass')),
  '/chime': page(() => import('./pages/Chime')),
  '/robots': page(() => import('./pages/Robots')),
  '/wrap': page(() => import('./pages/Wrap')),
  '/dollar': page(() => import('./pages/Dollar')),
  '/code': page(() => import('./pages/Code')),
  '/mines': page(() => import('./pages/Mines')),
  '/loop': page(() => import('./pages/Loop')),
  '/bridges': page(() => import('./pages/Bridges')),
  '/ladder': page(() => import('./pages/Ladder')),
  '/onelie': page(() => import('./pages/OneLie')),
  '/picheats': page(() => import('./pages/PiCheats')),
  '/hive': page(() => import('./pages/Hive')),
  '/fillin': page(() => import('./pages/Fillin')),
  '/trace': page(() => import('./pages/Trace')),
  '/wordsquare': page(() => import('./pages/WordSquare')),
  '/cipher': page(() => import('./pages/Cipher')),
  '/cryptic': page(() => import('./pages/Cryptic')),
  '/gears': page(() => import('./pages/Gears')),
  '/chaser': page(() => import('./pages/Chaser')),
  '/achoo': page(() => import('./pages/Achoo')),
  '/kitchen': page(() => import('./pages/Kitchen')),
  '/borders': page(() => import('./pages/Borders')),
  '/pastme': page(() => import('./pages/PastMe')),
  '/stats': page(() => import('./pages/Stats')),
  '/trophies': page(() => import('./pages/Trophies')),
}

/** Start fetching a screen's code ahead of the tap. Safe to call many times; a failure is left for the real load to retry. */
export function preloadPage(path: string) {
  PAGES[path]?.preload().catch(() => {})
}
