import { pictureOf, putPicture } from './buddies/painter'
import { INK } from './slideShow'

/** Side of a printed face, in dots. */
const SIDE = 256

/**
 * Prints a sum on a block's face for each block of a Maths board, as if it
 * were pressed into the paint: the grain, a light lower lip, then the ink. The
 * painter multiplies it over the block's colour. `peek` adds the value.
 */
export async function printSums(n: number, sums: readonly string[], peek: boolean, stale: () => boolean) {
  await document.fonts.load(`700 90px Fredoka`, '0123456789÷×−²³').catch(() => [])
  if (stale()) return
  sums.forEach((sum, v) => {
    if (!v) return
    const cv = document.createElement('canvas'), c = cv.getContext('2d'); cv.width = cv.height = SIDE
    if (!c) return
    const grain = pictureOf('grain'), ink = INK[Math.floor((v - 1) / n)], font = (px: number) => { c.font = `700 ${px}px Fredoka, Nunito, ui-rounded, system-ui, sans-serif` }
    c.fillStyle = '#fff'; c.fillRect(0, 0, SIDE, SIDE)
    if (grain) c.drawImage(grain, (v * 37) % 200, 0, 300, 300, 0, 0, SIDE, SIDE)
    c.textAlign = 'center'; c.textBaseline = 'middle'; font(100)
    const px = Math.min(peek ? 100 : 118, (100 * 206) / c.measureText(sum).width); font(px)
    const y = SIDE / 2 + px * 0.04 - (peek ? 34 : 0)
    c.fillStyle = 'rgba(255,255,255,.75)'; c.fillText(sum, SIDE / 2, y + 4); c.fillStyle = ink; c.fillText(sum, SIDE / 2, y)
    if (peek) { c.fillStyle = ink; c.beginPath(); c.roundRect(SIDE / 2 - 52, SIDE - 98, 104, 78, 26); c.fill(); font(66); c.fillStyle = '#fff'; c.fillText(String(v), SIDE / 2, SIDE - 55) }
    putPicture(`sum${v}`, cv)
  })
}
