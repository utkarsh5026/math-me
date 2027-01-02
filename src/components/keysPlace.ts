import { H, KeysShow, W } from './keysShow'

/**
 * Where things are on the picture of the 3D Keys (keysStation.ts), apart from
 * the drawing, so the page can lay its buttons out before any model arrives.
 */

/** How tall the picture is for a width of W: the door as in the flat hall, and the panel of keys under it. */
export const TALL = 472
/** Where each key's button goes, and its middle on the picture. */
export function cells(n: number) {
  const cols = n > 4 ? 3 : 2, w = cols === 3 ? 118 : 150
  return Array.from({ length: n }, (_, i) => { const row = Math.floor(i / cols), inRow = Math.min(cols, n - row * cols), x = W / 2 + ((i % cols) - (inRow - 1) / 2) * w, y = 336 + row * 86; return { x, y, w, left: `${((x - w / 2) / W) * 100}%`, top: `${((y - 43) / TALL) * 100}%`, width: `${(w / W) * 100}%`, height: `${(86 / TALL) * 100}%` } })
}
export const lockSpots = (n: number) => KeysShow.spots(n).map(s => ({ ...s, top: `${(parseFloat(s.top) * H) / TALL}%`, height: `${(parseFloat(s.height) * H) / TALL}%` }))

