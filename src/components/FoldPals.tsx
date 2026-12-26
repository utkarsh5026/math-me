import type { ReactNode } from 'react'
import type { Part, Side } from '../lib/fold'

/**
 * Fold's box pals: six little box animals drawn in code. Each has a face, and
 * something on top, two sides, a back and feet; on Hard one paw holds a treat. Every part
 * has a flat drawing (the sticker on the paper) and a pop-up that springs out
 * of the side it's stuck to once the box is folded. Squares are 100 across
 * with 0, 0 in the middle; a pop-up grows up from 0, 0.
 */

export type PalId = 'cat' | 'frog' | 'bunny' | 'robot' | 'monster' | 'chick'
export type PalLook = { id: PalId; name: string; skin: string; edge: string; light: string; words: Record<Part, string>; voice: number }
export const PALS: readonly PalLook[] = [
  { id: 'cat', name: 'Marmalade', skin: '#ffa76b', edge: '#d6702e', light: '#ffd9ba', voice: 0, words: { top: 'ears', side: 'paw', back: 'tail', feet: 'feet', hold: 'balloon' } },
  { id: 'frog', name: 'Lily', skin: '#a5e673', edge: '#6bb33a', light: '#ddf8c2', voice: 1, words: { top: 'crown', side: 'hand', back: 'backpack', feet: 'flippers', hold: 'flag' } },
  { id: 'bunny', name: 'Biscuit', skin: '#ff9cc0', edge: '#d65a8a', light: '#ffd9e7', voice: 2, words: { top: 'ears', side: 'paw', back: 'fluffy tail', feet: 'feet', hold: 'carrot' } },
  { id: 'robot', name: 'Bolt', skin: '#7ad6ff', edge: '#2a9fd6', light: '#d3f2ff', voice: 3, words: { top: 'antenna', side: 'arm', back: 'wind-up key', feet: 'wheels', hold: 'flag' } },
  { id: 'monster', name: 'Grumble', skin: '#b9a4ff', edge: '#7f66dd', light: '#e4dbff', voice: 4, words: { top: 'horns', side: 'claw', back: 'spiky tail', feet: 'big feet', hold: 'lolly' } },
  { id: 'chick', name: 'Pip-Pip', skin: '#ffd457', edge: '#d99a00', light: '#fff0b8', voice: 5, words: { top: 'feathers', side: 'wing', back: 'tail', feet: 'feet', hold: 'balloon' } },
]

export type PalMood = 'sleep' | 'awake' | 'happy' | 'dizzy' | 'wow'
export const ink = '#2a1f5c'
const white = '#fff', gold = '#ffc83d', red = '#ff6b6b'
const line = (d: string, c = ink, w = 5) => <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />

function Eye({ x, y, r, mood, look, blink, one, pen = ink }: { pen?: string; x: number; y: number; r: number; mood: PalMood; look: readonly [number, number]; blink: number; one?: boolean }) {
  if (mood === 'sleep') return line(`M${x - r * .8} ${y}q${r * .8} ${r * .7} ${r * 1.6} 0`, pen)
  if (mood === 'happy') return line(`M${x - r * .85} ${y + r * .35}q${r * .85} ${-r * 1.3} ${r * 1.7} 0`, pen, 6)
  if (mood === 'dizzy') return <>
    <circle cx={x} cy={y} r={r} fill={white} stroke={ink} strokeWidth={3} />
    <path d={`M${x} ${y}c${r * .3} ${-r * .3} ${r * .55} ${r * .1} ${r * .2} ${r * .4}s${-r * .85} 0 ${-r * .6} ${-r * .6}s${r * 1.1} ${-r * .3} ${r * 1.1} ${r * .3}`} fill="none" stroke={ink} strokeWidth={3} strokeLinecap="round" />
  </>
  const R = mood === 'wow' ? r * 1.15 : r, h = Math.max(.08, 1 - blink)
  return (
    <g transform={`translate(${x} ${y}) scale(1 ${h})`}>
      <circle r={R} fill={white} stroke={ink} strokeWidth={3} />
      <circle cx={look[0] * R * .38} cy={look[1] * R * .38} r={R * (one ? .5 : .55)} fill={ink} />
      <circle cx={look[0] * R * .38 + R * .18} cy={look[1] * R * .38 - R * .2} r={R * .18} fill={white} />
    </g>
  )
}

/** A pal's face, printed on the front of the box. Asleep until the box is folded right. */
export function PalFace({ pal, mood, look = [0, 0], blink = 0 }: { pal: PalLook; mood: PalMood; look?: readonly [number, number]; blink?: number }) {
  const eye = (x: number, y: number, r: number, one?: boolean) => <Eye x={x} y={y} r={r} mood={mood} look={look} blink={blink} one={one} pen={pal.id === 'robot' ? '#8ff0ff' : ink} />
  const open = mood === 'happy' || mood === 'wow'
  const mouth = (y: number, w = 11) => mood === 'dizzy' ? line(`M${-w} ${y + 3}q${w / 2} -7 ${w} 0t${w} 0`)
    : open ? <path d={`M${-w} ${y}h${2 * w}q${-w * .2} ${w * 1.35} ${-w} ${w * 1.35}t${-w} ${-w * 1.35}z`} fill="#8a2b57" stroke={ink} strokeWidth={3.5} strokeLinejoin="round" />
      : mood === 'sleep' ? <ellipse cx={0} cy={y + 3} rx={4} ry={3.2} fill={ink} /> : line(`M${-w * .8} ${y}q${w * .8} ${w * .8} ${w * 1.6} 0`)
  const cheeks = (x: number, y: number) => <g fill="#ff5f87" opacity={mood === 'dizzy' ? .2 : .42}><ellipse cx={-x} cy={y} rx={7} ry={4.6} /><ellipse cx={x} cy={y} rx={7} ry={4.6} /></g>
  switch (pal.id) {
    case 'cat': return <>
      <path d="M-9 -47l9 17 9-17z" fill={pal.edge} opacity={.55} />
      <ellipse cy={15} rx={21} ry={14} fill={pal.light} />
      {eye(-20, -7, 11)}{eye(20, -7, 11)}{cheeks(33, 11)}
      <path d="M-5 6h10l-5 6z" fill="#e8628f" stroke={ink} strokeWidth={2.5} strokeLinejoin="round" />
      {mouth(16, 9)}{line('M-30 17l-13-3M-30 23l-13 3M30 17l13-3M30 23l13 3', ink, 2.5)}
    </>
    case 'frog': return <>
      <ellipse cy={20} rx={35} ry={19} fill={pal.light} />
      {eye(-20, -15, 14)}{eye(20, -15, 14)}{cheeks(33, 9)}
      <circle cx={-4} cy={3} r={1.8} fill={ink} /><circle cx={4} cy={3} r={1.8} fill={ink} />{mouth(14, 17)}
    </>
    case 'bunny': return <>
      <ellipse cy={18} rx={18} ry={14} fill={pal.light} />
      {eye(-18, -7, 10.5)}{eye(18, -7, 10.5)}{cheeks(31, 11)}
      <ellipse cy={8} rx={4.5} ry={3.4} fill="#c23f72" />{mouth(15, 9)}
      {!open && <path d="M-5 19h10v8q-5 3-10 0zM0 19v9" fill={white} stroke={ink} strokeWidth={2.4} />}
    </>
    case 'robot': return <>
      <rect x={-37} y={-27} width={74} height={56} rx={14} fill="#26305e" />
      {eye(-17, -7, 10)}{eye(17, -7, 10)}
      {mood === 'dizzy' ? line('M-13 17l6-5 6 5 6-5 6 5', '#8ff0ff', 4) : open ? <rect x={-14} y={9} width={28} height={12} rx={6} fill="#8ff0ff" /> : line('M-11 15h22', '#8ff0ff', 5)}
      {[[-41, -40], [41, -40], [-41, 40], [41, 40]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r={3} fill={pal.edge} />)}
    </>
    case 'monster': return <>
      <g fill={pal.edge} opacity={.45}><circle cx={-33} cy={-32} r={6} /><circle cx={-22} cy={-38} r={3.5} /><circle cx={36} cy={33} r={6} /></g>
      {eye(0, -10, 19, true)}{cheeks(33, 10)}
      {mood === 'dizzy' ? mouth(20, 15) : <><path d="M-21 15h42q-3 17-21 17t-21-17z" fill="#8a2b57" stroke={ink} strokeWidth={3.5} strokeLinejoin="round" /><path d="M-15 16l5 8 5-8zM5 16l5 8 5-8z" fill={white} /></>}
    </>
    case 'chick': return <>
      {eye(-20, -6, 11)}{eye(20, -6, 11)}{cheeks(33, 11)}
      <g stroke={ink} strokeWidth={3} strokeLinejoin="round">
        <path d="M-12 11Q0 1 12 11L0 17z" fill="#ff9a3d" />{open ? <path d="M-9 14L0 30 9 14 0 18z" fill="#e8628f" /> : <path d="M-9 14l9 9 9-9-9 4z" fill="#e07a1e" />}
      </g>
    </>
  }
}

/* ---- Pop-ups: they grow up from 0, 0 ---- */

/** `tip` is drawn at the end of the bit and always hangs upright. */
type Bit = { dx: number; draw: ReactNode; tip?: ReactNode }
const O = { stroke: ink, strokeWidth: 3.5, strokeLinejoin: 'round', strokeLinecap: 'round' } as const
const foot = (c: string, toes = true) => <g {...O}><path d="M-13 4v-10q0-12 13-12t13 12v10z" fill={c} />{toes && <path d="M-4-17v6M4-17v6" fill="none" strokeWidth={2.5} />}</g>

/** The treat in a pal's paw on Hard, held at 0, 0. */
function treat(what: string): ReactNode {
  if (what === 'balloon') return <g {...O}><path d="M0 0q5-10 0-20" fill="none" strokeWidth={3} /><path d="M0-20q-20-10-20-28a20 21 0 0 1 40 0q0 18-20 28z" fill={red} /><path d="M-10-52q2-8 9-9" fill="none" stroke={white} strokeWidth={4} /></g>
  if (what === 'flag') return <g {...O}><path d="M0 8v-62" fill="none" strokeWidth={5} /><path d="M2-54q12-7 20 0t18 0v26q-10 7-18 0t-20 0z" fill={gold} /></g>
  if (what === 'carrot') return <g {...O}><path d="M0-40l-9-13M0-40v-17M0-40l9-13" fill="none" stroke="#3fa34d" strokeWidth={6} /><path d="M-11-38q11-7 22 0L2 6q-2 4-4 0z" fill="#ff8a3d" /><path d="M-6-26h6M0-14h5" fill="none" strokeWidth={2.5} /></g>
  return <g {...O}><path d="M0 8v-36" fill="none" strokeWidth={5} /><circle cy={-42} r={17} fill="#ff8fb8" /><path d="M0-42c4-5 9 1 5 6s-14 3-14-6 10-13 17-8" fill="none" stroke={white} strokeWidth={4} /></g>
}

/** What springs out of a side: one or two bits, `dx` along the square from its middle. */
export function popBits(pal: PalLook, part: Part): Bit[] {
  const two = (d: number, l: ReactNode, r = l): Bit[] => [{ dx: -d, draw: l }, { dx: d, draw: r }]
  const one = (draw: ReactNode): Bit[] => [{ dx: 0, draw }]
  const { skin, edge, light } = pal
  if (part === 'hold') return [{ ...popBits(pal, 'side')[0], tip: treat(pal.words.hold) }]
  if (part === 'feet') {
    if (pal.id === 'robot') return two(26, <g {...O}><circle cy={-8} r={13} fill="#3d4678" /><circle cy={-8} r={5} fill={light} /></g>)
    if (pal.id === 'frog') return two(24, <g {...O}><path d="M-8 4v-8l-9-15 9 5 8-8 8 8 9-5-9 15v8z" fill={skin} /></g>)
    if (pal.id === 'chick') return two(20, <g {...O}><path d="M0 4v-14M0-10l-11-9M0-10v-12M0-10l11-9" fill="none" stroke="#e07a1e" strokeWidth={6} /></g>)
    if (pal.id === 'monster') return two(25, <g {...O}><path d="M-17 4v-10q0-14 17-14t17 14v10z" fill={skin} /><path d="M-11-17l3-9 5 7zM-3-20l4-9 4 9zM5-18l6-7 2 10z" fill={white} strokeWidth={2.5} /></g>)
    return two(24, foot(pal.id === 'bunny' ? light : skin))
  }
  if (part === 'side') {
    if (pal.id === 'robot') return one(<g {...O}><rect x={-6} y={-30} width={12} height={34} rx={5} fill="#aab4dd" /><path d="M-13-46q0 16 13 16t13-16l-8 5v5h-10v-5z" fill={red} /></g>)
    if (pal.id === 'chick') return one(<g {...O}><path d="M-14 4Q-24-20-12-36 0-48 12-36 24-20 14 4z" fill={light} /><path d="M-9-24q4 6 9 0t9 0M-7-11q4 5 7 0t7 0" fill="none" stroke={edge} strokeWidth={3} /></g>)
    if (pal.id === 'monster') return one(<g {...O}><path d="M-11 4v-24q0-11 11-11t11 11v24z" fill={skin} /><path d="M-11-24l-3-14 9 7zM-4-30l4-13 4 13zM11-24l3-14-9 7z" fill={white} strokeWidth={2.5} /></g>)
    if (pal.id === 'frog') return one(<g {...O}><path d="M-6 4v-26M6 4v-26" stroke="none" /><path d="M-7 4v-24h14v24z" fill={skin} /><circle cx={-10} cy={-27} r={6.5} fill={light} /><circle cy={-33} r={6.5} fill={light} /><circle cx={10} cy={-27} r={6.5} fill={light} /></g>)
    return one(<g {...O}><path d="M-11 4v-25q0-13 11-13t11 13v25z" fill={skin} /><path d="M-11-19q0-15 11-15t11 15q-11 7-22 0z" fill={light} /><path d="M-3.5-33v6M3.5-33v6" fill="none" strokeWidth={2.5} /></g>)
  }
  if (part === 'back') {
    switch (pal.id) {
      case 'cat': return one(<g fill="none" strokeLinecap="round"><path d="M0 4C2-24 30-22 24-46S0-56 2-68" stroke={ink} strokeWidth={20} /><path d="M0 4C2-24 30-22 24-46S0-56 2-68" stroke={skin} strokeWidth={13} /><path d="M7-59Q1-62 2-68" stroke={light} strokeWidth={13} /></g>)
      case 'frog': return one(<g {...O}><rect x={-22} y={-34} width={44} height={38} rx={11} fill={red} /><rect x={-13} y={-20} width={26} height={15} rx={5} fill="#ffc2c2" /><path d="M-9-34q0-10 9-10t9 10" fill="none" /></g>)
      case 'bunny': return one(<g {...O}><path d="M-9 0a12 12 0 0 1-9-19a13 13 0 0 1 18-15a13 13 0 0 1 18 15a12 12 0 0 1-9 19z" fill={white} /></g>)
      case 'robot': return one(<g {...O}><rect x={-4.5} y={-26} width={9} height={30} fill="#aab4dd" /><path d="M0-28c-10-14-28-6-24 6 3 9 17 8 24-6zc10-14 28-6 24 6-3 9-17 8-24-6z" fill={gold} /></g>)
      case 'monster': return one(<g {...O}><path d="M-14 4C-12-18 6-22 20-52 26-22 20-6 14 4z" fill={skin} /><path d="M-10-10l-13-5 9-8zM-2-22l-11-10 14-1zM10-34l-7-13 13 4z" fill={gold} strokeWidth={2.8} /></g>)
      case 'chick': return one(<g {...O}><path d="M-6 4Q-30-14-22-34-10-26-6-14-10-34 0-46 10-34 6-14 10-26 22-34 30-14 6 4z" fill={edge} /></g>)
    }
  }
  switch (pal.id) {
    case 'cat': return two(28, <g {...O}><path d="M-17 4L-6-32Q0-38 6-32L17 4z" fill={skin} /><path d="M-8 0L0-23 8 0z" fill="#ff8fb8" stroke="none" /></g>)
    case 'frog': return one(<g {...O}><path d="M-24 4L-29-27-13-13 0-34 13-13 29-27 24 4z" fill={gold} /><circle cx={-29} cy={-28} r={4.5} fill={red} /><circle cy={-35} r={4.5} fill="#6fd3ff" /><circle cx={29} cy={-28} r={4.5} fill={red} /></g>)
    case 'bunny': return two(20, <g {...O}><path d="M-11 4Q-18-58 0-66 18-58 11 4z" fill={skin} /><path d="M-5-2Q-9-46 0-53 9-46 5-2z" fill="#ffd9e7" stroke="none" /></g>)
    case 'robot': return one(<g {...O}><path d="M0 4V-28" fill="none" strokeWidth={6} stroke="#6673a8" /><circle cy={-37} r={10} fill={red} /><circle cx={-3} cy={-40} r={2.6} fill={white} stroke="none" /><rect x={-12} y={-4} width={24} height={9} rx={4} fill="#aab4dd" /></g>)
    case 'monster': return two(29, <g {...O}><path d="M-11 4Q-14-22-4-40 12-26 11 4z" fill={light} /><path d="M-11-8q11 5 22 0M-10-20q9 5 18 0" fill="none" strokeWidth={2.8} /></g>)
    case 'chick': return one(<g {...O}><path d="M-10 4Q-28-14-20-30-8-26-5-12-8-36 3-46 13-32 7-12 14-24 24-22 24-6 10 4z" fill="#ff9a3d" /></g>)
  }
}

/** The same part as a flat sticker: the pop-up laid down on a white-edged patch of the pal's light colour. */
export function StickerArt({ pal, part, turn = 0 }: { pal: PalLook; part: Part; turn?: number }) {
  const bits = popBits(pal, part), wide = bits.length > 1, held = part === 'hold'
  // Sized and centred so every part fills the square about as much.
  const h = held ? 62 : part === 'feet' ? 26 : part === 'top' ? (pal.id === 'bunny' ? 66 : 44) : part === 'back' ? (pal.id === 'cat' ? 70 : 46) : 44
  const k = Math.min(1.25, 62 / h, wide ? 1 : 9)
  return (
    <g transform={`rotate(${turn * 90})`}>
      <rect x={-41} y={-41} width={82} height={82} rx={24} fill={pal.light} stroke={white} strokeWidth={5} />
      <g transform={`translate(0 ${(h * k) / 2 - 3}) scale(${k})`}>
        {held ? bits[0].tip : bits.map((b, i) => <g key={i} transform={`translate(${b.dx * .82} 0)`}>{b.draw}</g>)}
      </g>
    </g>
  )
}

/** A pal from the front with its feet at 0, 0, for the parade and the picture of who you're making. */
export function PalFront({ pal, mood, hold = null }: { pal: PalLook; mood: PalMood; hold?: Side | null }) {
  const arm = popBits(pal, 'side')[0].draw
  return (
    <g transform="translate(0 -56)">
      <g transform="translate(30 0) rotate(38) scale(.8)">{popBits(pal, 'back').map((b, i) => <g key={i} transform="translate(0 -34)">{b.draw}</g>)}</g>
      {popBits(pal, 'feet').map((b, i) => <g key={i} transform={`translate(${b.dx} 42) rotate(180)`}>{b.draw}</g>)}
      {([-1, 1] as const).map(k => {
        const has = hold === (k < 0 ? 'left' : 'right')
        return <g key={k} transform={`translate(${k * 46} 10)`}><g transform={`rotate(${k * (has ? 62 : 112)}) scale(.8)`}>{arm}</g>{has && <g transform={`translate(${k * 32} -16)`}>{treat(pal.words.hold)}</g>}</g>
      })}
      {popBits(pal, 'top').map((b, i) => <g key={i} transform={`translate(${b.dx} -44)`}>{b.draw}</g>)}
      <rect x={-50} y={-50} width={100} height={100} rx={22} fill={pal.skin} stroke={ink} strokeWidth={4} />
      <g transform="scale(.94)"><PalFace pal={pal} mood={mood} /></g>
    </g>
  )
}
