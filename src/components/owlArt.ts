import { ball, line, type Ctx } from './chaserArt'

/**
 * What Code's stage is drawn with: the owls, the branch, the tree with its
 * door, the barrels and whoever lives behind them. Everything is in a space
 * 360 wide; the show (owlShow.ts) scales it to the canvas.
 */

const INK = '#2a1f5c', TAU = Math.PI * 2
/** The face and the side of each dial's colour. */
export const DIAL_TONE = [['#ff8a8a', '#d64545'], ['#6fd3ff', '#2a9fd6'], ['#ffc83d', '#d99a00']]

export type Extra = 'glasses' | 'brows' | 'blush' | 'flower' | 'tuft' | 'nightcap'
export const OWLS: { name: string; col: string; side: string; extra: Extra; yes: string[]; no: string[]; again: string; pester: string; doze: string; wake: string; win: string; wave: string; caught: string }[] = [
  { name: 'Olive', col: '#a58bff', side: '#6d53d6', extra: 'glasses', yes: ['Indeed, yes.', 'Quite right.'], no: ['I’m afraid not.', 'No, dear.'], again: 'As I said before…', pester: 'Ask the others, dear.', doze: 'Mm, a little rest…', wake: 'Hm? Oh!', win: 'Well reasoned!', wave: 'Ask me, dear.', caught: 'That breaks my rule!' },
  { name: 'Hugo', col: '#6fd3ff', side: '#2a9fd6', extra: 'brows', yes: ['Yes. Fine.', 'Hmph, yes.'], no: ['No.', 'Nope. Next.'], again: 'I ALREADY said.', pester: 'Bother someone else!', doze: 'Wake me when it’s good.', wake: 'What?! I’m up.', win: 'Not bad. Not bad.', wave: 'Fine, ask me.', caught: 'Wrong! My rule says no.' },
  { name: 'Wren', col: '#22c493', side: '#138a66', extra: 'blush', yes: ['Um, yes!', 'Yes… I think so!'], no: ['Sorry, no…', 'N-no.'], again: 'I said that already…', pester: 'Maybe ask the others?', doze: 'So sleepy…', wake: 'Eep! Sorry!', win: 'We did it!', wave: 'M-me?', caught: 'Um, that breaks my rule…' },
  { name: 'Juno', col: '#ff9f43', side: '#d9761a', extra: 'flower', yes: ['Yes yes yes!', 'Totally yes!'], no: ['Nope, sorry!', 'Nuh-uh!'], again: 'Same answer, silly!', pester: 'Share the questions!', doze: 'Five more minutes…', wake: 'I’m awake!', win: 'Woohoo!', wave: 'Ooh, ask me!', caught: 'Nope! Not my rule!' },
  { name: 'Pip', col: '#ff7ac6', side: '#d14b97', extra: 'tuft', yes: ['Yes! Yes!', 'Yep yep!'], no: ['No no no!', 'Nopey!'], again: 'Again? Still the same!', pester: 'Pip is tired of you!', doze: 'Zzz… cookies…', wake: 'Wha? Pip’s up!', win: 'Pip helped!', wave: 'Pick Pip!', caught: 'No! Pip says no!' },
  { name: 'Sage', col: '#b4e05a', side: '#7ea82a', extra: 'nightcap', yes: ['Yes… yes.', 'Mm, yes.'], no: ['Mm… no.', 'Not that one.'], again: '…As before.', pester: 'Others know things too.', doze: 'Zzz…', wake: '…I was listening.', win: 'Splendid… zzz.', wave: '…Me?', caught: 'Mm, my rule says no.' },
]

export const text = (c: Ctx, s: string, x: number, y: number, px: number, col: string, align: CanvasTextAlign = 'center') => { c.font = `700 ${px}px Fredoka, Nunito, sans-serif`; c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, x, y + px * 0.05) }
export const pill = (c: Ctx, x: number, y: number, w: number, h: number, r: number, col: string) => { c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill() }

/** ✓ or ✗ as strokes, so it never depends on what a phone's font has. */
export const tick = (c: Ctx, yes: boolean, x: number, y: number, r: number, col: string) => line(c, r * 0.5, col, () => { if (yes) { c.moveTo(x - r * 0.9, y); c.lineTo(x - r * 0.2, y + r * 0.7); c.lineTo(x + r, y - r * 0.8) } else { c.moveTo(x - r * 0.75, y - r * 0.75); c.lineTo(x + r * 0.75, y + r * 0.75); c.moveTo(x + r * 0.75, y - r * 0.75); c.lineTo(x - r * 0.75, y + r * 0.75) } })

// ---------- the owls ----------

/** How each owl is built, so no two share a face. About 60 wide, feet at 0. */
interface Build { s: number; bw: number; bh: number; hw: number; hh: number; eye: number; gap: number; pupil: number; lid: number; tuft: 'point' | 'horn' | 'none' | 'floppy' | 'odd' | 'wisp'; belly: 'scale' | 'bars' | 'spots' | 'heart' | 'fluff' | 'stripe'; mask: string }
const BUILD: readonly Build[] = [
  { s: 1, bw: 14.5, bh: 15, hw: 16.5, hh: 14.5, eye: 6.6, gap: 7.2, pupil: 3.1, lid: 0.12, tuft: 'point', belly: 'scale', mask: '#efe8ff' },
  { s: 1.06, bw: 18, bh: 14.5, hw: 19, hh: 12.5, eye: 6, gap: 7.8, pupil: 2.6, lid: 0.26, tuft: 'horn', belly: 'bars', mask: '#e3f6ff' },
  { s: 0.88, bw: 15.5, bh: 13, hw: 18, hh: 15.5, eye: 8, gap: 7.6, pupil: 5, lid: 0, tuft: 'none', belly: 'spots', mask: '#d8fbec' },
  { s: 1.02, bw: 13, bh: 16, hw: 15.5, hh: 14, eye: 7, gap: 6.8, pupil: 3.6, lid: 0, tuft: 'floppy', belly: 'heart', mask: '#fff0dc' },
  { s: 0.84, bw: 14, bh: 12.5, hw: 17.5, hh: 16, eye: 8.6, gap: 8.2, pupil: 3.4, lid: 0, tuft: 'odd', belly: 'fluff', mask: '#ffe3f4' },
  { s: 1, bw: 17, bh: 14.5, hw: 17, hh: 13.5, eye: 6.4, gap: 7.2, pupil: 2.8, lid: 0.42, tuft: 'wisp', belly: 'stripe', mask: '#f3fbdc' },
]
export interface Pose {
  /** The head: moved, tipped, and turned round the neck (radians: 0 looks at you, half a turn shows the back). */
  hx: number; hy: number; tip: number; turn: number
  lx: number; ly: number; lid: number; wide: number; glad: number; cross: number; beak: number
  /** Wings folded at the sides, lifted by so much, or spread to fly (0 to 1) with the beat's angle. */
  wl: number; wr: number; fly: number; beat: number
  /** Squash (positive is flatter), puffed up, leaning. */
  sq: number; puff: number; lean: number; feet: number
}
export const STILL: Pose = { hx: 0, hy: 0, tip: 0, turn: 0, lx: 0, ly: 0, lid: 0, wide: 0, glad: 0, cross: 0, beak: 0, wl: 0, wr: 0, fly: 0, beat: 0, sq: 0, puff: 0, lean: 0, feet: 0 }
/** How tall an owl stands, for what floats over it. */
export const tall = (j: number) => (BUILD[j].bh * 1.5 + BUILD[j].hh * 1.75) * BUILD[j].s + 6

function wing(c: Ctx, side: 1 | -1, p: Pose, b: Build, col: string, dark: string) {
  const up = side < 0 ? p.wl : p.wr
  if (p.fly < 1) {
    c.save(); c.globalAlpha = 1 - p.fly; c.translate(side * (b.bw - 2.5), -b.bh * 1.45); c.rotate(-side * up * 1.9); c.scale(side, 1)
    c.fillStyle = dark; c.beginPath(); c.moveTo(-1.5, -1.5); c.bezierCurveTo(7, 1, 7.5, 13, 1, b.bh * 1.3); c.bezierCurveTo(-1.5, 12, -3.5, 6, -1.5, -1.5); c.fill()
    line(c, 0.9, col, () => { c.moveTo(2.4, 5); c.lineTo(3, 11); c.moveTo(0.4, 7); c.lineTo(0.8, 13.5) })
    c.restore()
  }
  if (p.fly > 0) {
    c.save(); c.translate(side * (b.bw - 4), -b.bh * 1.35); c.rotate(-side * p.beat); c.scale(side * (0.4 + 0.6 * p.fly), 0.4 + 0.6 * p.fly)
    c.fillStyle = dark; c.beginPath(); c.moveTo(-2, -4); c.quadraticCurveTo(14, -13, 30, -5)
    c.quadraticCurveTo(29, 1, 24, 2); c.quadraticCurveTo(23, 7, 17, 6.5); c.quadraticCurveTo(15, 11, 9, 9); c.quadraticCurveTo(4, 12, -2, 7); c.closePath(); c.fill()
    c.fillStyle = col; c.beginPath(); c.moveTo(-2, -3); c.quadraticCurveTo(12, -10, 24, -5); c.quadraticCurveTo(14, 2, -2, 3); c.closePath(); c.fill()
    c.restore()
  }
}

/** An owl standing at 0, 0. */
export function drawOwl(c: Ctx, j: number, p: Pose) {
  const b = BUILD[j], O = OWLS[j], col = O.col, dark = O.side, plump = 1 + p.puff * 0.2
  c.save(); c.scale(b.s * (1 + p.sq * 0.5) * plump, b.s * (1 - p.sq) * (1 + p.puff * 0.08)); c.rotate(p.lean)
  // Feet: they hold on when it stands and trail when it flies.
  for (const s of [-1, 1]) line(c, 2.4, '#ff9f43', () => { const x = s * 5.5, y = p.fly * 4 + (p.feet && s === Math.sign(p.feet) ? -Math.abs(p.feet) * 4 : 0); c.moveTo(x, y - 5); c.lineTo(x, y - 1); for (const q of [-3, 0, 3]) { c.moveTo(x, y - 1.5); c.lineTo(x + q, y + 0.6) } })
  c.save(); c.translate(0, -3)
  if (p.fly > 0) { wing(c, -1, p, b, col, dark); wing(c, 1, p, b, col, dark) }
  // Tail, body and belly.
  c.fillStyle = dark; c.beginPath(); c.moveTo(-6, -6); c.lineTo(-3.5, 6); c.lineTo(3.5, 6); c.lineTo(6, -6); c.fill()
  // Round, not flat: the light comes from the top left, so the far side is darker.
  ball(c, 0, -b.bh, b.bw, b.bh, dark)
  c.save(); c.beginPath(); c.ellipse(0, -b.bh, b.bw, b.bh, 0, 0, TAU); c.clip(); ball(c, -2.2, -b.bh - 1.8, b.bw, b.bh, col)
  ball(c, 0, -b.bh * 0.1, b.bw * 1.1, b.bh * 0.42, `${dark}55`); c.restore()
  ball(c, 0, -b.bh * 0.8, b.bw * 0.66, b.bh * 0.68, '#ffffff70')
  const y = -b.bh
  if (b.belly === 'scale') line(c, 1.1, dark, () => { for (const [x, d] of [[-5, 0], [0, 0], [-7.5, 5], [-2.5, 5], [2.5, 5]]) { c.moveTo(x, y + d + 1); c.quadraticCurveTo(x + 2.5, y + d + 4, x + 5, y + d + 1) } })
  else if (b.belly === 'bars') line(c, 1.5, dark, () => { for (const d of [-2, 2.5, 7]) { c.moveTo(-7, y + d); c.quadraticCurveTo(0, y + d + 2.5, 7, y + d) } })
  else if (b.belly === 'spots') for (const [x, d] of [[-4, 0], [3.5, -1], [0, 4.5], [-6, 6], [6, 5]]) ball(c, x, y + d + 1, 1.3, 1.5, dark)
  else if (b.belly === 'heart') { c.save(); c.translate(0, y + 2); c.fillStyle = dark; c.beginPath(); c.moveTo(0, 5); c.bezierCurveTo(-8, -1, -4, -6, 0, -2.5); c.bezierCurveTo(4, -6, 8, -1, 0, 5); c.fill(); c.restore() }
  else if (b.belly === 'fluff') line(c, 1.1, '#ffffff', () => { for (const [x, d] of [[-5, 1], [0, 3], [5, 1], [-3, 7], [3, 7]]) { c.moveTo(x - 1.6, y + d); c.lineTo(x, y + d + 2.4); c.lineTo(x + 1.6, y + d) } })
  else line(c, 1.3, dark, () => { for (const x of [-6, -2, 2, 6]) { c.moveTo(x, y - 2); c.lineTo(x * 0.85, y + 7) } })
  if (p.fly < 1) { wing(c, -1, p, b, col, dark); wing(c, 1, p, b, col, dark) }

  // ----- the head, on a neck that turns all the way round -----
  c.translate(p.hx, -b.bh * 1.72 + p.hy); c.rotate(p.tip)
  const hy = -b.hh * 0.72, sway = Math.sin(p.turn), front = Math.cos(p.turn)
  c.fillStyle = dark
  const tuft = (s: number, w: number, h: number, out: number) => { c.beginPath(); c.moveTo(s * b.hw * 0.95, hy - b.hh * 0.25); c.quadraticCurveTo(s * (b.hw * 0.9 + out), hy - b.hh * 0.9, s * (b.hw * 0.72 + out), hy - b.hh - h); c.quadraticCurveTo(s * (b.hw * 0.5), hy - b.hh * 1.02, s * (b.hw * 0.72 - w), hy - b.hh * 0.8); c.fill() }
  if (b.tuft === 'point') { tuft(-1, 9, 6, 0); tuft(1, 9, 6, 0) }
  else if (b.tuft === 'horn') { tuft(-1, 8, 3, 6); tuft(1, 8, 3, 6) }
  else if (b.tuft === 'odd') { tuft(-1, 7, 7, 1); tuft(1, 7, 1, 4) }
  else if (b.tuft === 'floppy') { tuft(-1, 8, -1, 5); tuft(1, 8, -1, 5) }
  else if (b.tuft === 'wisp') line(c, 2, '#ffffff', () => { for (const s of [-1, 1]) for (const k of [0, 1]) { c.moveTo(s * b.hw * 0.85, hy + 1 + k * 3); c.quadraticCurveTo(s * (b.hw + 2), hy + 2 + k * 3, s * (b.hw + 4.5), hy + 5 + k * 3.5) } })
  if (O.extra === 'tuft') { c.beginPath(); c.moveTo(-3, hy - b.hh + 2); c.quadraticCurveTo(-2, hy - b.hh - 9, 5, hy - b.hh - 7); c.quadraticCurveTo(1, hy - b.hh - 5, 3, hy - b.hh + 2); c.fill() }
  ball(c, 0, hy, b.hw, b.hh, dark)
  c.save(); c.beginPath(); c.ellipse(0, hy, b.hw, b.hh, 0, 0, TAU); c.clip(); ball(c, -2, hy - 1.7, b.hw, b.hh, col); c.restore()
  ball(c, -b.hw * 0.4, hy - b.hh * 0.62, b.hw * 0.28, b.hh * 0.14, '#ffffff66')
  if (front > 0.05) {
    c.save(); c.beginPath(); c.ellipse(0, hy, b.hw, b.hh, 0, 0, TAU); c.clip(); c.translate(sway * b.hw * 0.85, 0); c.scale(0.25 + 0.75 * front, 1)
    const e = b.eye * (1 + p.wide * 0.1), ey = hy + 0.5, lid = Math.min(1, Math.max(b.lid, p.lid) * (p.wide > 0.3 && p.lid < 0.9 ? 0 : 1))
    for (const s of [-1, 1]) ball(c, s * b.gap, ey, e + 1.8, e + 1.8, b.mask)
    for (const s of [-1, 1]) {
      const x = s * b.gap
      if (p.glad > 0.5) line(c, 1.9, INK, () => { c.moveTo(x - e * 0.62, ey + 1.5); c.quadraticCurveTo(x, ey - e * 0.75, x + e * 0.62, ey + 1.5) })
      else {
        ball(c, x, ey, e, e, '#ffffff')
        const r = b.pupil * (1 - p.wide * 0.28), room = e - r - 0.3, px = x + p.lx * room, py = ey + p.ly * room
        ball(c, px, py, r, r, INK); ball(c, px + r * 0.34, py - r * 0.38, r * 0.32, r * 0.32, '#ffffff')
        if (lid > 0.02) { c.save(); c.beginPath(); c.ellipse(x, ey, e + 0.4, e + 0.4, 0, 0, TAU); c.clip(); c.fillStyle = col; c.fillRect(x - e - 1, ey - e - 1, e * 2 + 2, (e * 2 + 1) * lid + 0.6); c.restore(); if (lid > 0.85) line(c, 1.5, INK, () => { c.moveTo(x - e * 0.6, ey + e * 0.45); c.quadraticCurveTo(x, ey + e * 0.85, x + e * 0.6, ey + e * 0.45) }); else line(c, 1.1, dark, () => { c.moveTo(x - e * 0.9, ey - e - 0.4 + (e * 2 + 1) * lid); c.lineTo(x + e * 0.9, ey - e - 0.4 + (e * 2 + 1) * lid) }) }
      }
      if (O.extra === 'glasses') line(c, 1.2, INK, () => { c.moveTo(x + e + 1.2, ey); c.arc(x, ey, e + 1.2, 0, TAU) })
      if (j === 3 && p.glad < 0.5) line(c, 1.1, INK, () => { for (const q of [0.2, 0.6]) { c.moveTo(x + s * e * Math.cos(q), ey - e * Math.sin(q)); c.lineTo(x + s * (e + 2.6) * Math.cos(q), ey - (e + 2.6) * Math.sin(q)) } })
      const br = Math.max(p.cross, O.extra === 'brows' ? 0.55 : 0)
      if (br > 0.1 && p.glad < 0.5) line(c, O.extra === 'brows' ? 3.2 : 2.2, INK, () => { c.moveTo(x + s * e, ey - e * 0.95 - br * 1.6); c.lineTo(x - s * e * 0.7, ey - e * 0.95 + br * 2.4) })
      if (j === 5) line(c, 2.6, '#ffffff', () => { c.moveTo(x - s * 3, ey - e - 0.6); c.quadraticCurveTo(x + s * 3, ey - e - 3, x + s * 7, ey - e + 1.4) })
    }
    if (O.extra === 'glasses') line(c, 1.2, INK, () => { c.moveTo(-b.gap + e + 1.2, ey - 0.6); c.lineTo(b.gap - e - 1.2, ey - 0.6) })
    if (O.extra === 'blush' || p.glad > 0.5) for (const s of [-1, 1]) ball(c, s * (b.gap + e * 0.72), ey + e * 0.95, 2.7, 1.6, '#ff7faecc')
    // The beak: two halves, so it can hoot, tut and yawn.
    const by = ey + e * 0.55, o = p.beak * 3.4
    if (o > 0.4) { c.fillStyle = '#c0392b'; c.beginPath(); c.moveTo(-2.6, by + 1); c.lineTo(2.6, by + 1); c.lineTo(0, by + 4 + o); c.fill(); c.fillStyle = '#d9761a'; c.beginPath(); c.moveTo(-2.2, by + 1.6 + o * 0.6); c.quadraticCurveTo(0, by + 6.5 + o, 2.2, by + 1.6 + o * 0.6); c.fill() }
    c.fillStyle = '#ffa53d'; c.strokeStyle = '#d9761a'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(-3.2, by); c.quadraticCurveTo(0, by - 2, 3.2, by); c.quadraticCurveTo(1.4, by + 3, 0, by + 5.4 - o * 0.4); c.quadraticCurveTo(-1.4, by + 3, -3.2, by); c.fill(); c.stroke()
    c.restore()
  }
  if (O.extra === 'nightcap') { c.fillStyle = '#7b61ff'; c.beginPath(); c.moveTo(-b.hw * 0.86, hy - b.hh * 0.45); c.quadraticCurveTo(-2, hy - b.hh * 2.1, b.hw * 1.05, hy - b.hh * 0.95); c.quadraticCurveTo(b.hw * 0.8, hy - b.hh * 0.75, b.hw * 0.86, hy - b.hh * 0.45); c.quadraticCurveTo(0, hy - b.hh * 0.95, -b.hw * 0.86, hy - b.hh * 0.45); c.fill(); line(c, 3, '#ffffff', () => { c.moveTo(-b.hw * 0.84, hy - b.hh * 0.45); c.quadraticCurveTo(0, hy - b.hh * 0.98, b.hw * 0.84, hy - b.hh * 0.45) }); ball(c, b.hw * 1.1, hy - b.hh * 0.85, 3, 3, '#ffffff') }
  if (O.extra === 'flower') { c.save(); c.translate(-b.hw * 0.68, hy - b.hh * 0.72); for (let k = 0; k < 5; k++) { c.rotate(TAU / 5); ball(c, 0, -3.2, 2.1, 3, '#ffffff') } ball(c, 0, 0, 2, 2, '#ffc83d'); c.restore() }
  c.restore(); c.restore()
}

/** An owl's shadow on the tree behind it. */
export function drawShade(c: Ctx, j: number, fly: number, beat: number, a: number) {
  const b = BUILD[j]; c.save(); c.scale(b.s, b.s); c.fillStyle = `rgba(40,14,10,${a.toFixed(3)})`; c.beginPath()
  c.ellipse(0, -b.bh - 3, b.bw, b.bh, 0, 0, TAU); c.moveTo(b.hw, -b.bh * 1.72 - b.hh); c.ellipse(0, -b.bh * 1.72 - b.hh * 0.72 - 3, b.hw, b.hh, 0, 0, TAU)
  if (fly > 0.3) for (const s of [-1, 1]) { const q = -s * beat; c.moveTo(s * 10, -26); c.ellipse(s * 24, -26 - Math.sin(-q * s) * -14, 18, 7, q, 0, TAU) }
  c.fill(); c.restore()
}

/** What hangs about an owl: a z when it sleeps, dots when it thinks, a mark when it gasps. */
export function drawAir(c: Ctx, k: 'zzz' | 'think' | 'gasp', j: number, t: number, ink: string) {
  const y = -tall(j)
  if (k === 'zzz') for (const n of [0, 1]) { const q = (t * 0.5 + n * 0.5) % 1; c.globalAlpha = Math.sin(q * Math.PI); text(c, 'z', 15 + q * 8, y - q * 16 + 6, 9 + q * 5, ink) }
  else if (k === 'think') for (const n of [0, 1, 2]) { c.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t * 6 - n * 0.7)); ball(c, 17 + n * 5, y + 8 - n * 4, 1.6 + n * 0.5, 1.6 + n * 0.5, ink) }
  else text(c, '!', 18, y + 2, 15, '#ff5a5a')
  c.globalAlpha = 1
}

// ---------- barrels ----------

/** A barrel: this wide, its window this high either way, its radius, and how far round one digit is. */
export const BAR = { w: 56, hh: 45, R: 49, step: 0.85 }
/** How far a finger goes for one digit. */
export const CELL = BAR.R * BAR.step
const SS = 3
/** The barrel's skin, unrolled: five digits, a groove between each two and a grip along both rims. */
export function barrelSkin(make: (w: number, h: number) => HTMLCanvasElement, i: number): HTMLCanvasElement {
  const cv = make(Math.ceil(BAR.w * SS), Math.ceil(CELL * 5 * SS)), c = cv.getContext('2d')!, [face, side] = DIAL_TONE[i]
  c.scale(SS, SS); c.fillStyle = face; c.fillRect(0, 0, BAR.w, CELL * 5)
  for (let d = 0; d < 5; d++) {
    const y = d * CELL
    for (const s of [0, 1]) for (let k = 0; k < 5; k++) pill(c, s ? BAR.w - 5 : 0, y + (k + 0.2) * (CELL / 5), 5, CELL / 5 - 3.4, 1.6, side)
    // Half of each groove is at the top of one digit and half at the bottom of the last, so the ends join up.
    c.fillStyle = side; c.fillRect(6, y, BAR.w - 12, 1.3); c.fillRect(6, y + CELL - 1.3, BAR.w - 12, 1.3); c.fillStyle = '#ffffff80'; c.fillRect(6, y + 1.3, BAR.w - 12, 1.2)
    text(c, `${d + 1}`, BAR.w / 2, y + CELL / 2 + 0.5, 41, INK)
  }
  return cv
}
/** The light on a barrel, painted once: dark where it turns away, a shine above the middle. */
export function barrelLight(make: (w: number, h: number) => HTMLCanvasElement): HTMLCanvasElement {
  const cv = make(BAR.w * 2, BAR.hh * 4), c = cv.getContext('2d')!, g = c.createLinearGradient(0, 0, 0, BAR.hh * 4)
  for (const [at, col] of [[0, 'rgba(30,14,50,.82)'], [0.13, 'rgba(30,14,50,.46)'], [0.3, 'rgba(30,14,50,.06)'], [0.36, 'rgba(255,255,255,.3)'], [0.42, 'rgba(255,255,255,.05)'], [0.68, 'rgba(30,14,50,.03)'], [0.86, 'rgba(30,14,50,.42)'], [1, 'rgba(30,14,50,.86)']] as const) g.addColorStop(at, col)
  c.fillStyle = g; c.fillRect(0, 0, BAR.w * 2, BAR.hh * 4); return cv
}
/** A barrel in its window, its middle at x, y. `rot` is the digit in front, counted from 0, and may be between two. */
export function drawBarrel(c: Ctx, x: number, y: number, rot: number, skin: HTMLCanvasElement, light: HTMLCanvasElement, slot: string, glow?: { col: string; a: number }) {
  const { w, hh, R } = BAR, total = CELL * 5
  if (glow && glow.a > 0.01) { c.globalAlpha = glow.a; pill(c, x - w / 2 - 7, y - hh - 7, w + 14, hh * 2 + 14, 14, glow.col); c.globalAlpha = 1 }
  pill(c, x - w / 2 - 3.5, y - hh - 3.5, w + 7, hh * 2 + 7, 11, slot)
  c.save(); c.beginPath(); c.roundRect(x - w / 2, y - hh, w, hh * 2, 8); c.clip()
  const n = 30, h = (hh * 2) / n
  for (let k = 0; k < n; k++) {
    // Each strip of the window shows the bit of skin that the barrel has turned there.
    const y0 = -hh + k * h, a0 = Math.asin(y0 / R), a1 = Math.asin(Math.min(1, (y0 + h) / R)), v = (((a0 * R + (rot + 0.5) * CELL) % total) + total) % total, len = (a1 - a0) * R
    const near = 0.93 + 0.07 * Math.cos((a0 + a1) / 2), sw = w * near
    const cut = Math.min(len, total - v)
    c.drawImage(skin, 0, v * SS, w * SS, cut * SS, x - sw / 2, y + y0, sw, h * (cut / len) + 0.5)
    if (cut < len - 0.001) c.drawImage(skin, 0, 0, w * SS, (len - cut) * SS, x - sw / 2, y + y0 + h * (cut / len), sw, h * (1 - cut / len) + 0.5)
  }
  c.drawImage(light, x - w / 2, y - hh, w, hh * 2); c.restore()
  // Which way it turns.
  for (const s of [-1, 1]) line(c, 2.4, '#ffffffe6', () => { const q = y + s * (hh - 3.5); c.moveTo(x - 5.5, q - s * 3); c.lineTo(x, q); c.lineTo(x + 5.5, q - s * 3) })
}
/** ▲ ■ ● as shapes, drawn on a small plate so every dial has its sign. */
export function sign(c: Ctx, i: number, x: number, y: number) {
  ball(c, x, y, 9, 9, '#fff8e8'); c.fillStyle = DIAL_TONE[i][1]
  c.beginPath(); if (i === 0) { c.moveTo(x, y - 5.6); c.lineTo(x + 5.6, y + 4.2); c.lineTo(x - 5.6, y + 4.2) } else if (i === 1) c.roundRect(x - 4.4, y - 4.4, 8.8, 8.8, 1.5); else c.arc(x, y, 5.2, 0, TAU)
  c.closePath(); c.fill()
}

// ---------- the wood ----------

export interface Paint { sky: [string, string]; far: string; mid: string; ground: string; bark: string; barkLit: string; barkDark: string; leaf: string; leaf2: string; ink: string; tag: string; tagInk: string; dark: boolean }
/** A green wood by day and a mossy one in the evening, never a dark blue. */
export const paintOf = (dark: boolean): Paint => dark
  ? { sky: ['#26382c', '#56704a'], far: '#33503a', mid: '#2b4431', ground: '#223628', bark: '#8a5a44', barkLit: '#ab7657', barkDark: '#5c3a30', leaf: '#7aa352', leaf2: '#5c8542', ink: '#fff1dc', tag: '#f3dcb4', tagInk: '#4a2f22', dark }
  : { sky: ['#e9f8d8', '#c5ebc0'], far: '#a9dca6', mid: '#8ccc90', ground: '#6fb878', bark: '#a86f4a', barkLit: '#cb9468', barkDark: '#7a4c33', leaf: '#7cc25a', leaf2: '#5da948', ink: INK, tag: '#fff6e2', tagInk: '#4a2f22', dark }
export const leaf = (c: Ctx, x: number, y: number, r: number, a: number, col: string, vein: string) => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(r * 0.5, -r * 0.55, r, 0); c.quadraticCurveTo(r * 0.5, r * 0.55, 0, 0); c.fill(); line(c, 0.9, vein, () => { c.moveTo(r * 0.15, 0); c.lineTo(r * 0.8, 0) }); c.restore() }
export const feather = (c: Ctx, x: number, y: number, r: number, a: number, col: string) => { c.save(); c.translate(x, y); c.rotate(a); ball(c, 0, 0, r, r * 0.36, col); line(c, 0.8, '#ffffffb0', () => { c.moveTo(-r * 1.25, 0); c.lineTo(r * 0.7, 0) }); c.restore() }

/** How far each layer is painted past the picture, so the camera has room to move. */
export const SPARE = 26
/** The wood a long way behind the tree. Painted once, SPARE wider all round. */
export function paintFar(c: Ctx, P: Paint, W: number, H: number) {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, P.sky[0]); g.addColorStop(1, P.sky[1]); c.fillStyle = g; c.fillRect(-SPARE, -SPARE, W + SPARE * 2, H + SPARE * 2)
  for (const [x, w] of [[-12, 15], [22, 18], [58, 11], [120, 13], [240, 12], [304, 13], [340, 20], [374, 12]] as const) { c.fillStyle = P.far; c.fillRect(x - w / 2, -SPARE, w, H + SPARE * 2); c.fillStyle = '#ffffff1c'; c.fillRect(x - w / 2, -SPARE, w * 0.3, H + SPARE * 2) }
  c.fillStyle = P.mid; c.beginPath(); c.moveTo(-SPARE, H + SPARE); for (let x = -SPARE; x <= W + SPARE; x += 6) c.lineTo(x, H - 62 + Math.sin(x * 0.03 + 1) * 9); c.lineTo(W + SPARE, H + SPARE); c.fill()
}
/** Leaves overhead and the ground between, nearer than the wood and behind the tree. */
export function paintMid(c: Ctx, P: Paint, W: number, H: number) {
  for (let k = -1; k < 10; k++) ball(c, k * 46 - 4, 14 + ((k + 3) % 3) * 9, 40, 30, P.mid)
  for (let k = -1; k < 8; k++) ball(c, k * 58 + 12, 2 + ((k + 2) % 2) * 6, 34, 22, P.dark ? '#36543c' : '#9fd8a0')
  c.fillStyle = P.ground; c.beginPath(); c.moveTo(-SPARE, H + SPARE); for (let x = -SPARE; x <= W + SPARE; x += 6) c.lineTo(x, H - 38 + Math.sin(x * 0.02) * 11); c.lineTo(W + SPARE, H + SPARE); c.fill()
  for (const x of [-10, 18, 40, 322, 344, 372]) line(c, 2.4, P.leaf2, () => { for (const a of [-0.6, -0.2, 0.2, 0.6]) { c.moveTo(x, H + 4); c.quadraticCurveTo(x + a * 10, H - 22, x + a * 30, H - 34 + Math.abs(a) * 12) } })
}
/** The trunk the door is in: round, so it turns away from the light at both sides. `thick` is 0 for a flat one, 1 for round, more for rounder. */
export function paintTrunk(c: Ctx, P: Paint, H: number, thick = 1) {
  const F = H + SPARE, body = () => { c.beginPath(); c.moveTo(66, 92); c.bezierCurveTo(48, 170, 44, 250, 6, F); c.lineTo(354, F); c.bezierCurveTo(316, 250, 312, 170, 294, 92); c.quadraticCurveTo(180, 74, 66, 92) }
  c.fillStyle = '#00000022'; c.beginPath(); c.ellipse(190, H - 14, 190, 16, 0, 0, TAU); c.fill()
  body(); c.fillStyle = P.bark; c.fill(); c.save(); c.clip()
  // Bark that runs round it: the lines crowd together towards the sides.
  for (let k = -7; k <= 7; k++) { const round = Math.min(1, thick), x = 180 + Math.sin((k / 7.6) * 1.5) * 122 * round + k * 16 * (1 - round); line(c, 2.2, P.barkDark, () => { c.moveTo(x, 80 + (Math.abs(k * 5) % 3) * 22); c.bezierCurveTo(x + k, 170, x + k * 2, 250, x + k * 5, F) }) }
  const g = c.createLinearGradient(40, 0, 320, 0)
  for (const [at, col] of [[0, '#20100899'], [0.16, '#20100844'], [0.34, '#fff0d833'], [0.5, '#fff0d80d'], [0.74, '#20100833'], [1, '#201008b3']] as const) g.addColorStop(at, col)
  c.fillStyle = g; for (let left = thick; left > 0.01; left--) { c.globalAlpha = Math.min(1, left); c.fillRect(0, 60, 360, F) } c.restore()
}
/** Big leaves and grass right in front of you, at the corners only, where they cover nothing. */
export function paintNear(c: Ctx, P: Paint, W: number, H: number) {
  const a = P.dark ? '#16241b' : '#3f8f4c', b = P.dark ? '#1d3024' : '#4fa65a'
  for (const s of [-1, 1]) {
    const X = (x: number) => (s < 0 ? x : W - x)
    for (const [x, y, r, q] of [[-20, -14, 62, 0.35], [-22, 4, 50, 0.95], [6, -22, 46, 0.1]] as const) leaf(c, X(x), y, r, s < 0 ? q : Math.PI - q, s * x < 0 ? a : b, P.dark ? '#2a4332' : '#6cc078')
    line(c, 5, b, () => { for (const [x, tip, h] of [[-14, -4, 40], [-6, 14, 30], [2, 26, 18]] as const) { c.moveTo(X(x), H + SPARE); c.quadraticCurveTo(X(x), H - h * 0.4, X(tip), H - h) } })
  }
}
/** A toadstool at the tree's foot. `up` is how far it has jumped, `sq` how squashed it is. */
export function drawToadstool(c: Ctx, x: number, y: number, up: number, sq: number) {
  c.save(); c.translate(x, y - up); c.scale(1 + sq * 0.6, 1 - sq)
  c.fillStyle = '#fff3e0'; c.fillRect(-3, -8, 6, 14); c.fillStyle = '#ff7d6b'; c.beginPath(); c.ellipse(0, -8, 11, 8, 0, Math.PI, 0); c.fill(); ball(c, -4, -12, 1.8, 1.6, '#ffffff'); ball(c, 4, -11, 1.5, 1.3, '#ffffff'); c.restore()
}
/** Sunlight falling through the leaves. */
export function drawBeams(c: Ctx, t: number, H: number, light = 1) {
  for (const [x, w, a] of [[26, 34, 0], [306, 46, 2]] as const) { c.globalAlpha = (0.2 + 0.08 * Math.sin(t * 0.7 + a)) * light; c.fillStyle = '#fffbe0'; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + w * 0.5, 0); c.lineTo(x + w + 14, H); c.lineTo(x - 26, H); c.fill() }
  c.globalAlpha = 1
}
/** Specks in the air: pollen by day, fireflies in the evening. */
export function drawMotes(c: Ctx, t: number, dark: boolean) {
  for (let k = 0; k < 9; k++) {
    const x = (k * 83 + Math.sin(t * 0.4 + k * 2) * 22 + 20) % 360, y = 40 + ((k * 57) % 270) + Math.sin(t * 0.6 + k * 1.3) * 14, a = 0.5 + 0.5 * Math.sin(t * (dark ? 2.2 : 1.1) + k * 2.4)
    if (dark) { c.globalAlpha = a * 0.28; ball(c, x, y, 7, 7, '#ffe27a') }
    c.globalAlpha = a * (dark ? 1 : 0.75); ball(c, x, y, dark ? 1.9 : 1.6, dark ? 1.9 : 1.6, dark ? '#fff3b0' : '#ffffff')
  }
  c.globalAlpha = 1
}

/** The branch: thick in the middle, bent as `at` says, with leaves that swing a little behind it. */
export function drawBranch(c: Ctx, P: Paint, at: (x: number) => number, t: number) {
  const thick = (x: number) => 5 + 8 * Math.exp(-(((x - 180) / 120) ** 2)), x0 = 8, x1 = 352, step = 8
  const edge = (s: number, from: number, to: number) => { for (let x = from; s > 0 ? x <= to : x >= to; x += step * s) c.lineTo(x, at(x) + (s > 0 ? -thick(x) * 0.5 : thick(x) * 0.62) + 5) }
  for (const [x, a, q] of [[12, 3.4, 0.2], [10, 2.5, 0.5], [70, 1.9, 0.4], [350, -0.2, 0.1], [350, 0.8, 0.5], [292, 1.2, 0.3]] as const) for (const k of [-0.42, 0, 0.42]) leaf(c, x, at(x) + 6, 17 - Math.abs(k) * 7, a + k * 1.5 + Math.sin(t * 1.4 + q * 9) * 0.07 + (at(x) - at(Math.max(0, x - 30))) * 0.02, k ? P.leaf : P.leaf2, P.leaf2)
  c.fillStyle = P.bark; c.beginPath(); c.moveTo(x0, at(x0)); edge(1, x0, x1); edge(-1, x1, x0); c.closePath(); c.fill()
  line(c, 3, P.barkDark, () => { for (let x = x0 + 6; x <= x1 - 8; x += step) c[x === x0 + 6 ? 'moveTo' : 'lineTo'](x, at(x) + 4 + thick(x) * 0.58) })
  line(c, 2.6, P.barkLit, () => { for (let x = x0 + 6; x <= x1 - 8; x += step) c[x === x0 + 6 ? 'moveTo' : 'lineTo'](x, at(x) + 7 - thick(x) * 0.42) })
  line(c, 1.5, P.barkDark, () => { for (const x of [40, 96, 170, 232, 300]) { c.moveTo(x, at(x) + 6); c.lineTo(x + 15, at(x + 15) + 6.6) } })
}

// ---------- the door ----------

/** Where the middles of the three barrels are, the top of the door, the ring you pull, and where an owl stands on it. */
export const LOCK = { xs: [97, 163, 229], y: 250, top: 163, ring: [285, 250], perch: [285, 232] } as const
export const DOOR = { x: 50, y: 168, w: 260, h: 176 }
const BRASS = { face: '#f5b042', lit: '#ffd98a', side: '#bd7420', deep: '#8a4f17' }
const arch = (c: Ctx, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.moveTo(x, y + h); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + w * 0.24, y); c.lineTo(x + w * 0.76, y); c.quadraticCurveTo(x + w, y, x + w, y + r); c.lineTo(x + w, y + h); c.closePath() }

function cog(c: Ctx, x: number, y: number, r: number, a: number) {
  c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = BRASS.deep
  for (let k = 0; k < 8; k++) { c.rotate(TAU / 8); c.fillRect(-2.6, -r - 3.5, 5.2, 6) }
  ball(c, 0, 0, r, r, BRASS.deep); ball(c, 0, 0, r - 2.5, r - 2.5, BRASS.side); ball(c, 0, -r * 0.55, 2, 2, BRASS.lit); ball(c, 0, 0, 3, 3, BRASS.deep); c.restore()
}
/**
 * The door, shut: planks, iron, a plate for the barrels, cogs that turn with
 * them, a slot at the bottom that somebody may look out of (`peek`, 0 to 1),
 * and a ring to pull.
 */
export function drawDoor(c: Ctx, dark: boolean, pull: number, hit: number, turn: readonly number[], peek: number, t: number, lean = 0, thick = 1) {
  const { x, y, w, h } = DOOR
  c.fillStyle = '#8d3f2f'; arch(c, x, y, w, h, 40); c.fill(); c.save(); c.clip(); c.fillStyle = dark ? '#c25a44' : '#e0705a'; c.fillRect(x, y, w, h)
  line(c, 2, '#8d3f2f', () => { for (let k = 1; k < 6; k++) { c.moveTo(x + (k * w) / 6, y); c.lineTo(x + (k * w) / 6, y + h) } }); c.fillStyle = '#ffffff24'; for (let k = 0; k < 6; k++) c.fillRect(x + (k * w) / 6 + 2, y, 3, h)
  c.restore()
  for (const q of [214, 318]) { pill(c, x - 4, q - 6, 26, 13, 5, '#5d4a63'); pill(c, x - 4, q - 7, 26, 11, 5, '#8d7f96') }
  // The slot, with two eyes that never say whose they are.
  pill(c, 139, 316, 48, 15, 7, '#8d3f2f'); pill(c, 141, 317, 44, 12, 6, '#2b1520')
  if (peek > 0.02) { c.save(); c.beginPath(); c.roundRect(141, 317, 44, 12, 6); c.clip(); const look = Math.sin(t * 2.6) * 2.4, shut = Math.sin(t * 3.1) > 0.94; for (const s of [-1, 1]) { const ey = 323 + (1 - peek) * 12; if (shut) line(c, 1.6, '#ffffff', () => { c.moveTo(163 + s * 8 - 4, ey); c.lineTo(163 + s * 8 + 4, ey) }); else { ball(c, 163 + s * 8, ey, 5, 5, '#ffffff'); ball(c, 163 + s * 8 + look, ey, 2.7, 2.7, INK) } } c.restore() }
  for (const [k, cx] of [130, 196].entries()) cog(c, cx, 306, 12, (k ? 1 : -1) * (turn[k] + turn[k + 1]) * 0.8)
  // The plate stands out from the wood: its shadow, its edge, which shows more on the side you look from, and its face.
  if (thick > 0) pill(c, 58 + 6 * thick, 196 + 6 * thick, 212, 119, 20, '#3a141433'); if (thick > 0) for (const k of [1, 0.8, 0.6, 0.4, 0.2]) pill(c, 58 - lean * 4 * k * thick, 188 + 6 * k * thick, 210, 118, 20, k === 1 ? BRASS.deep : BRASS.side)
  pill(c, 58, 188, 210, 118, 20, BRASS.face); pill(c, 72, 192, 150, 4, 2, BRASS.lit); pill(c, 62, 206, 3.5, 74, 2, '#ffffff55')
  const [rx, ry] = LOCK.ring
  c.save(); c.translate(rx + 5, ry - 5); c.rotate(pull * -1.5 + hit); line(c, 7, '#3a141433', () => c.arc(0, 15, 13, 0, TAU)); c.restore()
  c.save(); c.translate(rx, ry - 12); ball(c, 0, 1, 9, 9, '#5d4a63'); ball(c, 0, -1, 8, 8, '#c9bfd2'); c.rotate(pull * -1.5 + hit); line(c, 7, '#5d4a63', () => c.arc(0, 15, 13, 0, TAU)); line(c, 4, '#ded6e6', () => c.arc(0, 14.4, 13, 0, TAU)); c.restore()
}

/**
 * The doorway: a frame in the bark, and once the door has moved, the room
 * behind it. The room is really behind: its back wall is smaller and slides
 * the other way as the camera moves (`lean`), with walls joining the two.
 * With no `thick` it is a flat picture of a room.
 */
export function drawDoorway(c: Ctx, P: Paint, open: boolean, t: number, glow: number, lean: number, thick = 1) {
  const { x, y, w, h } = DOOR
  c.fillStyle = '#20100855'; arch(c, x - 13, y - 12, w + 28, h + 24, 50); c.fill(); c.fillStyle = P.barkDark; arch(c, x - 9, y - 7, w + 18, h + 20, 46); c.fill(); c.fillStyle = P.barkLit; arch(c, x - 8, y - 7, w + 14, h + 20, 45); c.fill()
  // The cut edge of the bark, seen from inside the frame.
  if (thick > 0) { c.fillStyle = P.barkDark; arch(c, x - 3 + lean * 1.5 * thick, y - 3, w + 6, h + 20, 42); c.fill() }
  if (!open) return
  c.save(); arch(c, x, y, w, h, 40); c.clip(); c.fillStyle = '#b8612c'; c.fillRect(x, y, w, h)
  const s = lean * 9 * thick, side = 24 * thick; c.fillStyle = '#d67f3c'; c.beginPath(); c.moveTo(x, H1); c.lineTo(x + side + 2 + s, H1 - 34 * thick); c.lineTo(x + w - side - 2 + s, H1 - 34 * thick); c.lineTo(x + w, H1); c.fill()
  c.translate(s, 0); c.save(); arch(c, x + side, y + 18 * thick, w - side * 2, H1 - 34 * thick - y - 18 * thick, 30); c.fillStyle = '#ffb35c'; c.fill(); c.clip()
  if (glow > 0) { c.fillStyle = '#fff1b8'; c.globalAlpha = 0.5 * glow; for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU + t * 0.45; c.beginPath(); c.moveTo(180, 262); c.lineTo(180 + Math.cos(a - 0.15) * 260, 262 + Math.sin(a - 0.15) * 260); c.lineTo(180 + Math.cos(a + 0.15) * 260, 262 + Math.sin(a + 0.15) * 260); c.fill() } c.globalAlpha = 1 }
  // The farther back the wall is, the smaller everything on it.
  const back = Math.min(1, (w - side * 2) / (w - 48)); c.translate(180, 262); c.scale(back, back); c.translate(-180, -262)
  ball(c, 180, 262, 84, 70, '#ffd27a'); ball(c, 180, 268, 62, 52, '#ffe9ae')
  for (const [bx, bh, col] of [[84, 34, '#ff6b6b'], [94, 40, '#7b61ff'], [105, 30, '#22c493'], [114, 37, '#ffffff'], [240, 38, '#6fd3ff'], [251, 31, '#ff8fb8'], [261, 36, '#7b61ff']] as const) { pill(c, bx + 2, 240 - bh, 9, bh, 2, '#8a3f1c55'); pill(c, bx, 238 - bh, 9, bh, 2, col); pill(c, bx + 1.2, 240 - bh, 2, bh - 5, 1, '#ffffff66') }
  pill(c, 78, 241, 52, 6, 2, '#8a4f2c'); pill(c, 78, 238, 52, 5, 2, '#c08152'); pill(c, 234, 241, 46, 6, 2, '#8a4f2c'); pill(c, 234, 238, 46, 5, 2, '#c08152')
  c.restore(); c.restore()
}
const H1 = 336
/** The nest, in front of whoever is in it. */
export function drawNest(c: Ctx) {
  ball(c, 182, 326, 72, 12, '#7a351844'); ball(c, 180, 314, 66, 22, '#8a5a34'); ball(c, 180, 309, 66, 21, '#c98a4b'); ball(c, 180, 303, 52, 11, '#8a5a34')
}
/** Its front edge, over whoever is in it. */
export function drawNestEdge(c: Ctx) {
  c.save(); c.beginPath(); c.rect(100, 304, 160, 40); c.clip(); ball(c, 180, 309, 66, 21, '#c98a4b'); c.restore()
  line(c, 3, '#8a5a34', () => { for (let k = -5; k <= 5; k++) { c.moveTo(180 + k * 11 - 12, 312 + (k % 2) * 3); c.quadraticCurveTo(180 + k * 11, 320, 180 + k * 11 + 14, 310 - (k % 2) * 3) } })
  line(c, 2, '#e3ae74', () => { for (let k = -4; k <= 4; k++) { c.moveTo(180 + k * 12 - 8, 309 - (k % 2) * 2); c.quadraticCurveTo(180 + k * 12, 315, 180 + k * 12 + 9, 307 + (k % 2) * 2) } })
}
/** The code on three coloured plates over the doorway, so it can still be read once the door has swung away. `pop` is each plate's size. */
export function drawCode(c: Ctx, value: readonly number[], pop: (i: number) => number) {
  value.forEach((v, i) => { const s = pop(i); if (s <= 0) return; c.save(); c.translate(146 + i * 34, 151); c.scale(s, s); ball(c, 3, 5, 14.5, 14.5, '#280e0a40'); ball(c, 0, 2.5, 14.5, 14.5, DIAL_TONE[i][1]); ball(c, 0, 0, 14.5, 14.5, DIAL_TONE[i][0]); ball(c, -5, -7, 5, 3, '#ffffff80'); text(c, `${v}`, 0, 0, 20, INK); c.restore() })
}

// ---------- who lives there ----------

export const GUESTS = ['a newly hatched owl', 'a hedgehog', 'a mouse with a candle', 'a squirrel', 'a tree frog'] as const
/** Whoever lives behind the door, standing at 0, 0 and about 45 tall. `glad` from 0 to 1. */
export function drawGuest(c: Ctx, who: number, t: number, glad: number) {
  const f = Math.sin(t * 16) * glad
  const arms = (x: number, y: number, col: string, rx = 8, ry = 4) => { for (const s of [-1, 1]) { c.save(); c.translate(s * x, y); c.rotate(-s * (0.4 + f * 0.7 + glad * 0.6)); ball(c, s * 5, 2, rx, ry, col); c.restore() } }
  const face = (gap: number, y: number, r: number, white: boolean) => {
    for (const s of [-1, 1]) {
      const x = s * gap
      if (white) ball(c, x, y, r * 1.45, r * 1.45, '#ffffff')
      if (glad > 0.6) line(c, 1.8, INK, () => { c.moveTo(x - r * 0.9, y + r * 0.4); c.quadraticCurveTo(x, y - r, x + r * 0.9, y + r * 0.4) }); else { ball(c, x, y, r, r, INK); ball(c, x + r * 0.35, y - r * 0.4, r * 0.34, r * 0.34, '#ffffff') }
      ball(c, s * (gap + r * 1.25), y + r * 1.4, 2.8, 1.7, '#ff7faebb')
    }
  }
  const smile = (y: number) => { if (glad > 0.3) { c.fillStyle = '#b8344a'; c.beginPath(); c.arc(0, y, 3.4, 0, Math.PI); c.fill() } else line(c, 1.4, INK, () => { c.moveTo(-2.6, y); c.quadraticCurveTo(0, y + 2.2, 2.6, y) }) }
  if (who === 0) {
    arms(15, -10, '#e6d3f5'); ball(c, 0, -8, 17, 16, '#f7ecff'); ball(c, 0, -3, 10, 9, '#ffffff'); ball(c, 0, -22, 16, 14, '#f7ecff'); face(6.6, -21, 4.7, true)
    c.fillStyle = '#ffa53d'; c.beginPath(); c.moveTo(-2.8, -18); c.lineTo(2.8, -18); c.lineTo(0, -13 - glad); c.fill()
    // Half its egg for a hat.
    c.fillStyle = '#fff6e2'; c.beginPath(); c.moveTo(-14, -30); c.bezierCurveTo(-13, -46, 13, -46, 14, -30); c.lineTo(9, -34); c.lineTo(5, -29); c.lineTo(0, -34); c.lineTo(-5, -29); c.lineTo(-9, -34); c.closePath(); c.fill(); ball(c, 4, -39, 1.7, 1.7, '#c9b8ff'); ball(c, -5, -37, 1.4, 1.4, '#c9b8ff')
  } else if (who === 1) {
    c.fillStyle = '#7a5244'; c.beginPath(); for (let k = 0; k <= 26; k++) { const a = Math.PI * (0.92 + (k / 26) * 1.16), r = k % 2 ? 27 : 20; c.lineTo(Math.cos(a) * r, -14 + Math.sin(a) * r) } c.lineTo(18, 4); c.lineTo(-18, 4); c.fill()
    c.fillStyle = '#a3705c'; c.beginPath(); for (let k = 0; k <= 18; k++) { const a = Math.PI * (1 + k / 18), r = k % 2 ? 20 : 15; c.lineTo(Math.cos(a) * r, -16 + Math.sin(a) * r) } c.fill()
    arms(13, -6, '#f2cfae', 6, 3.4); ball(c, 0, -10, 15, 15, '#ffe2c2'); for (const s of [-1, 1]) ball(c, s * 12, -23, 4, 4, '#f2cfae'); face(6.2, -14, 3.2, false); ball(c, 0, -9, 3.2, 2.6, INK); smile(-5)
    pill(c, -13, -1, 26, 6, 3, '#ff6b6b'); pill(c, 5, 1, 6, 12, 2.5, '#ff6b6b')
  } else if (who === 2) {
    line(c, 2.6, '#ff9fb4', () => { c.moveTo(12, 0); c.quadraticCurveTo(32, 2, 28, -14 + f * 3) })
    for (const s of [-1, 1]) { ball(c, s * 14, -34, 10, 10, '#a9a4bd'); ball(c, s * 14, -33, 6.4, 6.4, '#ffb7c8') }
    ball(c, 0, -7, 15, 14, '#b9b4cc'); ball(c, 0, -3, 9, 9, '#f1eff7'); ball(c, 0, -22, 15, 13, '#b9b4cc'); face(6, -23, 3.4, false); ball(c, 0, -17, 2.4, 1.9, '#ff7f9c'); smile(-14)
    for (const s of [-1, 1]) line(c, 0.9, '#7d7896', () => { c.moveTo(s * 7, -16); c.lineTo(s * 17, -18); c.moveTo(s * 7, -14.5); c.lineTo(s * 17, -13) })
    // A candle, held up.
    const y = -12 - glad * 5; pill(c, 15, y - 11, 6, 14, 2, '#fff6e2'); c.globalAlpha = 0.35; ball(c, 18, y - 16, 9, 9, '#ffd76a'); c.globalAlpha = 1; ball(c, 18, y - 15 - Math.sin(t * 9) * 0.6, 2.6, 4.4, '#ff9f43'); ball(c, 18, y - 14, 1.4, 2.4, '#fff1a8'); ball(c, 16, y, 5, 3.6, '#a9a4bd'); ball(c, -14, -8 - glad * 6 + f * 2, 5, 3.6, '#a9a4bd')
  } else if (who === 3) {
    c.save(); c.rotate(f * 0.05); line(c, 15, '#c9642b', () => { c.moveTo(12, 0); c.bezierCurveTo(38, 0, 34, -30, 22, -36); c.bezierCurveTo(16, -39, 14, -31, 20, -30) }); line(c, 6, '#ffb27a', () => { c.moveTo(16, -2); c.bezierCurveTo(33, -4, 30, -26, 22, -33) }); c.restore()
    for (const s of [-1, 1]) { c.fillStyle = '#e07a3a'; c.beginPath(); c.moveTo(s * 5, -32); c.quadraticCurveTo(s * 10, -46, s * 14, -45); c.quadraticCurveTo(s * 15, -34, s * 13, -28); c.fill() }
    ball(c, 0, -7, 14, 15, '#e07a3a'); ball(c, 0, -4, 8.5, 11, '#ffe6cf'); ball(c, 0, -23, 14.5, 12.5, '#e07a3a'); ball(c, 0, -18, 9, 6.5, '#ffe6cf'); face(6, -25, 3.5, false); ball(c, 0, -20, 2.2, 1.7, INK); pill(c, -2, -17, 4, 3.6, 1, '#ffffff')
    // Its best acorn.
    const y = -6 - glad * 6 + f; ball(c, 0, y + 2, 5.6, 7, '#b8743a'); ball(c, -1.8, y + 1, 1.6, 3, '#e0a566'); c.fillStyle = '#6d4426'; c.beginPath(); c.ellipse(0, y - 2, 6.6, 4.4, 0, Math.PI, 0); c.fill(); for (const s of [-1, 1]) ball(c, s * 7, y + 2, 3.8, 3.2, '#c9642b')
  } else {
    arms(14, -8, '#5bbf6a', 8, 3); for (const s of [-1, 1]) { ball(c, s * 13, 1, 9, 5, '#4aa85a'); ball(c, s * 8.6, -31, 7.4, 7.4, '#6fd37c') }
    ball(c, 0, -8, 17, 13, '#6fd37c'); ball(c, 0, -4, 11, 9, '#e6f9c9'); ball(c, 0, -20, 18, 12, '#6fd37c'); face(8.6, -31, 3.7, true)
    line(c, 1.7, '#2f7a40', () => { c.moveTo(-10, -18); c.quadraticCurveTo(0, -11 + glad * 2, 10, -18) })
    c.fillStyle = '#7b61ff'; c.beginPath(); c.moveTo(0, -7); c.lineTo(-8, -11.5); c.lineTo(-8, -2.5); c.closePath(); c.moveTo(0, -7); c.lineTo(8, -11.5); c.lineTo(8, -2.5); c.closePath(); c.fill(); ball(c, 0, -7, 2.4, 2.4, '#c9b8ff')
  }
}
