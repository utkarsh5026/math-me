import { ball, INK, line, type Ctx } from '../components/chaserArt'

/**
 * The people of Liars, for the lab: twenty different ones, one for each name,
 * drawn on a canvas. The middle of a head is at (0, 0), a head is 40 units
 * across, and the shoulders start 17 below. A head is a ball: turning or
 * nodding moves the face round it, the hair in front a little and the hair
 * behind the other way, which is what makes it look solid.
 *
 * Who somebody is follows from their name alone. Nothing here can know who
 * lies: a halo or horns are drawn only when the caller says they're proven.
 */

/** How somebody holds themselves, in the same units as the drawing. */
export interface Pose {
  /** Off their spot. */ x: number; y: number
  /** Leaning over, in radians, round the hips. */ lean: number
  /** The head on the neck, in radians. */ tip: number
  /** Which way the head points, -1 to 1: right, and down. */ turn: number; nod: number
  /** Where the eyes look, -1 to 1. */ ex: number; ey: number
  /** Eyelids: 0 open, 1 shut. */ lid: number
  /** Eyebrows: up when above 0; `knit` draws them together. */ brow: number; knit: number
  /** The mouth: -1 sad to 1 a big smile, how far open, and how wide. */ smile: number; open: number; wide: number
  /** Puffed cheeks. */ puff: number
  /** Taller (above 0) or flatter. */ grow: number
  /** Hands: where, and 0 when out of sight below. */ lx: number; ly: number; rx: number; ry: number
  /** Arms folded, 0 to 1. */ fold: number
}
export const REST: Readonly<Pose> = { x: 0, y: 0, lean: 0, tip: 0, turn: 0, nod: 0, ex: 0, ey: 0, lid: 0, brow: 0, knit: 0, smile: 0.35, open: 0, wide: 1, puff: 0, grow: 0, lx: -19, ly: 62, rx: 19, ry: 62, fold: 0 }

type Head = 'round' | 'wide' | 'tall' | 'square' | 'pear'
type Eyes = 'round' | 'big' | 'dots' | 'lash' | 'sleepy' | 'wide' | 'oval'
type Hair = 'bob' | 'quiff' | 'bald' | 'long' | 'buns' | 'mohawk' | 'crop' | 'spikes' | 'afro' | 'plaits' | 'pony' | 'wave' | 'topknot' | 'fringe' | 'none' | 'sides'
type Wear = 'beanie' | 'band' | 'phones' | 'flowers' | 'cap' | 'scarf' | 'chef' | 'dino' | 'straw' | 'tiara' | 'none'
type Extra = 'round specs' | 'star specs' | 'moustache' | 'beard' | 'freckles' | 'bow tie' | 'none'
type Top = 'stripes' | 'hoodie' | 'collar' | 'checks' | 'dots' | 'plain' | 'polo' | 'bib' | 'suit'

export interface Person {
  /** What you'd say to point them out. */ says: string
  skin: readonly [string, string]
  head: Head; eyes: Eyes
  hair: Hair; dye: readonly [string, string]
  wear: Wear; extra: Extra
  top: Top; cloth: readonly [string, string]
}

const SKIN = {
  sky: ['#8fdcff', '#4fb4e2'], sun: ['#ffd66e', '#e5a92a'], pink: ['#ffb0cc', '#e07ba3'], lime: ['#c6f3a3', '#8ccb60'],
  orange: ['#ffbd8f', '#e48a52'], lilac: ['#d6c9ff', '#a797ea'], mint: ['#8fe8cb', '#4bbd97'], cream: ['#ffe9cf', '#e3bf94'],
} as const
const DYE = {
  ink: ['#40325f', '#2c2147'], ginger: ['#f07a3c', '#c4531c'], blonde: ['#ffe08a', '#dfb044'], white: ['#fffaf0', '#d8cde6'], teal: ['#23b3a8', '#12827b'],
  hot: ['#ff5f9e', '#cf3375'], violet: ['#8b67e8', '#6340bd'], brown: ['#8a5a44', '#64402f'], blue: ['#4a93f0', '#2b69bd'], green: ['#3fbf6b', '#248a48'], red: ['#ef5350', '#bb312f'], gold: ['#ffc83d', '#d99a00'],
} as const

const who = (says: string, skin: keyof typeof SKIN, head: Head, eyes: Eyes, hair: Hair, dye: keyof typeof DYE, wear: Wear, extra: Extra, top: Top, cloth: keyof typeof DYE): Person =>
  ({ says, skin: SKIN[skin], head, eyes, hair, dye: DYE[dye], wear, extra, top, cloth: DYE[cloth] })

/** One for each of NAMES in src/lib/liars.ts, in the same order. */
export const PEOPLE: readonly Person[] = [
  who('ginger bob and round glasses', 'sky', 'round', 'round', 'bob', 'ginger', 'none', 'round specs', 'stripes', 'hot'),
  who('red woolly hat with a bobble', 'sun', 'wide', 'big', 'crop', 'brown', 'beanie', 'none', 'hoodie', 'blue'),
  who('black fringe and a gold headband', 'orange', 'tall', 'lash', 'fringe', 'ink', 'band', 'none', 'plain', 'teal'),
  who('tall quiff and headphones', 'lime', 'round', 'oval', 'quiff', 'violet', 'phones', 'none', 'collar', 'white'),
  who('bald, with a big white moustache', 'pink', 'pear', 'dots', 'bald', 'white', 'none', 'moustache', 'suit', 'ink'),
  who('long blonde hair and a flower crown', 'lilac', 'tall', 'lash', 'long', 'blonde', 'flowers', 'none', 'plain', 'green'),
  who('bushy ginger beard', 'mint', 'square', 'dots', 'crop', 'ginger', 'none', 'beard', 'checks', 'red'),
  who('two dark buns and freckles', 'cream', 'round', 'big', 'buns', 'ink', 'none', 'freckles', 'dots', 'gold'),
  who('green mohawk', 'lilac', 'square', 'round', 'mohawk', 'green', 'none', 'none', 'stripes', 'ink'),
  who('yellow cap', 'pink', 'wide', 'wide', 'crop', 'ink', 'cap', 'none', 'polo', 'teal'),
  who('blue spiky hair', 'orange', 'round', 'oval', 'spikes', 'blue', 'none', 'none', 'hoodie', 'gold'),
  who('purple headscarf', 'sun', 'round', 'lash', 'none', 'violet', 'scarf', 'none', 'plain', 'hot'),
  who('huge round curls', 'cream', 'round', 'big', 'afro', 'brown', 'none', 'none', 'bib', 'blue'),
  who('two red plaits', 'mint', 'wide', 'round', 'plaits', 'red', 'none', 'freckles', 'collar', 'gold'),
  who('tall white chef’s hat', 'sky', 'pear', 'sleepy', 'none', 'white', 'chef', 'bow tie', 'plain', 'white'),
  who('pink side ponytail and star glasses', 'lime', 'round', 'wide', 'pony', 'hot', 'none', 'star specs', 'dots', 'violet'),
  who('teal hair over one eye', 'pink', 'tall', 'oval', 'wave', 'teal', 'none', 'none', 'checks', 'violet'),
  who('green dinosaur hood', 'sun', 'round', 'wide', 'none', 'green', 'dino', 'none', 'plain', 'green'),
  who('wide straw hat', 'mint', 'round', 'sleepy', 'sides', 'white', 'straw', 'none', 'stripes', 'red'),
  who('white topknot and a tiara', 'orange', 'pear', 'lash', 'topknot', 'white', 'tiara', 'none', 'collar', 'hot'),
]

// ---------- the ball of a head ----------
/** Where a spot on the face goes when the head turns and nods, and how much narrower it looks there. */
const on = (p: Pose, x: number, y: number) => {
  const a = Math.asin(Math.max(-0.95, Math.min(0.95, x / 21))) + p.turn * 0.62, b = Math.asin(Math.max(-0.95, Math.min(0.95, y / 21))) + p.nod * 0.3
  return { x: 21 * Math.sin(a), y: 21 * Math.sin(b), k: Math.max(0.25, Math.cos(a)) / Math.max(0.6, Math.cos(a - p.turn * 0.62)) }
}
const HEADS: Record<Head, (c: Ctx) => void> = {
  round: c => c.ellipse(0, 0, 20, 20, 0, 0, 7),
  wide: c => { c.moveTo(-21.5, 0); c.bezierCurveTo(-21.5, -13, -13, -18.5, 0, -18.5); c.bezierCurveTo(13, -18.5, 21.5, -13, 21.5, 0); c.bezierCurveTo(21.5, 12, 13, 19, 0, 19); c.bezierCurveTo(-13, 19, -21.5, 12, -21.5, 0); c.closePath() },
  tall: c => { c.moveTo(-17.5, -2); c.bezierCurveTo(-18, -16, -10, -21, 0, -21); c.bezierCurveTo(10, -21, 18, -16, 17.5, -2); c.bezierCurveTo(17, 13, 9, 21.5, 0, 21.5); c.bezierCurveTo(-9, 21.5, -17, 13, -17.5, -2); c.closePath() },
  square: c => c.roundRect(-18.5, -19, 37, 38.5, 13),
  pear: c => { c.moveTo(-16, -8); c.bezierCurveTo(-15, -17, -8, -20.5, 0, -20.5); c.bezierCurveTo(8, -20.5, 15, -17, 16, -8); c.bezierCurveTo(18, -3, 21.5, 2, 21, 7); c.bezierCurveTo(20, 16, 11, 20, 0, 20); c.bezierCurveTo(-11, 20, -20, 16, -21, 7); c.bezierCurveTo(-21.5, 2, -18, -3, -16, -8); c.closePath() },
}
const HALF: Record<Head, number> = { round: 20, wide: 21.5, tall: 17.5, square: 18.5, pear: 20 }
const fill = (c: Ctx, col: string, go: () => void) => { c.fillStyle = col; c.beginPath(); go(); c.fill() }
const edge = (c: Ctx, face: string, side: string, go: () => void, w = 2) => { fill(c, face, go); c.strokeStyle = side; c.lineWidth = w; c.lineJoin = 'round'; c.stroke() }

// ---------- hair and hats ----------
/** What is behind the head. */
function behind(c: Ctx, q: Person, p: Pose) {
  const [a, b] = q.dye, dx = -p.turn * 3.5, dy = -p.nod * 1.5
  c.save(); c.translate(dx, dy)
  if (q.wear === 'phones') line(c, 4.5, '#3a3f63', () => { c.arc(-dx * 0.6, -1, 23, Math.PI * 1.06, Math.PI * 1.94) })
  switch (q.hair) {
    case 'bob': edge(c, b, b, () => c.roundRect(-25, -20, 50, 40, [22, 22, 13, 13])); break
    case 'fringe': edge(c, b, b, () => c.roundRect(-22.5, -20, 45, 47, [20, 20, 5, 5])); break
    case 'long': edge(c, b, b, () => { c.moveTo(-20, -8); c.bezierCurveTo(-30, 12, -23, 26, -27, 42); c.lineTo(27, 42); c.bezierCurveTo(23, 26, 30, 12, 20, -8); c.closePath() }); break
    case 'buns': for (const s of [-1, 1]) { ball(c, s * 17 - dx * 0.4, -19, 9.5, 9.5, b); ball(c, s * 17 - dx * 0.4, -20, 8.5, 8.2, a); line(c, 1.4, b, () => { c.arc(s * 17 - dx * 0.4, -20, 4.5, 0.4, 4) }) } break
    case 'afro': for (let i = 0; i < 11; i++) { const g = Math.PI * (0.86 + (i / 10) * 1.28); ball(c, Math.cos(g) * 23, -5 + Math.sin(g) * 22, 10.5, 10.5, b) } ball(c, 0, -8, 25, 22, b); break
    case 'plaits': break
    case 'pony': edge(c, a, b, () => { c.moveTo(14, -16); c.bezierCurveTo(34, -30, 42, -8, 35, 12); c.bezierCurveTo(33, 18, 29, 17, 29, 11); c.bezierCurveTo(30, -4, 25, -8, 15, -7); c.closePath() }); ball(c, 18, -13, 4, 4, '#ffc83d'); break
    case 'wave': edge(c, b, b, () => { c.moveTo(-18, -10); c.bezierCurveTo(-28, 4, -24, 16, -25, 26); c.lineTo(16, 24); c.lineTo(18, -10); c.closePath() }); break
    case 'topknot': edge(c, a, b, () => c.ellipse(0, -28, 10, 9, 0, 0, 7)); line(c, 1.5, b, () => { c.moveTo(-6, -30); c.quadraticCurveTo(0, -35, 5, -29) }); break
    case 'mohawk': edge(c, a, b, () => { c.moveTo(-7, -14); for (let i = 0; i < 4; i++) { const x = -8 + i * 5.2; c.lineTo(x - 1.5, -33 - (i === 1 || i === 2 ? 4 : 0)); c.lineTo(x + 3, -24) } c.lineTo(9, -14); c.closePath() }); break
    default:
  }
  if (q.wear === 'dino') { edge(c, a, b, () => c.ellipse(0, 1, 26, 26, 0, 0, 7)); for (const [x, y, r] of [[-15, -21, -0.6], [0, -27, 0], [15, -21, 0.6]] as const) { c.save(); c.translate(x, y); c.rotate(r); edge(c, '#ffc83d', '#d99a00', () => { c.moveTo(-6, 3); c.lineTo(0, -9); c.lineTo(6, 3); c.closePath() }, 1.6); c.restore() } }
  if (q.wear === 'scarf') edge(c, b, b, () => { c.moveTo(-23, -4); c.bezierCurveTo(-26, 14, -22, 26, -18, 32); c.lineTo(18, 32); c.bezierCurveTo(22, 26, 26, 14, 23, -4); c.closePath() })
  c.restore()
}

/** What sits on the head, over the face. */
function before(c: Ctx, q: Person, p: Pose) {
  const [a, b] = q.dye, dx = p.turn * 3.4, dy = p.nod * 5.5, w = HALF[q.head]
  c.save(); c.translate(dx * 0.55, dy * 0.7)
  switch (q.hair) {
    case 'bob': edge(c, a, b, () => { c.moveTo(-23.5, 13); c.bezierCurveTo(-27, -14, -14, -24.5, 0, -24.5); c.bezierCurveTo(14, -24.5, 27, -14, 23.5, 13); c.bezierCurveTo(19, 11, 18.5, 2, 17, -5); c.bezierCurveTo(8, -7, 2, -9, -3, -14); c.bezierCurveTo(-6, -8, -12, -5, -17, -4); c.bezierCurveTo(-18, 4, -19, 11, -23.5, 13); c.closePath() }); break
    case 'fringe': edge(c, a, b, () => { c.moveTo(-21, 14); c.bezierCurveTo(-24, -14, -14, -25, 0, -25); c.bezierCurveTo(14, -25, 24, -14, 21, 14); c.lineTo(16.5, 12); c.lineTo(16, -7.5); c.quadraticCurveTo(0, -5.5, -16, -7.5); c.lineTo(-16.5, 12); c.closePath() }); break
    case 'long': edge(c, a, b, () => { c.moveTo(-20.5, 12); c.bezierCurveTo(-25, -12, -13, -25, 0, -25); c.bezierCurveTo(13, -25, 25, -12, 20.5, 12); c.bezierCurveTo(17, 2, 12, -8, 0, -16); c.bezierCurveTo(-12, -8, -17, 2, -20.5, 12); c.closePath() }); break
    case 'quiff': edge(c, a, b, () => { c.moveTo(-19, -4); c.bezierCurveTo(-24, -20, -18, -25, -14, -25); c.bezierCurveTo(-10, -38, 14, -40, 20, -29); c.bezierCurveTo(25, -22, 20, -12, 18, -5); c.bezierCurveTo(14, -14, 6, -13, -2, -14); c.bezierCurveTo(-10, -14, -15, -12, -19, -4); c.closePath() }); line(c, 1.8, b, () => { c.moveTo(-8, -23); c.bezierCurveTo(-2, -31, 9, -32, 14, -27) }); break
    case 'bald': line(c, 2, '#ffffffaa', () => { c.arc(-3, 0, 15.5, 3.75, 4.35) }); for (const s of [-1, 1]) edge(c, a, b, () => c.ellipse(s * (w - 1), 0, 3.8, 6.5, 0, 0, 7), 1.5); break
    case 'crop': edge(c, a, b, () => { c.moveTo(-w - 0.5, 0); c.bezierCurveTo(-w - 2, -18, -10, -23.5, 1, -23); c.bezierCurveTo(13, -23, w + 2, -16, w + 0.5, 0); c.bezierCurveTo(w - 4, -5, w - 5, -11, 6, -13); c.bezierCurveTo(-4, -10, -12, -13, -w + 4, -5); c.closePath() }); break
    case 'spikes': edge(c, a, b, () => { c.moveTo(-20, 0); c.lineTo(-27, -12); c.lineTo(-19, -13); c.lineTo(-21, -27); c.lineTo(-10, -21); c.lineTo(-4, -34); c.lineTo(3, -22); c.lineTo(14, -31); c.lineTo(15, -18); c.lineTo(27, -18); c.lineTo(20, 0); c.quadraticCurveTo(15, -12, 9, -8); c.lineTo(4, -14); c.lineTo(-3, -7); c.lineTo(-9, -13); c.quadraticCurveTo(-16, -10, -20, 0); c.closePath() }); break
    case 'buns': case 'topknot': edge(c, a, b, () => { c.moveTo(-w, -1); c.bezierCurveTo(-w - 2, -18, -11, -24, 0, -24); c.bezierCurveTo(11, -24, w + 2, -18, w, -1); c.bezierCurveTo(w - 4, -12, 6, -13, 0, -17); c.bezierCurveTo(-6, -13, -w + 4, -12, -w, -1); c.closePath() }); break
    case 'afro': for (const [x, y, r] of [[-17, -11, 7.5], [-9, -17, 8], [1, -19, 8.5], [11, -17, 8], [18, -11, 7.5], [-21, -2, 5.5], [21, -2, 5.5]] as const) ball(c, x, y, r, r, a); for (const [x, y] of [[-10, -19], [2, -21], [13, -17]]) line(c, 1.5, b, () => c.arc(x, y, 3.4, 0.5, 3.8)); break
    case 'plaits': edge(c, a, b, () => { c.moveTo(-22, 3); c.bezierCurveTo(-24, -16, -11, -23.5, 0, -23.5); c.bezierCurveTo(11, -23.5, 24, -16, 22, 3); c.bezierCurveTo(18, -7, 9, -10, 0, -15); c.bezierCurveTo(-9, -10, -18, -7, -22, 3); c.closePath() })
      for (const s of [-1, 1]) { const x = s * (22 + Math.max(0, s * p.turn) * -3); for (let i = 0; i < 4; i++) edge(c, a, b, () => c.ellipse(x + s * i * 0.9 - p.lean * i * 14, 7 + i * 7.2, 5 - i * 0.35, 4.6, 0, 0, 7), 1.5); const e = { x: x + s * 3.4 - p.lean * 56, y: 35 }; ball(c, e.x, e.y, 3.2, 3.2, '#22c493'); edge(c, a, b, () => { c.moveTo(e.x - 2, e.y + 2); c.lineTo(e.x + 2, e.y + 2); c.lineTo(e.x + 4 * s, e.y + 9); c.closePath() }, 1.3) } break
    case 'pony': edge(c, a, b, () => { c.moveTo(-21, 2); c.bezierCurveTo(-23, -17, -11, -23.5, 1, -23.5); c.bezierCurveTo(13, -23.5, 22, -15, 20.5, -2); c.bezierCurveTo(12, -6, 2, -11, -4, -17); c.bezierCurveTo(-8, -9, -16, -6, -21, 2); c.closePath() }); break
    case 'wave': edge(c, a, b, () => { c.moveTo(19, -2); c.bezierCurveTo(21, -18, 9, -25, -2, -24); c.bezierCurveTo(-18, -23, -24, -12, -22, 4); c.bezierCurveTo(-22, 13, -26, 17, -22, 24); c.bezierCurveTo(-13, 22, -15, 12, -11, 7); c.bezierCurveTo(-6, 0, -1, -4, 1, -13); c.bezierCurveTo(8, -12, 14, -9, 19, -2); c.closePath() }); line(c, 1.6, b, () => { c.moveTo(-3, -17); c.bezierCurveTo(-10, -10, -16, -4, -17, 8) }); break
    case 'sides': for (const s of [-1, 1]) for (const [x, y] of [[20, -2], [21.5, 4], [19, 9]]) ball(c, s * x, y, 4.6, 4.6, y === 4 ? a : b); break
    case 'mohawk': fill(c, `${a}66`, () => { c.moveTo(-18, -6); c.quadraticCurveTo(-15, -19, -6, -19); c.lineTo(6, -19); c.quadraticCurveTo(15, -19, 18, -6); c.quadraticCurveTo(0, -17, -18, -6) }); edge(c, a, b, () => { c.moveTo(-5, -12); c.lineTo(-7, -24); c.lineTo(7, -24); c.lineTo(5, -12); c.quadraticCurveTo(0, -8, -5, -12) }); break
    default:
  }
  c.translate(dx * 0.35, dy * 0.3)
  switch (q.wear) {
    case 'beanie': edge(c, '#ef5350', '#bb312f', () => { c.moveTo(-21, -7); c.bezierCurveTo(-22, -26, -10, -31, 0, -31); c.bezierCurveTo(10, -31, 22, -26, 21, -7); c.closePath() }); edge(c, '#ff8a80', '#bb312f', () => c.roundRect(-23, -13, 46, 9, 4.5)); for (let i = -2; i <= 2; i++) line(c, 1.3, '#bb312f', () => { c.moveTo(i * 8, -11); c.lineTo(i * 8, -6.5) }); edge(c, '#fffaf0', '#d8cde6', () => c.ellipse(0, -33, 7, 6.5, 0, 0, 7)); break
    case 'band': line(c, 4, '#d99a00', () => { c.moveTo(-21, -12.5); c.quadraticCurveTo(0, -17, 21, -12.5) }); line(c, 2.6, '#ffc83d', () => { c.moveTo(-21, -13); c.quadraticCurveTo(0, -17.5, 21, -13) }); ball(c, 0, -15.5, 3.2, 3.2, '#22c493'); break
    case 'phones': for (const s of [-1, 1]) edge(c, '#ff8fb8', '#d65a8a', () => c.roundRect(s * 21.5 - 4.5, -7, 9, 16, 4.5)); break
    case 'flowers': for (const [i, x] of [-18, -9.5, 0, 9.5, 18].entries()) { const y = -18.5 + (x * x) / 52, col = ['#ff8fb8', '#ffffff', '#ff6b6b', '#ffffff', '#ff8fb8'][i]; for (let k = 0; k < 5; k++) ball(c, x + Math.cos(k * 1.257) * 3.1, y + Math.sin(k * 1.257) * 3.1, 2.7, 2.7, col); ball(c, x, y, 2, 2, '#ffc83d') } break
    case 'cap': edge(c, '#ffc83d', '#d99a00', () => { c.moveTo(-22, -8); c.bezierCurveTo(-22, -26, -10, -28, 0, -28); c.bezierCurveTo(10, -28, 22, -26, 22, -8); c.closePath() }); edge(c, '#ffb01f', '#d99a00', () => { c.moveTo(-17, -9); c.quadraticCurveTo(4 + p.turn * 6, -19, 31, -7); c.quadraticCurveTo(30, -2, 24, -3); c.quadraticCurveTo(4, -9, -17, -6); c.closePath() }); ball(c, 0, -28, 2.6, 2, '#d99a00'); break
    case 'scarf': c.beginPath(); c.fillStyle = a; c.moveTo(0, -25); c.bezierCurveTo(17, -25, 25, -12, 23, 4); c.bezierCurveTo(22, 16, 14, 24, 9, 28); c.lineTo(-9, 28); c.bezierCurveTo(-14, 24, -22, 16, -23, 4); c.bezierCurveTo(-25, -12, -17, -25, 0, -25); c.ellipse(0, 1.5, 15.5, 16.5, 0, 0, Math.PI * 2, true); c.fill('evenodd'); line(c, 1.7, b, () => { c.moveTo(-16, -15); c.quadraticCurveTo(0, -24, 16, -15) }); line(c, 1.7, b, () => { c.moveTo(10, 27); c.quadraticCurveTo(0, 20, -13, 21) }); for (const [x, y] of [[-19, -4], [18, -8], [-9, -20], [7, -21], [19, 8], [-17, 11]]) ball(c, x, y, 1.6, 1.6, '#ffe08a'); break
    case 'chef': edge(c, '#ffffff', '#cfc4e4', () => { c.moveTo(-15, -14); c.bezierCurveTo(-30, -24, -20, -40, -10, -35); c.bezierCurveTo(-8, -45, 8, -45, 10, -35); c.bezierCurveTo(20, -40, 30, -24, 15, -14); c.closePath() }); edge(c, '#f4eefc', '#cfc4e4', () => c.roundRect(-18, -20.5, 36, 8.5, 3)); for (const x of [-6, 5]) line(c, 1.5, '#cfc4e4', () => { c.moveTo(x, -21); c.lineTo(x * 1.2, -30) }); break
    case 'dino': c.beginPath(); c.fillStyle = a; c.ellipse(0, 1, 25, 25, 0, 0, 7); c.ellipse(0, 3.5, 17, 16.5, 0, 0, Math.PI * 2, true); c.fill('evenodd'); for (const s of [-1, 1]) { ball(c, s * 10, -20, 4.6, 4.6, a); ball(c, s * 10, -20, 3.2, 3.2, '#fff'); ball(c, s * 10 + p.turn, -20, 1.6, 1.6, INK) } for (let i = -2; i <= 2; i++) fill(c, '#fff', () => { const x = i * 5.4, y = -12.2 + i * i * 0.75; c.moveTo(x - 2.4, y); c.lineTo(x + 2.4, y); c.lineTo(x, y + 4.6) }); break
    case 'straw': edge(c, '#f6d583', '#c79a3c', () => c.ellipse(0, -14, 32, 6.5, 0, 0, 7)); edge(c, '#ffe6a6', '#c79a3c', () => { c.moveTo(-17, -15); c.bezierCurveTo(-17, -33, -9, -35, 0, -35); c.bezierCurveTo(9, -35, 17, -33, 17, -15); c.quadraticCurveTo(0, -11, -17, -15) }); line(c, 5, '#ef5350', () => { c.moveTo(-16.5, -18); c.quadraticCurveTo(0, -14, 16.5, -18) }); break
    case 'tiara': edge(c, '#ffe08a', '#d99a00', () => { c.moveTo(-14, -14); c.lineTo(-16, -23); c.lineTo(-8, -19); c.lineTo(0, -29); c.lineTo(8, -19); c.lineTo(16, -23); c.lineTo(14, -14); c.quadraticCurveTo(0, -20, -14, -14) }, 1.6); ball(c, 0, -21, 2.4, 2.4, '#ff5f9e'); break
    default:
  }
  c.restore()
}

// ---------- the face ----------
const EYE: Record<Eyes, { r: number; h: number; at: number }> = { round: { r: 5, h: 5.2, at: 7.6 }, big: { r: 6, h: 6.4, at: 7.8 }, dots: { r: 3, h: 3.4, at: 7.4 }, lash: { r: 5, h: 5.4, at: 7.8 }, sleepy: { r: 5.4, h: 5.4, at: 7.8 }, wide: { r: 4.8, h: 5, at: 10 }, oval: { r: 4.2, h: 6, at: 7 } }

function face(c: Ctx, q: Person, p: Pose, mark: number) {
  const e = EYE[q.eyes], [skin, side] = q.skin
  // Cheeks: soft, always there, and rosier when they smile.
  for (const s of [-1, 1]) { const a = on(p, s * 12.5, 7); c.globalAlpha = 0.32 + Math.max(0, p.smile) * 0.3 + p.puff * 0.2; ball(c, a.x, a.y, (3.8 + p.puff * 2.5) * a.k, 2.9 + p.puff * 2, '#ff7fa6'); c.globalAlpha = 1 }
  if (q.extra === 'freckles') for (const [x, y] of [[-10, 4], [-13, 6], [-8.5, 7], [10, 4], [13, 6], [8.5, 7]]) { const a = on(p, x, y); ball(c, a.x, a.y, 1 * a.k, 1, side) }
  // Star glasses are thick frames with the eyes in the middle.
  if (q.extra === 'star specs') for (const s of [-1, 1]) { const a = on(p, s * e.at, -1); c.save(); c.translate(a.x, a.y); c.scale(a.k, 1); c.beginPath(); for (let i = 0; i < 10; i++) { const g = (i / 10) * Math.PI * 2 - Math.PI / 2, z = i % 2 ? 7.2 : 12.5; c.lineTo(Math.cos(g) * z, Math.sin(g) * z) } c.closePath(); c.lineJoin = 'round'; c.fillStyle = '#ffd23f'; c.strokeStyle = '#e07b00'; c.lineWidth = 1.8; c.fill(); c.stroke(); c.restore() }
  for (const s of [-1, 1]) {
    const a = on(p, s * e.at, -1), k = a.k, lid = Math.max(p.lid, q.eyes === 'sleepy' ? 0.32 : 0)
    if (lid > 0.86) line(c, 2.1, INK, () => { c.moveTo(a.x - e.r * k, a.y + 0.6); c.quadraticCurveTo(a.x, a.y + (p.smile > 0.75 ? -3.6 : 3.4), a.x + e.r * k, a.y + 0.6) })
    else if (q.eyes === 'dots') { const x = a.x + p.ex * 2.4, y = a.y + p.ey * 2.2; ball(c, x, y, e.r * k, e.h * (1 - lid), INK); ball(c, x - 0.9, y - 1.2, 1, 1 - lid * 0.7, '#fff') }
    else {
      c.save(); c.beginPath(); c.ellipse(a.x, a.y, e.r * k, e.h, 0, 0, 7); c.fillStyle = '#fff'; c.fill(); c.clip()
      const px = a.x + p.ex * e.r * 0.45 * k, py = a.y + p.ey * e.h * 0.42, pr = Math.min(e.r, e.h) * 0.68
      ball(c, px, py, pr * k, pr, INK); ball(c, px - pr * 0.3, py - pr * 0.36, pr * 0.36, pr * 0.36, '#fff')
      if (lid > 0.02) { c.fillStyle = skin; c.fillRect(a.x - 8, a.y - e.h - 1, 16, (e.h * 2 + 1) * lid + 1) }
      c.restore()
      if (lid > 0.02) line(c, 1.7, side, () => { const y = a.y - e.h + e.h * 2 * lid, w = e.r * k * Math.sqrt(Math.max(0, 1 - ((y - a.y) / e.h) ** 2)); c.moveTo(a.x - w, y); c.lineTo(a.x + w, y) })
    }
    if (q.eyes === 'lash') line(c, 1.6, INK, () => { c.moveTo(a.x + s * e.r * 0.75 * k, a.y - 3.2); c.lineTo(a.x + s * (e.r + 2) * k, a.y - 5.6); c.moveTo(a.x + s * e.r * k, a.y - 1); c.lineTo(a.x + s * (e.r + 2.8) * k, a.y - 2.2) })
    // Eyebrows only show when they have something to say.
    const say = Math.min(1, Math.abs(p.brow) + p.knit)
    if (say > 0.08) { c.globalAlpha = say; line(c, 2, q.hair === 'none' || q.dye[0] === '#fffaf0' ? INK : q.dye[1], () => { const y = a.y - e.h - 2.6 - p.brow * 2.6; c.moveTo(a.x - s * 4 * k, y + p.knit * 2.4); c.quadraticCurveTo(a.x, y - 1.6 + p.knit, a.x + s * 4 * k, y - p.knit * 0.8) }); c.globalAlpha = 1 }
  }
  // The mouth: a line that curves, or an open shape with a tongue in it.
  if (q.extra === 'beard') { const a = on(p, 0, 9); edge(c, q.dye[0], q.dye[1], () => { c.moveTo(-18.5 + a.x * 0.3, 3); c.bezierCurveTo(-22, 22, -10, 31, a.x * 0.5, 31); c.bezierCurveTo(10, 31, 22, 22, 18.5 + a.x * 0.3, 3); c.bezierCurveTo(16, 10, 9 + a.x, 9, 7 + a.x, 6); c.quadraticCurveTo(a.x, 3, a.x - 7, 6); c.bezierCurveTo(-9 + a.x, 9, -16, 10, -18.5 + a.x * 0.3, 3); c.closePath() }) }
  const m = on(p, mark === 1 ? 1.5 : 0, q.extra === 'moustache' ? 11.5 : 9.5), w = (4.6 + Math.abs(p.smile) * 2.2) * p.wide * m.k, h = p.open * 8.5
  if (p.open > 0.07) {
    const go = () => { c.moveTo(m.x - w, m.y - p.smile * 1.2); c.quadraticCurveTo(m.x, m.y - h * 0.35 + p.smile * 1.4, m.x + w, m.y - p.smile * 1.2); c.bezierCurveTo(m.x + w * 1.05, m.y + h, m.x - w * 1.05, m.y + h, m.x - w, m.y - p.smile * 1.2) }
    c.save(); fill(c, '#6b2142', go); c.clip(); ball(c, m.x, m.y + h * 0.86, w * 0.75, h * 0.42, '#ff7f9c'); c.restore(); line(c, 1.7, INK, go)
  } else line(c, 2.2, INK, () => { c.moveTo(m.x - w, m.y - p.smile * 1.6); c.quadraticCurveTo(m.x, m.y + p.smile * 4.4, m.x + w, m.y - p.smile * 1.6 - (mark === 1 ? 1.8 : 0)) })
  if (q.extra === 'moustache') { const a = on(p, 0, 7); edge(c, q.dye[0], q.dye[1], () => { c.moveTo(a.x, a.y - 1.5); c.bezierCurveTo(a.x + 6, a.y - 5, a.x + 13, a.y, a.x + 16, a.y - 3); c.bezierCurveTo(a.x + 15, a.y + 6, a.x + 5, a.y + 6, a.x, a.y + 2); c.bezierCurveTo(a.x - 5, a.y + 6, a.x - 15, a.y + 6, a.x - 16, a.y - 3); c.bezierCurveTo(a.x - 13, a.y, a.x - 6, a.y - 5, a.x, a.y - 1.5) }, 1.6) }
  if (q.extra === 'round specs') {
    const l = on(p, -8.6, -0.5), r = on(p, 8.6, -0.5)
    for (const a of [l, r]) { c.beginPath(); c.ellipse(a.x, a.y, 7.6 * a.k, 7.6, 0, 0, 7); c.strokeStyle = INK; c.lineWidth = 1.9; c.stroke() }
    line(c, 2, INK, () => { c.moveTo(l.x + 7.4 * l.k, l.y - 1); c.quadraticCurveTo((l.x + r.x) / 2, l.y - 3, r.x - 7.4 * r.k, r.y - 1) })
  }
}

// ---------- clothes and arms ----------
function body(c: Ctx, q: Person, p: Pose) {
  const [a, b] = q.cloth, shape = () => { c.moveTo(-9, 16); c.bezierCurveTo(-24, 20, -27, 30, -27, 92); c.lineTo(27, 92); c.bezierCurveTo(27, 30, 24, 20, 9, 16); c.closePath() }
  edge(c, a, b, shape); c.save(); c.beginPath(); shape(); c.clip()
  if (q.top === 'stripes') { c.fillStyle = '#ffffffd0'; for (let y = 25; y < 92; y += 11) c.fillRect(-30, y, 60, 5) }
  if (q.top === 'checks') { c.fillStyle = `${b}aa`; for (let x = -26; x < 28; x += 11) c.fillRect(x, 10, 5, 84); for (let y = 24; y < 92; y += 11) c.fillRect(-30, y, 60, 5) }
  if (q.top === 'dots') for (let i = 0; i < 42; i++) ball(c, -24 + (i % 6) * 9.5 + (Math.floor(i / 6) % 2) * 4.7, 25 + Math.floor(i / 6) * 9, 2, 2, '#ffffffcc')
  c.restore()
  // Neck, then what goes round it.
  fill(c, q.skin[1], () => c.roundRect(-7, 11, 14, 11, 5))
  if (q.top === 'collar' || q.top === 'polo') for (const s of [-1, 1]) edge(c, q.top === 'polo' ? '#fff' : b, b, () => { c.moveTo(0, 25); c.lineTo(s * 12, 16); c.lineTo(s * 13, 25); c.closePath() }, 1.4)
  else if (q.top === 'hoodie') { line(c, 5, b, () => { c.moveTo(-14, 19); c.quadraticCurveTo(0, 31, 14, 19) }); for (const s of [-1, 1]) line(c, 1.5, '#fff', () => { c.moveTo(s * 4, 26); c.lineTo(s * 5, 35) }) }
  else if (q.top === 'suit') { fill(c, '#fff', () => { c.moveTo(-9, 16); c.lineTo(9, 16); c.lineTo(0, 42) }); fill(c, '#ef5350', () => { c.moveTo(0, 23); c.lineTo(-9, 18); c.lineTo(-9, 28); c.closePath(); c.moveTo(0, 23); c.lineTo(9, 18); c.lineTo(9, 28); c.closePath() }) }
  else if (q.top === 'bib') { for (const s of [-1, 1]) line(c, 4.5, '#ffe08a', () => { c.moveTo(s * 15, 19); c.lineTo(s * 11, 36) }); edge(c, '#ffe08a', '#dfb044', () => c.roundRect(-15, 33, 30, 62, 5), 1.6) }
  else line(c, 3, b, () => { c.moveTo(-10, 17); c.quadraticCurveTo(0, 26, 10, 17) })
  if (q.extra === 'bow tie') { fill(c, '#ef5350', () => { c.moveTo(0, 23); c.lineTo(-9, 18); c.lineTo(-9, 28); c.closePath(); c.moveTo(0, 23); c.lineTo(9, 18); c.lineTo(9, 28); c.closePath() }); ball(c, 0, 23, 2.4, 2.4, '#bb312f') }
  if (p.fold > 0.02) {
    c.save(); c.globalAlpha = Math.min(1, p.fold * 1.6); c.translate(0, (1 - p.fold) * 14)
    line(c, 11, b, () => { c.moveTo(-23, 33); c.quadraticCurveTo(-14, 45, 13, 38) }); line(c, 8, a, () => { c.moveTo(-23, 33); c.quadraticCurveTo(-14, 45, 13, 38) }); line(c, 11, b, () => { c.moveTo(23, 33); c.quadraticCurveTo(14, 46, -13, 40) }); line(c, 8, a, () => { c.moveTo(23, 33); c.quadraticCurveTo(14, 46, -13, 40) })
    for (const [x, y] of [[15, 37], [-15, 39]]) edge(c, q.skin[0], q.skin[1], () => c.ellipse(x, y, 4.6, 4.2, 0, 0, 7), 1.4)
    c.restore()
  }
}
function arm(c: Ctx, q: Person, s: number, x: number, y: number) {
  if (y > 56) return
  const [a, b] = q.cloth, sx = s * 21, sy = 28, bend = s * (10 + Math.max(0, 20 - y) * 0.16), mx = (sx + x) / 2 + bend, my = Math.max((sy + y) / 2 + 9, 14)
  for (const [w, col] of [[10.5, b], [7.8, a]] as const) line(c, w, col, () => { c.moveTo(sx, sy); c.quadraticCurveTo(mx, my, x, y) })
  edge(c, q.skin[0], q.skin[1], () => c.ellipse(x, y, 5, 4.8, 0, 0, 7), 1.5)
}

/** What has been proven, and how far its halo or horns have come, 0 to 1. */
export interface Proof { mark: number; k: number }

/** Draws somebody from the shoulders up, clothes first. `hands` leaves the arms for later, so they can go over a window sill. */
export function drawPerson(c: Ctx, i: number, p: Pose, proof: Proof = { mark: -1, k: 0 }, hands = true) {
  const q = PEOPLE[i % PEOPLE.length], { mark, k } = proof
  c.save(); c.translate(p.x, p.y + 42); c.rotate(p.lean); c.scale(1 - p.grow * 0.5, 1 + p.grow); c.translate(0, -42)
  body(c, q, p)
  c.save(); c.translate(0, 17); c.rotate(p.tip); c.translate(0, -17)
  if (mark === 0) halo(c, k, true)
  behind(c, q, p)
  const w = HALF[q.head]
  if (q.wear !== 'scarf' && q.wear !== 'dino' && q.wear !== 'phones' && q.hair !== 'bob' && q.hair !== 'fringe') for (const s of [-1, 1]) edge(c, q.skin[0], q.skin[1], () => c.ellipse(s * (w - 0.5) - p.turn * 3, 1.5 - p.nod, 3.8, 4.8, 0, 0, 7), 1.6)
  edge(c, q.skin[0], q.skin[1], () => HEADS[q.head](c), 2)
  face(c, q, p, mark)
  before(c, q, p)
  if (mark === 1) horns(c, k, q)
  if (mark === 0) halo(c, k, false)
  c.restore()
  if (hands) { arm(c, q, -1, p.lx, p.ly); arm(c, q, 1, p.rx, p.ry) }
  c.restore()
}
/** Only the arms, in the same place `drawPerson` would have put them. */
export function drawArms(c: Ctx, i: number, p: Pose) {
  const q = PEOPLE[i % PEOPLE.length]
  c.save(); c.translate(p.x, p.y + 42); c.rotate(p.lean); c.scale(1 - p.grow * 0.5, 1 + p.grow); c.translate(0, -42); arm(c, q, -1, p.lx, p.ly); arm(c, q, 1, p.rx, p.ry); c.restore()
}

/** How high each hat or hairdo stands, so a halo floats clear of it. */
const HIGH = (q: Person) => (q.wear === 'chef' ? 43 : q.wear === 'beanie' ? 39 : q.hair === 'topknot' ? 37 : q.hair === 'quiff' ? 36 : q.hair === 'mohawk' ? 37 : q.hair === 'spikes' ? 33 : q.wear === 'dino' ? 34 : q.wear === 'straw' ? 35 : 27)
/** The top of somebody's hair or hat, above the middle of the head. */
export const topOf = (i: number) => HIGH(PEOPLE[i % PEOPLE.length])

/** A halo, tilted, half of it behind the hair. It sits round a tall hat rather than above it. */
function halo(c: Ctx, k: number, back: boolean) {
  if (k <= 0) return
  c.save(); c.translate(0, -25 - (1 - k) * 26); c.globalAlpha = Math.min(1, k * 1.5)
  for (const [w, col] of [[5.4, '#d99a00'], [3.4, '#ffd95e']] as const) line(c, w, col, () => c.ellipse(0, 0, 21, 6.5, -0.12, back ? Math.PI : 0, back ? Math.PI * 2 : Math.PI))
  c.restore()
}
/** Two small, round-tipped horns. Cheeky, not frightening. */
function horns(c: Ctx, k: number, q: Person) {
  if (k <= 0) return
  const y = -16 - Math.min(7, Math.max(0, HIGH(q) - 27)) * 0.35
  for (const s of [-1, 1]) { c.save(); c.translate(s * 12.5, y - 2); c.scale(s * k * 0.72, k * 0.72); edge(c, '#ff7a7a', '#cf4444', () => { c.moveTo(-5, 3); c.bezierCurveTo(-4, -6, 0, -12, 6, -14); c.bezierCurveTo(9, -14.500, 9, -11, 8, -9); c.bezierCurveTo(6.5, -5, 6, -1, 5, 4); c.closePath() }, 1.8); line(c, 1.5, '#ffd0d0', () => { c.moveTo(0, -5); c.quadraticCurveTo(2, -9, 5, -11) }); c.restore() }
}
