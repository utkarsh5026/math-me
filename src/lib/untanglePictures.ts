import type { Rng } from './rng'
import type { Edge, Level, Pt } from './untangle'

/**
 * Untangle pictures (docs/hooks/untangle.md, untangle-1): some boards that
 * can be done are secretly a picture. The player untangles as usual (any
 * layout with no tangles wins); on the win the dots glide into the picture,
 * it fills in, and it joins the gallery on the Untangle page.
 *
 * A picture is just a hand-made drawing with no crossings, used as the
 * board's `solution`, so a picture board is fair by construction, exactly
 * like the scattered drawings `planar()` makes. Each one fits its level's dot
 * count and line range (RULES in untangle.ts), keeps every line well clear of
 * the other dots, and is checked in untanglePictures.test.ts.
 *
 * Coordinates are on the same SIZE × SIZE board as the game. `fills` are
 * areas to colour (loops of dots, drawn behind the bands) and `details` small
 * shapes drawn on top of the fills (a door, an eye) once the dots are in place.
 */

/** Candy tones from PALETTE in src/components/ui.tsx, plus plain white and ink. */
export type PicTone = 'sun' | 'coral' | 'orange' | 'sky' | 'lilac' | 'pink' | 'mint' | 'lime' | 'white' | 'ink'

export type Detail =
  | { shape: 'circle'; x: number; y: number; r: number; tone: PicTone }
  | { shape: 'rect'; x: number; y: number; w: number; h: number; tone: PicTone }
  | { shape: 'path'; d: string; tone: PicTone }

export interface Picture {
  id: string
  name: string
  level: Level
  pts: Pt[]
  edges: Edge[]
  fills: { loop: number[]; tone: PicTone }[]
  details: Detail[]
}

export const PICTURES: readonly Picture[] = [
  // Learn: 6 dots, 7 to 9 lines
  {
    id: 'house', name: 'House', level: 'Learn',
    pts: [{ x: 260, y: 800 }, { x: 500, y: 800 }, { x: 740, y: 800 }, { x: 740, y: 480 }, { x: 260, y: 480 }, { x: 500, y: 220 }],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [0, 4], [4, 5], [3, 5]],
    fills: [{ loop: [0, 1, 2, 3, 4], tone: 'sun' }, { loop: [4, 5, 3], tone: 'coral' }],
    details: [{ shape: 'rect', x: 445, y: 610, w: 110, h: 150, tone: 'orange' }, { shape: 'rect', x: 330, y: 545, w: 90, h: 80, tone: 'sky' }, { shape: 'rect', x: 580, y: 545, w: 90, h: 80, tone: 'sky' }],
  },
  {
    id: 'fish', name: 'Fish', level: 'Learn',
    pts: [{ x: 170, y: 500 }, { x: 430, y: 290 }, { x: 650, y: 500 }, { x: 430, y: 710 }, { x: 850, y: 300 }, { x: 850, y: 700 }],
    edges: [[0, 1], [1, 2], [2, 3], [0, 3], [2, 4], [2, 5], [4, 5]],
    fills: [{ loop: [0, 1, 2, 3], tone: 'sky' }, { loop: [2, 4, 5], tone: 'orange' }],
    details: [{ shape: 'circle', x: 320, y: 460, r: 30, tone: 'white' }, { shape: 'circle', x: 326, y: 462, r: 15, tone: 'ink' }, { shape: 'circle', x: 560, y: 420, r: 22, tone: 'white' }, { shape: 'circle', x: 560, y: 580, r: 16, tone: 'white' }],
  },
  {
    id: 'rocket', name: 'Rocket', level: 'Learn',
    pts: [{ x: 500, y: 160 }, { x: 370, y: 420 }, { x: 630, y: 420 }, { x: 370, y: 720 }, { x: 630, y: 720 }, { x: 500, y: 890 }],
    edges: [[0, 1], [0, 2], [1, 2], [1, 3], [2, 4], [3, 4], [3, 5], [4, 5]],
    fills: [{ loop: [0, 1, 2], tone: 'coral' }, { loop: [1, 2, 4, 3], tone: 'lilac' }, { loop: [3, 4, 5], tone: 'sun' }],
    details: [{ shape: 'circle', x: 500, y: 560, r: 62, tone: 'sky' }],
  },
  {
    id: 'heart', name: 'Heart', level: 'Learn',
    pts: [{ x: 500, y: 340 }, { x: 310, y: 210 }, { x: 160, y: 420 }, { x: 500, y: 840 }, { x: 840, y: 420 }, { x: 690, y: 210 }],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [0, 3]],
    fills: [{ loop: [0, 1, 2, 3, 4, 5], tone: 'pink' }],
    details: [{ shape: 'circle', x: 300, y: 360, r: 34, tone: 'white' }],
  },
  {
    id: 'gem', name: 'Gem', level: 'Learn',
    pts: [{ x: 340, y: 260 }, { x: 660, y: 260 }, { x: 170, y: 430 }, { x: 500, y: 430 }, { x: 830, y: 430 }, { x: 500, y: 860 }],
    edges: [[0, 1], [0, 2], [1, 4], [2, 3], [3, 4], [0, 3], [1, 3], [2, 5], [4, 5]],
    fills: [{ loop: [2, 0, 1, 4], tone: 'sky' }, { loop: [2, 4, 5], tone: 'mint' }],
    details: [{ shape: 'circle', x: 420, y: 340, r: 18, tone: 'white' }, { shape: 'circle', x: 420, y: 600, r: 14, tone: 'white' }],
  },
  {
    id: 'boat', name: 'Boat', level: 'Learn',
    pts: [{ x: 500, y: 130 }, { x: 740, y: 540 }, { x: 500, y: 600 }, { x: 190, y: 660 }, { x: 830, y: 680 }, { x: 500, y: 850 }],
    edges: [[0, 1], [1, 2], [0, 2], [3, 2], [2, 4], [4, 5], [5, 3], [0, 3]],
    fills: [{ loop: [0, 1, 2], tone: 'white' }, { loop: [0, 2, 3], tone: 'sun' }, { loop: [3, 2, 4, 5], tone: 'coral' }],
    details: [{ shape: 'circle', x: 420, y: 750, r: 20, tone: 'white' }, { shape: 'circle', x: 580, y: 750, r: 20, tone: 'white' }],
  },
  {
    id: 'tree', name: 'Tree', level: 'Learn',
    pts: [{ x: 500, y: 130 }, { x: 320, y: 420 }, { x: 680, y: 420 }, { x: 200, y: 720 }, { x: 800, y: 720 }, { x: 500, y: 880 }],
    edges: [[0, 1], [0, 2], [1, 2], [1, 3], [2, 4], [3, 4], [3, 5], [4, 5]],
    fills: [{ loop: [0, 1, 2], tone: 'mint' }, { loop: [1, 3, 4, 2], tone: 'mint' }, { loop: [3, 5, 4], tone: 'orange' }],
    details: [{ shape: 'circle', x: 560, y: 330, r: 20, tone: 'coral' }, { shape: 'circle', x: 400, y: 580, r: 22, tone: 'sun' }, { shape: 'circle', x: 620, y: 620, r: 22, tone: 'coral' }],
  },
  // Easy: 8 dots, 11 to 14 lines
  {
    id: 'cat', name: 'Cat', level: 'Easy',
    pts: [{ x: 170, y: 580 }, { x: 290, y: 340 }, { x: 500, y: 390 }, { x: 710, y: 340 }, { x: 830, y: 580 }, { x: 500, y: 850 }, { x: 230, y: 130 }, { x: 770, y: 130 }],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [0, 5], [1, 6], [2, 6], [2, 7], [3, 7], [0, 2], [2, 4]],
    fills: [{ loop: [0, 1, 2, 3, 4, 5], tone: 'orange' }, { loop: [6, 2, 1], tone: 'pink' }, { loop: [7, 3, 2], tone: 'pink' }],
    details: [{ shape: 'circle', x: 400, y: 540, r: 28, tone: 'ink' }, { shape: 'circle', x: 600, y: 540, r: 28, tone: 'ink' }, { shape: 'path', d: 'M470 640L530 640L500 680Z', tone: 'pink' }],
  },
  {
    id: 'butterfly', name: 'Butterfly', level: 'Easy',
    pts: [{ x: 500, y: 300 }, { x: 500, y: 720 }, { x: 160, y: 170 }, { x: 160, y: 520 }, { x: 240, y: 860 }, { x: 840, y: 170 }, { x: 840, y: 520 }, { x: 760, y: 860 }],
    edges: [[0, 2], [2, 3], [3, 0], [3, 4], [4, 1], [1, 3], [0, 5], [5, 6], [6, 0], [6, 7], [7, 1], [1, 6], [0, 1]],
    fills: [{ loop: [0, 2, 3], tone: 'pink' }, { loop: [1, 3, 4], tone: 'sun' }, { loop: [0, 5, 6], tone: 'pink' }, { loop: [1, 6, 7], tone: 'sun' }],
    details: [{ shape: 'circle', x: 300, y: 330, r: 26, tone: 'white' }, { shape: 'circle', x: 700, y: 330, r: 26, tone: 'white' }, { shape: 'circle', x: 330, y: 700, r: 22, tone: 'white' }, { shape: 'circle', x: 670, y: 700, r: 22, tone: 'white' }],
  },
  {
    id: 'crown', name: 'Crown', level: 'Easy',
    pts: [{ x: 200, y: 800 }, { x: 170, y: 260 }, { x: 350, y: 520 }, { x: 500, y: 190 }, { x: 650, y: 520 }, { x: 830, y: 260 }, { x: 800, y: 800 }, { x: 500, y: 800 }],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [0, 7], [2, 4], [0, 2], [2, 7], [4, 6]],
    fills: [{ loop: [0, 1, 2, 3, 4, 5, 6, 7], tone: 'sun' }],
    details: [{ shape: 'circle', x: 500, y: 650, r: 40, tone: 'coral' }, { shape: 'circle', x: 290, y: 680, r: 28, tone: 'sky' }, { shape: 'circle', x: 710, y: 680, r: 28, tone: 'sky' }],
  },
  {
    id: 'car', name: 'Car', level: 'Easy',
    pts: [{ x: 140, y: 700 }, { x: 150, y: 480 }, { x: 330, y: 280 }, { x: 620, y: 280 }, { x: 740, y: 470 }, { x: 880, y: 560 }, { x: 870, y: 720 }, { x: 500, y: 700 }],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [0, 7], [1, 4], [4, 6], [4, 7], [1, 7]],
    fills: [{ loop: [0, 1, 4, 5, 6, 7], tone: 'coral' }, { loop: [1, 2, 3, 4], tone: 'sky' }],
    details: [{ shape: 'circle', x: 300, y: 730, r: 72, tone: 'ink' }, { shape: 'circle', x: 700, y: 730, r: 72, tone: 'ink' }, { shape: 'circle', x: 300, y: 730, r: 30, tone: 'white' }, { shape: 'circle', x: 700, y: 730, r: 30, tone: 'white' }],
  },
  {
    id: 'gift', name: 'Gift', level: 'Easy',
    pts: [{ x: 220, y: 420 }, { x: 500, y: 420 }, { x: 780, y: 420 }, { x: 780, y: 860 }, { x: 500, y: 860 }, { x: 220, y: 860 }, { x: 320, y: 190 }, { x: 680, y: 190 }],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [1, 4], [6, 1], [6, 0], [7, 1], [7, 2]],
    fills: [{ loop: [0, 1, 4, 5], tone: 'sky' }, { loop: [1, 2, 3, 4], tone: 'sky' }, { loop: [6, 1, 0], tone: 'pink' }, { loop: [7, 2, 1], tone: 'pink' }],
    details: [{ shape: 'rect', x: 220, y: 610, w: 560, h: 60, tone: 'pink' }, { shape: 'rect', x: 470, y: 420, w: 60, h: 440, tone: 'pink' }],
  },
  {
    id: 'umbrella', name: 'Umbrella', level: 'Easy',
    pts: [{ x: 120, y: 520 }, { x: 310, y: 540 }, { x: 500, y: 520 }, { x: 690, y: 540 }, { x: 880, y: 520 }, { x: 500, y: 140 }, { x: 500, y: 860 }, { x: 330, y: 840 }],
    edges: [[5, 0], [5, 4], [0, 1], [1, 2], [2, 3], [3, 4], [5, 1], [5, 2], [5, 3], [2, 6], [6, 7], [7, 1]],
    fills: [{ loop: [5, 0, 1], tone: 'coral' }, { loop: [5, 1, 2], tone: 'sun' }, { loop: [5, 2, 3], tone: 'coral' }, { loop: [5, 3, 4], tone: 'sun' }],
    details: [{ shape: 'circle', x: 500, y: 140, r: 24, tone: 'white' }],
  },
  // Hard: 11 dots, 19 to 23 lines
  {
    id: 'star', name: 'Star', level: 'Hard',
    pts: [{ x: 500, y: 520 }, { x: 500, y: 120 }, { x: 600, y: 382 }, { x: 880, y: 396 }, { x: 662, y: 573 }, { x: 735, y: 844 }, { x: 500, y: 690 }, { x: 265, y: 844 }, { x: 338, y: 573 }, { x: 120, y: 396 }, { x: 400, y: 382 }],
    edges: [[1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 1], [0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6], [0, 7], [0, 8], [0, 9], [0, 10]],
    fills: [{ loop: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], tone: 'sun' }, { loop: [0, 1, 2], tone: 'orange' }, { loop: [0, 3, 4], tone: 'orange' }, { loop: [0, 5, 6], tone: 'orange' }, { loop: [0, 7, 8], tone: 'orange' }, { loop: [0, 9, 10], tone: 'orange' }],
    details: [],
  },
  {
    id: 'turtle', name: 'Turtle', level: 'Hard',
    pts: [{ x: 500, y: 250 }, { x: 740, y: 380 }, { x: 740, y: 660 }, { x: 500, y: 790 }, { x: 260, y: 660 }, { x: 260, y: 380 }, { x: 930, y: 520 }, { x: 800, y: 170 }, { x: 800, y: 870 }, { x: 200, y: 170 }, { x: 200, y: 870 }],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [6, 1], [6, 2], [7, 0], [7, 1], [8, 3], [8, 2], [9, 0], [9, 5], [10, 3], [10, 4], [0, 4], [0, 2], [4, 2]],
    fills: [{ loop: [0, 1, 2, 3, 4, 5], tone: 'mint' }, { loop: [0, 4, 2], tone: 'lime' }, { loop: [6, 1, 2], tone: 'lime' }, { loop: [7, 0, 1], tone: 'lime' }, { loop: [8, 3, 2], tone: 'lime' }, { loop: [9, 0, 5], tone: 'lime' }, { loop: [10, 3, 4], tone: 'lime' }],
    details: [{ shape: 'circle', x: 870, y: 480, r: 18, tone: 'ink' }],
  },
  {
    id: 'castle', name: 'Castle', level: 'Hard',
    pts: [{ x: 140, y: 880 }, { x: 140, y: 240 }, { x: 330, y: 240 }, { x: 330, y: 450 }, { x: 670, y: 450 }, { x: 670, y: 240 }, { x: 860, y: 240 }, { x: 860, y: 880 }, { x: 590, y: 880 }, { x: 500, y: 640 }, { x: 410, y: 880 }],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [0, 10], [3, 9], [4, 9], [1, 3], [4, 6], [0, 9], [7, 9], [0, 3], [4, 7]],
    fills: [{ loop: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], tone: 'lilac' }],
    details: [{ shape: 'rect', x: 205, y: 320, w: 60, h: 90, tone: 'ink' }, { shape: 'rect', x: 735, y: 320, w: 60, h: 90, tone: 'ink' }, { shape: 'path', d: 'M430 880L430 720Q500 660 570 720L570 880Z', tone: 'orange' }],
  },
  {
    id: 'owl', name: 'Owl', level: 'Hard',
    pts: [{ x: 250, y: 130 }, { x: 500, y: 280 }, { x: 750, y: 130 }, { x: 810, y: 470 }, { x: 740, y: 790 }, { x: 500, y: 890 }, { x: 260, y: 790 }, { x: 190, y: 470 }, { x: 500, y: 560 }, { x: 360, y: 430 }, { x: 640, y: 430 }],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [0, 7], [3, 10], [7, 9], [8, 9], [8, 10], [1, 9], [1, 10], [1, 8], [0, 9], [2, 10], [3, 8], [7, 8], [5, 8]],
    fills: [{ loop: [0, 1, 2, 3, 4, 5, 6, 7], tone: 'orange' }, { loop: [7, 9, 8, 10, 3, 4, 5, 6], tone: 'sun' }],
    details: [{ shape: 'circle', x: 360, y: 430, r: 95, tone: 'white' }, { shape: 'circle', x: 640, y: 430, r: 95, tone: 'white' }, { shape: 'path', d: 'M460 520L540 520L500 610Z', tone: 'coral' }],
  },
  {
    id: 'whale', name: 'Whale', level: 'Hard',
    pts: [{ x: 120, y: 520 }, { x: 290, y: 330 }, { x: 560, y: 290 }, { x: 780, y: 420 }, { x: 850, y: 560 }, { x: 940, y: 370 }, { x: 930, y: 740 }, { x: 600, y: 780 }, { x: 320, y: 740 }, { x: 380, y: 120 }, { x: 270, y: 580 }],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 7], [7, 8], [0, 8], [4, 5], [5, 6], [4, 6], [1, 9], [2, 9], [0, 10], [8, 10], [1, 10], [7, 10], [3, 7], [2, 10], [2, 7]],
    fills: [{ loop: [0, 1, 2, 3, 4, 7, 8], tone: 'sky' }, { loop: [4, 5, 6], tone: 'sky' }, { loop: [9, 1, 2], tone: 'white' }],
    details: [{ shape: 'circle', x: 360, y: 470, r: 22, tone: 'ink' }],
  },
  {
    id: 'pine', name: 'Pine', level: 'Hard',
    pts: [{ x: 500, y: 90 }, { x: 330, y: 330 }, { x: 670, y: 330 }, { x: 240, y: 560 }, { x: 760, y: 560 }, { x: 140, y: 790 }, { x: 860, y: 790 }, { x: 420, y: 790 }, { x: 580, y: 790 }, { x: 500, y: 930 }, { x: 500, y: 560 }],
    edges: [[0, 1], [1, 3], [3, 5], [5, 7], [7, 9], [8, 9], [6, 8], [4, 6], [2, 4], [0, 2], [7, 8], [7, 10], [8, 10], [3, 10], [4, 10], [1, 10], [2, 10], [3, 7], [4, 8], [1, 2]],
    fills: [{ loop: [0, 1, 3, 5, 7, 8, 6, 4, 2], tone: 'mint' }, { loop: [7, 9, 8], tone: 'orange' }],
    details: [{ shape: 'circle', x: 420, y: 450, r: 24, tone: 'coral' }, { shape: 'circle', x: 600, y: 680, r: 24, tone: 'sun' }, { shape: 'circle', x: 350, y: 700, r: 22, tone: 'sky' }],
  },
]

/** About one solvable board in three is a picture. */
export const PICTURE_SHARE = 1 / 3

export const picturesFor = (level: Level) => PICTURES.filter(p => p.level === level)
export const pictureById = (id: string | null | undefined) => PICTURES.find(p => p.id === id) ?? null

/**
 * The picture for a new board on the level: one not in the gallery yet when
 * there is one, so the gallery keeps filling, otherwise any.
 */
export function pickPicture(level: Level, rng: Rng, found: ReadonlySet<string> = new Set()): Picture | null {
  const all = picturesFor(level), fresh = all.filter(p => !found.has(p.id))
  const from = fresh.length ? fresh : all
  return from[Math.floor(rng() * from.length)] ?? null
}

/** "a house", "an owl". */
export const pictureName = (p: Picture) => `${/^[aeiou]/i.test(p.name) ? 'an' : 'a'} ${p.name.toLowerCase()}`
