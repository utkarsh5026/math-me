import { bestKey, type Board, type Level } from '../lib/pour'
import { hashSeed } from '../lib/rng'
import type { Stars } from '../lib/puzzle'

/** Pi's garden: every board is a thirsty sprout, and what it grows into follows from the board, so the same board always grows the same flower. */
export type Kind = 'daisy' | 'tulip' | 'sunflower' | 'tree' | 'bells' | 'gnome'
export interface Plant { kind: Kind; hue: number; stars: Stars; key: string }
const KIND: Record<Level, Kind> = { Learn: 'daisy', Easy: 'tulip', Medium: 'sunflower', Hard: 'tree', Trio: 'bells' }
export const HUES = 5
/** A board that can't be done never grows: the sprout turns out to be the hat of a gnome. */
export const plantFor = (b: Board, level: Level, stars: Stars, proved = false): Plant => ({ kind: proved ? 'gnome' : KIND[level], hue: hashSeed(bestKey(b)) % HUES, stars, key: bestKey(b) })

/** Who moves in once the garden has this many plants in full bloom (proposed). */
export const VISITORS = [{ at: 2, who: 'a bee' }, { at: 5, who: 'a snail' }, { at: 9, who: 'a bluebird' }, { at: 14, who: 'a frog, with a pond' }] as const
export const blooms = (g: readonly Plant[]) => g.filter(p => p.stars === 3 && p.kind !== 'gnome').length
export const nextVisitor = (g: readonly Plant[]) => VISITORS.find(v => v.at > blooms(g)) ?? null
