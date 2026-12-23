import { memo, useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import { blast } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { S, viewOf } from '../components/BridgesPieces'
import { cutOff, degrees, isFlat, netOf, press, solve, solved, stroll, toward, type Isle, type Net } from '../lib/bridges'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'
import { useTheme } from '../lib/theme'

/**
 * Islands with someone living on them (bridges-1 in docs/hooks/bridges.md).
 * Nothing is saved and there is no XP. The rules are the real ones from
 * src/lib/bridges.ts; the boards are fixed ones that need every rule.
 *
 * Three looks: Villagers (a candy creature on each island, the number on its
 * sign), Animals (the island is a big face, the number on its bib) and Turtles
 * (the number on the shell, and a head that swims round to follow you).
 *
 * A face only ever shows what is already on the board, or where the finger is.
 * It never looks towards the right move, or it would give the answer away.
 *
 * To stay smooth on a phone, the waves and the boat are layers of their own
 * that only slide, and at most three islanders fidget at a time.
 */

type LevelId = 'Easy' | 'Medium' | 'Hard'
/** Each island is row, column, number. Every board has one answer. All but the first need "link everyone": Easy at least one "what if", Medium two, Hard three. */
const BOARDS: Record<LevelId, { w: number; h: number; all: string[] }> = {
  Easy: { w: 6, h: 6, all: ['023 041 301 324 354 503 554', '002 042 302 341 502 551', '001 023 041 201 224 523 551', '002 022 302 325 341 524 552', '003 053 303 334 353 531 551'] },
  Medium: { w: 7, h: 7, all: ['011 032 051 212 234 252 433 463 513 542 601 632 662', '011 062 101 123 151 242 424 444 463 602 623 662', '004 023 052 111 143 162 304 322 351 602 624 645 663', '012 044 063 101 125 153 351 402 425 462 602 623 651', '001 043 061 211 243 262 303 334 351 501 612 635 663', '011 032 202 235 263 434 452 561 604 634 652'] },
  Hard: { w: 7, h: 9, all: ['001 032 063 113 153 241 314 333 364 452 532 613 643 664 812 842 862', '003 043 062 122 152 202 262 404 425 454 562 631 653 702 824 844 863', '001 032 062 212 236 263 404 436 452 522 652 732 761 804 825 852', '001 031 112 142 162 232 342 362 402 542 564 613 636 652 803 836 864', '002 021 042 061 222 244 261 305 332 421 463 604 623 644 801 821 845 864'] },
}
const LEVELS = Object.keys(BOARDS) as LevelId[]
const netFrom = (s: string): Net => netOf(s.split(' ').map((x): Isle => [Number(x[0]), Number(x[1]), Number(x[2])]))

const INK = '#2a1f5c', WOOD = '#8a3f12', CREAM = '#fffaf0', BLUSH = '#ff6b8b'

// ---------- who lives here ----------

type Look = 'villagers' | 'animals' | 'turtles'
/**
 * idle: waiting. want: waving for a bridge. held: you picked it up. ooh: you are reaching for it. yay: a bridge just
 * landed. glad: it has all its bridges. no: it can't take that one. lost: its group is cut off. party: everyone is linked.
 */
type Mood = 'idle' | 'want' | 'held' | 'ooh' | 'yay' | 'glad' | 'no' | 'lost' | 'party'
const MOODS: { v: Mood; label: string }[] = [
  { v: 'idle', label: 'Waiting' }, { v: 'want', label: 'Waving' }, { v: 'held', label: 'Picked' }, { v: 'ooh', label: 'Reached for' }, { v: 'yay', label: 'Bridge!' },
  { v: 'glad', label: 'All done' }, { v: 'no', label: 'No room' }, { v: 'lost', label: 'Cut off' }, { v: 'party', label: 'Party' },
]
type EyeKind = 'round' | 'big' | 'odd' | 'sleepy' | 'specs' | 'brave' | 'lashes' | 'wide' | 'dots' | 'one'
type MouthKind = 'smile' | 'grin' | 'tongue' | 'kitty' | 'tooth' | 'smirk' | 'oh'
type BodyKind = 'ball' | 'block' | 'egg' | 'gumdrop' | 'drop' | 'cloud' | 'bean'
type TopKind = 'none' | 'straw' | 'bow' | 'sailor' | 'leaf' | 'horns' | 'antenna' | 'tuft' | 'party' | 'cap' | 'crown'
interface Who { tone: Tone; body: BodyKind; top: TopKind; eyes: EyeKind; mouth: MouthKind }
const who = (tone: Tone, body: BodyKind, top: TopKind, eyes: EyeKind, mouth: MouthKind): Who => ({ tone, body, top, eyes, mouth })
/** Eighteen islanders, one for every island on the biggest board, so no two on a board are alike. */
const CAST: Who[] = [
  who('pink', 'ball', 'straw', 'round', 'grin'), who('sky', 'drop', 'bow', 'lashes', 'smile'), who('orange', 'block', 'sailor', 'brave', 'smirk'),
  who('lilac', 'cloud', 'leaf', 'odd', 'tongue'), who('lime', 'egg', 'party', 'big', 'tooth'), who('coral', 'gumdrop', 'horns', 'round', 'grin'),
  who('sky', 'bean', 'antenna', 'one', 'smile'), who('pink', 'gumdrop', 'crown', 'specs', 'kitty'), who('orange', 'ball', 'tuft', 'wide', 'tongue'),
  who('lilac', 'block', 'cap', 'sleepy', 'smirk'), who('lime', 'cloud', 'bow', 'dots', 'kitty'), who('coral', 'drop', 'leaf', 'big', 'oh'),
  who('sky', 'egg', 'straw', 'specs', 'tooth'), who('pink', 'bean', 'sailor', 'odd', 'smirk'), who('orange', 'cloud', 'horns', 'lashes', 'grin'),
  who('lilac', 'drop', 'party', 'wide', 'smile'), who('lime', 'block', 'antenna', 'brave', 'tooth'), who('coral', 'ball', 'cap', 'round', 'tongue'),
]

const ANIMALS = ['cat', 'bear', 'bunny', 'frog', 'chick', 'pig', 'fox', 'koala', 'mouse', 'penguin', 'lion', 'cow'] as const
type Kind = (typeof ANIMALS)[number]
/** Coat and its darker side: the usual one, and another for the second of a kind on a big board. */
const COAT: Record<Kind, readonly [string, string, string, string]> = {
  cat: ['#ffa76b', '#d6702e', '#b9a8d8', '#8773b5'], bear: ['#c98f5e', '#96602f', '#fff1dc', '#d9bb8f'], bunny: ['#ffd3e3', '#e08fb0', '#d9e6ff', '#94aede'],
  frog: ['#9fe06a', '#62a62f', '#5fd3c4', '#2a9a8b'], chick: ['#ffd95e', '#d99a00', '#ffb07a', '#d6702e'], pig: ['#ffa3c2', '#d65a8a', '#e6b48c', '#b27a4b'],
  fox: ['#ff8a4c', '#c9561c', '#dfe6ee', '#9aa9ba'], koala: ['#b7c3d6', '#7f8fa8', '#d8c3a5', '#a58a62'], mouse: ['#d7d2e6', '#9e94bd', '#e8c9a0', '#b98f58'],
  penguin: ['#5b6fb0', '#38488a', '#8a5fb8', '#5f3a8c'], lion: ['#ffd27a', '#c98a1c', '#ffe9c2', '#cfa35a'], cow: ['#fff8ee', '#c9b8a4', '#e7c6a8', '#a87c56'],
}
const EYE_ORDER: EyeKind[] = ['round', 'big', 'lashes', 'wide', 'dots', 'odd', 'brave', 'specs', 'sleepy', 'round', 'big', 'lashes', 'odd', 'brave', 'specs', 'sleepy', 'round', 'big']
const MOUTH_ORDER: MouthKind[] = ['kitty', 'smile', 'tooth', 'grin', 'oh', 'tongue', 'smirk', 'smile', 'tooth', 'grin', 'tongue', 'smirk', 'grin', 'smile', 'kitty', 'smirk', 'tongue', 'tooth']
const SHELL: { skin: string; dark: string }[] = [{ skin: '#cfe08a', dark: '#8fa23c' }, { skin: '#a9e0c0', dark: '#4f9d76' }, { skin: '#f3cf9b', dark: '#b98744' }, { skin: '#c5cff5', dark: '#7f8cc9' }, { skin: '#f7bcd0', dark: '#c4708f' }]

// ---------- faces, drawn in a 60 by 60 box around (30, 33), like Pal.tsx ----------

const line = (d: string, w = 2.8, c = INK) => <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
const EYES: Record<EyeKind, readonly (readonly [x: number, r: number])[]> = {
  round: [[21.5, 6.4], [38.5, 6.4]], big: [[21, 8.2], [39, 8.2]], odd: [[20.5, 8.8], [39, 5.4]], sleepy: [[21.5, 6.8], [38.5, 6.8]], specs: [[20.5, 4.6], [39.5, 4.6]],
  brave: [[21.5, 6.6], [38.5, 6.6]], lashes: [[21.5, 6.4], [38.5, 6.4]], wide: [[17, 6.2], [43, 6.2]], dots: [[21, 3.6], [39, 3.6]], one: [[30, 10.5]],
}
/** Eight ways to look, and -1 for straight ahead. */
const gazeOf = (g: number) => (g < 0 ? { x: 0, y: 0 } : { x: Math.cos((g * Math.PI) / 4), y: Math.sin((g * Math.PI) / 4) })
const shut = (m: Mood, i: number) => m === 'yay' || m === 'party' || (m === 'glad' && i % 2 === 0)

function Face({ i, eyes, mouth, mood, g, lid, beak }: { i: number; eyes: EyeKind; mouth: MouthKind; mood: Mood; g: number; lid: string; beak?: boolean }) {
  const at = EYES[eyes], look = gazeOf(g), wide = mood === 'held' || mood === 'ooh' || mood === 'want', sad = mood === 'lost'
  const Y = 30, happy = mood === 'yay' || mood === 'party' || mood === 'glad'
  const frames = eyes === 'specs' && <>{at.map(([x]) => <circle key={x} cx={x} cy={Y} r={8.6} fill="#fff" fillOpacity={0.7} stroke={INK} strokeWidth={2.4} />)}{line(`M29 ${Y}h2`, 2.4)}</>
  return <>
    {frames}
    {(happy || mood === 'held') && <g fill={BLUSH} opacity={0.55}><ellipse cx={12.5} cy={39} rx={4.4} ry={2.8} /><ellipse cx={47.5} cy={39} rx={4.4} ry={2.8} /></g>}
    {shut(mood, i) ? at.map(([x, r]) => { const a = Math.max(5, r * 0.85); return <g key={x}>{line(`M${x - a} ${Y + 2.5}q${a}-${a * 1.8} ${a * 2} 0`, 3.2)}</g> })
      : mood === 'no' ? (at.length === 1 ? line(`M22 ${Y - 5}l16 5-16 5`, 3.2) : <>{line(`M${at[0][0] - 5} ${Y - 5}l9 5-9 5`, 3.2)}{line(`M${at[1][0] + 5} ${Y - 5}l-9 5 9 5`, 3.2)}</>)
      : <g className="iv-lid">{at.map(([x, r0], e) => {
          const r = eyes === 'dots' && !wide && !sad ? r0 : Math.max(r0, wide ? 6.4 : 5) * (wide ? 1.12 : 1), p = eyes === 'dots' && !wide && !sad ? r0 : r * (mood === 'ooh' ? 0.42 : mood === 'held' ? 0.68 : 0.56)
          const px = x + look.x * (r - p) * 0.9 + (eyes === 'dots' ? look.x * 1.5 : 0), py = Y + look.y * (r - p) * 0.9 + (sad ? r * 0.18 : 0.4)
          return <g key={x}>
            {(eyes !== 'dots' || wide || sad) && <circle cx={x} cy={Y} r={r} fill="#fff" stroke={INK} strokeOpacity={0.25} strokeWidth={1.2} />}
            <circle cx={px} cy={py} r={p} fill={INK} /><circle cx={px + p * 0.36} cy={py - p * 0.38} r={p * 0.36} fill="#fff" />
            {mood === 'held' && <circle cx={px - p * 0.4} cy={py + p * 0.4} r={p * 0.2} fill="#fff" />}
            {eyes === 'sleepy' && !wide && !sad && <><path d={`M${x - r - 0.8} ${Y - 0.5}a${r + 0.8} ${r + 0.8} 0 0 1 ${2 * r + 1.6} 0z`} fill={lid} />{line(`M${x - r} ${Y - 0.5}h${2 * r}`, 2.4)}</>}
            {eyes === 'lashes' && !sad && line(e ? `M${x + 4.5} ${Y - 5.5}l4-3M${x + 6.5} ${Y - 1.5}l4.5-1` : `M${x - 4.5} ${Y - 5.5}l-4-3M${x - 6.5} ${Y - 1.5}l-4.5-1`, 2.2)}
            {eyes === 'brave' && !sad && !wide && line(e ? `M${x - 6} ${Y - 7}l11-4` : `M${x - 5} ${Y - 11}l11 4`, 3)}
          </g>
        })}</g>}
    {sad && (at.length === 1 ? line(`M20 ${Y - 13}q10-6 20 0`, 3) : <>{line(`M${at[0][0] - 6} ${Y - 8}l10-5`, 3)}{line(`M${at[1][0] + 6} ${Y - 8}l-10-5`, 3)}</>)}
    {mood === 'ooh' && (at.length === 1 ? line(`M22 ${Y - 15}q8-4 16 0`, 2.6) : <>{line(`M${at[0][0] - 4} ${Y - 12}q4-3 8 0`, 2.6)}{line(`M${at[1][0] - 4} ${Y - 12}q4-3 8 0`, 2.6)}</>)}
    {sad && <path className="iv-tear" d="M46 37q4.5 6 0 8.500q-4.5-2.5 0-8.500z" fill="#6fd3ff" stroke="#2a9fd6" strokeWidth={1.2} />}
    {beak ? <Beak mood={mood} /> : <Mouth kind={mouth} mood={mood} />}
  </>
}

function Mouth({ kind, mood }: { kind: MouthKind; mood: Mood }) {
  if (mood === 'yay' || mood === 'party') return <><path d="M20 39h20q-1 12-10 12t-10-12z" fill={INK} /><path d="M25 47.500q5-4 10 0-2 3.5-5 3.500t-5-3.500z" fill={BLUSH} /></>
  if (mood === 'held') return <path d="M21 40h18q-1 9-9 9t-9-9z" fill={INK} />
  if (mood === 'ooh' || mood === 'want') return <ellipse cx={30} cy={44} rx={mood === 'ooh' ? 3 : 4.6} ry={mood === 'ooh' ? 3.6 : 5} fill={INK} />
  if (mood === 'no') return line('M21 44q3-4 6 0t6 0t6 0')
  if (mood === 'lost') return line('M23 46q7-6 14 0', 3)
  if (mood === 'glad') return kind === 'kitty' ? line('M21 40q4.5 6 9 0q4.5 6 9 0', 2.8) : <>{line('M20 40q10 10 20 0', 3)}{kind === 'tooth' && <path d="M31 45.500l5.5-1.5-1 6z" fill="#fff" stroke={INK} strokeWidth={1.2} />}</>
  switch (kind) {
    case 'grin': return <path d="M22 41h16q-1 8-8 8t-8-8z" fill={INK} />
    case 'tongue': return <>{line('M22 41q8 5 16 0')}<path d="M29 43.500h7v3a3.5 3.5 0 0 1-7 0z" fill={BLUSH} stroke={INK} strokeWidth={1.4} /></>
    case 'kitty': return line('M22 41q4 5 8 0q4 5 8 0', 2.6)
    case 'tooth': return <>{line('M22 42q8 4 16 0')}<path d="M32 43.500l5-1.3-1.5 6z" fill="#fff" stroke={INK} strokeWidth={1.2} /></>
    case 'smirk': return line('M23 43q9 3 14-3')
    case 'oh': return <ellipse cx={30} cy={43.5} rx={3} ry={3.4} fill={INK} />
    default: return line('M23 42q7 5 14 0')
  }
}
function Beak({ mood }: { mood: Mood }) {
  const open = mood === 'yay' || mood === 'party' || mood === 'held' || mood === 'want'
  return open ? <><path d="M22 40h16l-8 11z" fill="#d6702e" /><path d="M21 40q9-7 18 0-9 4-18 0z" fill="#ff9d3d" stroke="#c9561c" strokeWidth={1.4} /></>
    : <path d={mood === 'lost' ? 'M22 45q8-9 16 0-8-2-16 0z' : 'M21 39q9-6 18 0l-9 8.500z'} fill="#ff9d3d" stroke="#c9561c" strokeWidth={1.4} strokeLinejoin="round" />
}

const BODY: Record<BodyKind, string> = {
  ball: 'M30 11a22 22 0 1 0 0 44a22 22 0 1 0 0-44z', block: 'M22 12h16q13 0 13 13v16q0 13-13 13H22Q9 54 9 41V25Q9 12 22 12z', egg: 'M30 9c12 0 20 14 20 26a20 19.5 0 0 1-40 0C10 23 18 9 30 9z',
  gumdrop: 'M30 10c13 0 20 10 21 24l1 13q0 7-7 7H15q-7 0-7-7l1-13C10 20 17 10 30 10z', drop: 'M30 6c3 8 21 17 21 29a21 19.5 0 0 1-42 0C9 23 27 14 30 6z',
  cloud: 'M17 54A10.5 10.5 0 0 1 11 35A11 11 0 0 1 18 18A13 13 0 0 1 41 17A11.5 11.5 0 0 1 49 35A10.5 10.5 0 0 1 43 54z', bean: 'M20 12c10-5 25-1 29 10 3 9-1 13 1 21 1 8-7 12-18 11C17 54 8 48 8 35 8 24 12 16 20 12z',
}
function Top({ kind, face, side }: { kind: TopKind; face: string; side: string }): ReactNode {
  switch (kind) {
    case 'straw': return <><ellipse cx={30} cy={13} rx={23} ry={6} fill="#d99a3a" /><ellipse cx={30} cy={11.5} rx={23} ry={5.5} fill="#ffd27a" /><path d="M18 11q0-15 12-15t12 15z" fill="#ffd27a" /><path d="M18 9q12 5 24 0v3q-12 5-24 0z" fill="#ff6b6b" /></>
    case 'bow': return <><path d="M30 10L17 2v16zM30 10l13-8v16z" fill="#ff6b6b" stroke="#d64545" strokeWidth={2} strokeLinejoin="round" /><circle cx={30} cy={10} r={4} fill="#d64545" /></>
    case 'sailor': return <><path d="M16 8q14-14 28 0z" fill="#fff" stroke="#9fb7d6" strokeWidth={1.5} /><rect x={13} y={7} width={34} height={8} rx={4} fill="#fff" stroke="#9fb7d6" strokeWidth={1.5} /><path d="M18 11h24" stroke="#2a9fd6" strokeWidth={2.5} /></>
    case 'leaf': return <>{line('M30 13Q30 6 33 2', 3, '#138a66')}<path d="M33 3Q36-8 49-5Q47 6 33 3z" fill="#22c493" stroke="#138a66" strokeWidth={1.8} /></>
    case 'horns': return <><path d="M12 20C5 14 5 6 8 1c3 6 8 8 14 10z" fill="#fff3d6" stroke={side} strokeWidth={2} strokeLinejoin="round" /><path d="M48 20c7-6 7-14 4-19-3 6-8 8-14 10z" fill="#fff3d6" stroke={side} strokeWidth={2} strokeLinejoin="round" /></>
    case 'antenna': return <>{line('M30 13V1', 3, side)}<circle cx={30} cy={-2} r={4.5} fill="#ffc83d" stroke="#d99a00" strokeWidth={1.5} /></>
    case 'tuft': return line('M30 13Q28 3 20 3M30 13V-1M30 13Q32 3 40 3', 4.5, side)
    case 'party': return <><path d="M20 13L31-9l10 22q-10-4-21 0z" fill="#7b61ff" stroke="#4a2fc4" strokeWidth={2} strokeLinejoin="round" />{line('M25 5l11 3M28-2l6 2', 2.5, '#ffc83d')}<circle cx={31} cy={-9} r={3.5} fill="#ffc83d" /></>
    case 'cap': return <><path d="M13 19Q14 2 30 2t17 17z" fill="#22c493" />{line('M12 19h44', 4.5, '#138a66')}<circle cx={30} cy={2} r={2.5} fill="#fff" /></>
    case 'crown': return <path d="M17 13L15-3l8 6 7-9 7 9 8-6-2 16q-13-4-26 0z" fill="#ffc83d" stroke="#d99a00" strokeWidth={2} strokeLinejoin="round" />
    default: return <path d="M24 13q6-6 12 0" fill={face} />
  }
}

/** Two little arms: down, one waving, or both up. */
const Arms = ({ mood, c }: { mood: Mood; c: string }) => {
  const up = mood === 'yay' || mood === 'party', wave = mood === 'want' || mood === 'held'
  return <>{line(up ? 'M9 34L-3 18' : 'M9 38l-6 8', 6, c)}<g className={wave ? 'iv-wave' : undefined}>{line(up || wave ? 'M51 34L63 17' : 'M51 38l6 8', 6, c)}</g></>
}

/** One candy creature, in the 60 by 60 box. */
function Villager({ i, mood, g }: { i: number; mood: Mood; g: number }) {
  const p = CAST[i % CAST.length], [face, side] = PALETTE[p.tone]
  return <>
    <Arms mood={mood} c={side} />
    {(p.top === 'horns' || p.top === 'antenna' || p.top === 'tuft') && <Top kind={p.top} face={face} side={side} />}
    <path d={BODY[p.body]} fill={side} transform="translate(0 3)" /><path d={BODY[p.body]} fill={face} />
    <ellipse cx={20} cy={18} rx={5} ry={3} fill="#fff" opacity={0.45} transform="rotate(-28 20 18)" />
    <Face i={i} eyes={p.eyes} mouth={p.mouth} mood={mood} g={g} lid={face} />
    {!(p.top === 'horns' || p.top === 'antenna' || p.top === 'tuft') && <Top kind={p.top} face={face} side={side} />}
  </>
}

/** One animal's head, in the same box, with the face sitting high to leave room for a bib. */
function Animal({ i, mood, g }: { i: number; mood: Mood; g: number }) {
  const kind = ANIMALS[i % ANIMALS.length], two = i >= ANIMALS.length ? 2 : 0, face = COAT[kind][two], side = COAT[kind][two + 1]
  const ear = (d: string, fill = face) => <path d={d} fill={fill} stroke={side} strokeWidth={2} strokeLinejoin="round" />
  const pair = (r: number, x: number, y: number, inner = side) => <>{[x, 60 - x].map(c => <g key={c}><circle cx={c} cy={y} r={r} fill={face} stroke={side} strokeWidth={2} /><circle cx={c} cy={y} r={r * 0.5} fill={inner} /></g>)}</>
  const back = kind === 'cat' || kind === 'fox' ? <>{ear('M8 26L9 0l18 11z')}{ear('M52 26L51 0 33 11z')}{ear('M12 18l1-10 8 5z', '#ffd3e3')}{ear('M48 18l-1-10-8 5z', '#ffd3e3')}</>
    : kind === 'bear' ? pair(8.5, 12, 12) : kind === 'koala' ? pair(12, 7, 18, '#fff') : kind === 'mouse' ? pair(13, 9, 10, '#ffd3e3')
    : kind === 'bunny' ? <>{ear('M21 15C10 3 11-15 18-15s9 16 8 28z')}{ear('M39 15c11-12 10-30 3-30s-9 16-8 28z')}</>
    : kind === 'lion' ? <g>{Array.from({ length: 12 }, (_, a) => <circle key={a} cx={30 + Math.cos((a * Math.PI) / 6) * 23} cy={30 + Math.sin((a * Math.PI) / 6) * 23} r={8} fill={two ? '#a5713f' : '#e0752e'} />)}</g>
    : kind === 'cow' ? <>{ear('M14 14Q4 12 5 2q6 6 14 7z', '#fff3d6')}{ear('M46 14q10-2 9-12-6 6-14 7z', '#fff3d6')}{ear('M10 24Q-4 26-3 17q8-2 15 1z')}{ear('M50 24q14 2 13-7-8-2-15 1z')}</>
    : kind === 'pig' ? <>{ear('M9 24L5 4l19 7z')}{ear('M51 24l4-20-19 7z')}</>
    : kind === 'frog' ? <>{[18, 42].map(x => <circle key={x} cx={x} cy={14} r={11} fill={face} stroke={side} strokeWidth={2} />)}</>
    : kind === 'chick' ? line('M30 10Q26 1 19 2M30 10V-3M30 10q4-9 11-8', 4.5, side) : null
  const front = kind === 'fox' ? <path d="M8 34q12-2 22 12 10-14 22-12-1 21-22 21T8 34z" fill="#fff" opacity={0.9} />
    : kind === 'penguin' ? <path d="M30 20q7-9 16-3 8 9 2 24-6 13-18 13t-18-13q-6-15 2-24 9-6 16 3z" fill="#fff" />
    : kind === 'cow' ? <><path d="M36 11q14 0 15 14-9 5-15-3z" fill={two ? '#7a4d2b' : '#5b4a66'} /><ellipse cx={30} cy={45} rx={15} ry={9} fill="#ffc7d6" /></>
    : kind === 'bear' ? <ellipse cx={30} cy={43} rx={11} ry={8.5} fill="#fff" opacity={0.7} />
    : kind === 'lion' ? <ellipse cx={30} cy={43} rx={11} ry={8} fill="#fff" opacity={0.65} /> : null
  const nose = kind === 'pig' ? <><ellipse cx={30} cy={36} rx={6.5} ry={4.5} fill={side} /><circle cx={27.5} cy={36} r={1.3} fill={INK} /><circle cx={32.5} cy={36} r={1.3} fill={INK} /></>
    : kind === 'koala' ? <ellipse cx={30} cy={35} rx={4} ry={5.5} fill={INK} />
    : kind === 'cat' || kind === 'bunny' || kind === 'mouse' ? <path d="M27.5 34.500h5l-2.5 3z" fill="#e8628f" />
    : kind === 'fox' || kind === 'bear' || kind === 'lion' ? <ellipse cx={30} cy={36} rx={3.2} ry={2.3} fill={INK} /> : null
  const whiskers = (kind === 'cat' || kind === 'mouse') && line('M4 37l9 1.500M4 44l9-1.500M56 37l-9 1.500M56 44l-9-1.5', 1.6, side)
  return <>
    <g className={mood === 'yay' || mood === 'party' || mood === 'held' ? 'iv-ears' : undefined}>{back}</g>
    <ellipse cx={30} cy={36} rx={25} ry={22} fill={side} /><ellipse cx={30} cy={33} rx={25} ry={22} fill={face} />
    <g transform="translate(0 -8)">{front}{whiskers}<Face i={i} eyes={EYE_ORDER[i % 18]} mouth={MOUTH_ORDER[i % 18]} mood={mood} g={g} lid={face} beak={kind === 'chick' || kind === 'penguin'} />{nose}</g>
  </>
}

// ---------- an island ----------

/** What grows once an island has all its bridges, so a finished board is a different place each time. */
function Garden({ i, bare }: { i: number; bare?: boolean }) {
  const k = i % 6
  return <g className="iv-grow">
    {k === 0 && <g fill="none" strokeLinecap="round" transform="translate(-15 -2)"><path d="M0 4Q2 -4 0 -10" stroke={WOOD} strokeWidth={3} /><path d="M0 -10q-8 -4 -10 2M0 -10q8 -4 10 2M0 -10q-3 -8 -8 -6M0 -10q3 -8 8 -6" stroke="#138a66" strokeWidth={3} /></g>}
    {k === 1 && <g transform="translate(-16 -1)"><path d="M-6 3h12v-7h-12z" fill="#fff3d6" stroke={WOOD} strokeWidth={1.2} /><path d="M-8.5 -4L0 -12l8.5 8z" fill="#ff6b6b" stroke="#d64545" strokeWidth={1.2} strokeLinejoin="round" /><path d="M-1.7 3v-4.500h3.400V3z" fill={WOOD} /></g>}
    {k === 2 && <g transform="translate(-16 0)"><path d="M0 4V-9" stroke="#8a7a5c" strokeWidth={1.8} /><path d="M-9 -7q9 -11 18 0z" fill="#ff8fb8" stroke="#d65a8a" strokeWidth={1.2} /><path d="M-3 -7.500q3 -7 6 0" fill="#fff" /></g>}
    {k === 3 && <g transform="translate(-16 1)"><path d="M-3.5 3l1.5 -13h4l1.5 13z" fill="#fff" stroke="#9fb7d6" strokeWidth={1} /><path d="M-3 -2h6l.4 3h-6.800z" fill="#ff6b6b" /><rect x={-2.8} y={-14} width={5.6} height={4} rx={1} fill="#ffc83d" stroke="#d99a00" strokeWidth={1} /></g>}
    {k === 4 && <g transform="translate(-16 1)"><path d="M0 3v-5" stroke={WOOD} strokeWidth={3} /><circle cx={0} cy={-7} r={6.5} fill="#22c493" stroke="#138a66" strokeWidth={1.2} />{[[-2, -9], [2.5, -6], [-1.5, -4.5]].map(([x, y]) => <circle key={x} cx={x} cy={y} r={1.5} fill="#ff6b6b" />)}</g>}
    {k === 5 && <g transform="translate(-16 1)"><path d="M-7 3L0 -9l7 12z" fill="#7b61ff" stroke="#4a2fc4" strokeWidth={1.2} strokeLinejoin="round" /><path d="M-2.5 3L0 -4l2.5 7z" fill="#ffe3ae" /></g>}
    {!bare && ([[16, -7, '#ff8fb8'], [18, 3, '#ffc83d']] as const).map(([x, y, c]) => <g key={c} transform={`translate(${x} ${y})`}>{[0, 72, 144, 216, 288].map(a => <circle key={a} cx={Math.cos((a * Math.PI) / 180) * 1.7} cy={Math.sin((a * Math.PI) / 180) * 1.7} r={1.3} fill={c} />)}<circle r={1.1} fill="#fff" /></g>)}
  </g>
}

/** A slightly lumpy circle, a different one for each island. */
function coast(i: number, r: number) {
  const at = (k: number) => { const a = (k / 9) * 2 * Math.PI, q = r * (1 + 0.055 * Math.sin(i * 7.3 + k * 2.9)); return [Math.cos(a) * q, Math.sin(a) * q] as const }
  const mid = (k: number) => { const [x, y] = at(k), [u, v] = at(k + 1); return `${((x + u) / 2).toFixed(1)} ${((y + v) / 2).toFixed(1)}` }
  return `M${mid(8)}${Array.from({ length: 9 }, (_, k) => `Q${at(k)[0].toFixed(1)} ${at(k)[1].toFixed(1)} ${mid(k)}`).join('')}z`
}

/** Pips along the bottom, one for each bridge wanted, filled as they land. */
const Pips = ({ n, got, y, r }: { n: number; got: number; y: number; r: number }) => <>{Array.from({ length: n }, (_, k) => {
  const a = Math.PI / 2 - (k - (n - 1) / 2) * Math.min(0.42, 2.9 / n)
  return <circle key={k} cx={Math.cos(a) * r} cy={y + Math.sin(a) * r} r={2.2} fill={k < got ? '#22c493' : '#fff'} stroke={INK} strokeWidth={1} />
})}</>
const Num = ({ n, y, size = 17 }: { n: number; y: number; size?: number }) => <text y={y} textAnchor="middle" fontSize={size} fontWeight={700} fill={INK} className="num pointer-events-none">{n}</text>

interface OneProps { look: Look; i: number; n: number; got: number; mood: Mood; g: number; act: boolean; delay: number; beat: number }
/** An island and whoever lives on it. Redrawn only when something about it changes. */
const One = memo(function One({ look, i, n, got, mood, g, act, delay, beat }: OneProps) {
  const met = got === n
  // A new key replays the move, so two refusals in a row shake twice.
  const move = mood === 'no' ? 'iv-no' : mood === 'yay' ? 'iv-hop' : mood === 'party' ? 'iv-hop' : mood === 'held' ? 'iv-squash' : act ? 'iv-bob' : undefined
  const style = mood === 'party' ? { animationDelay: `${delay}s` } : undefined
  if (look === 'turtles') return <Turtle beat={beat} n={n} got={got} i={i} mood={mood} g={g} move={move} style={style} />
  const big = look === 'animals', sand = met ? '#7bdc9a' : '#ffe0a3'
  return <>
    <path d={coast(i, 25.5)} fill="#fff" opacity={0.55} />
    <path d={coast(i, 22)} fill={met ? '#3aa566' : '#d99a4a'} transform="translate(0 3)" /><path d={coast(i, 22)} fill={sand} />
    {met && !big && <Garden i={i} />}
    <g key={beat} className={move} style={style}>
      <g transform={big ? 'translate(-20.4 -26.5) scale(.68)' : 'translate(-12.6 -26.5) scale(.42)'}><g className={act ? 'iv-blink' : undefined}>{big ? <Animal i={i} mood={mood} g={g} /> : <Villager i={i} mood={mood} g={g} />}</g></g>
    </g>
    {met && big && <g transform="translate(-7 9) scale(.85)"><Garden i={i} bare /></g>}
    <circle cy={11} r={10.8} fill={met ? '#138a66' : WOOD} /><circle cy={10} r={10.4} fill={CREAM} /><Num n={n} y={15.8} />
    <Pips n={n} got={got} y={10} r={13.6} />
  </>
})

function Turtle({ i, n, got, mood, g, move, style, beat }: { i: number; beat: number; n: number; got: number; mood: Mood; g: number; move?: string; style?: { animationDelay: string } }) {
  const met = got === n, { skin, dark } = SHELL[i % SHELL.length], [face, side] = PALETTE[met ? 'mint' : 'sun']
  // At rest the head is at the front. While you drag it swims round to look at your finger.
  const a = g < 0 ? 90 : g * 45, x = Math.cos((a * Math.PI) / 180) * 20, y = Math.sin((a * Math.PI) / 180) * 20
  const swim = mood === 'held' || mood === 'yay' || mood === 'party' || mood === 'want'
  return <>
    <circle cy={1} r={27} fill="#fff" opacity={0.4} />
    {met && <g transform="translate(32 -10)"><Garden i={i} bare /></g>}
    <g key={beat} className={move} style={style}>
      {[45, 135, 225, 315].map((f, k) => <g key={f} transform={`translate(${Math.cos((f * Math.PI) / 180) * 18} ${Math.sin((f * Math.PI) / 180) * 18}) rotate(${f})`}><ellipse className={swim ? `iv-swim${k % 2 ? ' iv-swim2' : ''}` : undefined} rx={8.5} ry={4.8} fill={skin} stroke={dark} strokeWidth={1.2} /></g>)}
      <circle cy={3} r={18} fill={side} /><circle r={18} fill={face} />
      {Array.from({ length: 6 }, (_, k) => { const t = ((k * 60 + 30) * Math.PI) / 180; return <line key={k} x1={Math.cos(t) * 11} y1={Math.sin(t) * 11} x2={Math.cos(t) * 17.5} y2={Math.sin(t) * 17.5} stroke={side} strokeWidth={1.8} /> })}
      {Array.from({ length: n }, (_, k) => { const t = (k / n) * 2 * Math.PI - Math.PI / 2; return <circle key={k} cx={Math.cos(t) * 13.9} cy={Math.sin(t) * 13.9} r={k < got ? 2.4 : 1.8} fill={INK} fillOpacity={k < got ? 1 : 0.3} /> })}
      <g style={{ transform: `translate(${x}px, ${y}px)`, transition: 'transform .18s ease-out' }}>
        <g transform="translate(-12.6 -13.5) scale(.42)"><path d={BODY[(['ball', 'egg', 'gumdrop', 'block', 'bean'] as const)[i % 5]]} fill={dark} transform="translate(0 4)" /><path d={BODY[(['ball', 'egg', 'gumdrop', 'block', 'bean'] as const)[i % 5]]} fill={skin} />
          <Face i={i} eyes={EYE_ORDER[i % 18]} mouth={MOUTH_ORDER[i % 18]} mood={mood} g={g} lid={skin} />{i % 3 === 1 && <Top kind={(['straw', 'bow', 'cap', 'crown', 'party', 'sailor'] as const)[Math.floor(i / 3) % 6]} face={skin} side={dark} />}</g>
      </g>
      <circle r={10.6} fill={CREAM} /><Num n={n} y={5.9} />
    </g>
  </>
}

// ---------- bridges and the sea ----------

const P = ([r, c]: readonly number[]) => ({ x: (c + 0.5) * S, y: (r + 0.5) * S })

function Planks({ b, k, n, from, hit, still }: { b: Net; k: number; n: number; from: number; hit: boolean; still: boolean }) {
  const [p, q] = b.gaps[k], a = b.isles[from], z = b.isles[from === p ? q : p], A = P(a)
  const len = (Math.abs(z[0] - a[0]) + Math.abs(z[1] - a[1])) * S, turn = a[0] === z[0] ? (z[1] > a[1] ? 0 : 180) : z[0] > a[0] ? 90 : -90
  const count = Math.max(3, Math.round((len - 38) / 8)), wide = (len - 38) / count
  return (
    <g className={hit ? 'iv-no' : undefined}>
      <g transform={`translate(${A.x} ${A.y}) rotate(${turn})`}>
        {(n === 2 ? [-7, 7] : [0]).map(y => <g key={y}>
          <motion.line x1={16} x2={len - 16} y1={y} y2={y} stroke={WOOD} strokeWidth={7} initial={still ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.18 }} />
          {Array.from({ length: count }, (_, j) => (
            <motion.rect key={j} x={20 + j * wide} width={wide - 2} y={y - 5} height={10} rx={2} fill={hit ? PALETTE.coral[0] : j % 2 ? '#ffbd85' : PALETTE.orange[0]}
              initial={still ? false : { opacity: 0, scale: 0.2 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: still ? 0 : (j / count) * 0.18, type: 'spring', stiffness: 700, damping: 16 }} />
          ))}
        </g>)}
      </g>
    </g>
  )
}

const FLAGS = ['#ff6b6b', '#ffc83d', '#7b61ff', '#22c493', '#ff8fb8']
/** Strung between two finished neighbours: bunting across, lanterns down. The lights come on after the last bridge. */
function Trim({ b, k, lit }: { b: Net; k: number; lit: boolean }) {
  const p = P(b.isles[b.gaps[k][0]]), q = P(b.isles[b.gaps[k][1]]), flat = isFlat(b.isles, b.gaps[k]), len = q.x - p.x + q.y - p.y
  if (flat) {
    const n = Math.max(2, Math.floor((len - 48) / 11))
    return <g className="iv-grow">
      <path d={`M${p.x + 21} ${p.y - 15}Q${p.x + len / 2} ${p.y - 5} ${q.x - 21} ${p.y - 15}`} fill="none" stroke="#fff" strokeWidth={1.5} />
      {Array.from({ length: n }, (_, j) => { const t = (j + 1) / (n + 1), x = p.x + 21 + (len - 42) * t, y = p.y - 15 + 20 * t * (1 - t); return <path key={j} d={`M${x - 3.8} ${y}h7.600l-3.8 7.500z`} fill={FLAGS[j % 5]} stroke={lit ? '#fff' : 'none'} strokeWidth={0.8} /> })}
    </g>
  }
  const n = Math.max(1, Math.floor((len - 40) / 34))
  return <g className="iv-grow">{Array.from({ length: n }, (_, j) => { const y = p.y + 4 + ((j + 1) * (len - 4)) / (n + 1), x = p.x + (j % 2 ? 15 : -15); return <g key={j}>{lit && <circle cx={x} cy={y} r={10} fill="#ffc83d" opacity={0.35} />}<path d={`M${x} ${y - 6}v-3`} stroke={WOOD} strokeWidth={1.5} /><rect x={x - 3} y={y - 6} width={6} height={9} rx={2.5} fill={lit ? '#fff1b0' : '#ff9d7a'} stroke="#d64545" strokeWidth={1.2} /></g> })}</g>
}

/** A neighbour running across a new bridge, and back. */
function Runner({ look, i, from, to }: { look: Look; i: number; from: { x: number; y: number }; to: { x: number; y: number } }) {
  return (
    <motion.g initial={{ x: from.x, y: from.y - 6, opacity: 1 }} animate={{ x: [from.x, to.x, to.x, from.x], y: [from.y - 6, to.y - 6, to.y - 6, from.y - 6], opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.3, times: [0, 0.4, 0.6, 1], ease: 'easeInOut' }}>
      <g className="iv-trot"><g transform="translate(-8.4 -12) scale(.28)">{look === 'animals' ? <Animal i={i} mood="yay" g={-1} /> : <Villager i={i} mood="yay" g={-1} />}</g></g>
    </motion.g>
  )
}

/** Pi, small enough for a bridge. */
const TinyPi = () => <g><circle cy={1.5} r={12} fill="#e8628f" /><circle r={12} fill="#ff8fb8" />{line('M-6 -8q3 -3 5 0q3 -4 6 0M-10 -2q-1 -4 3 -4M10 -2q1 -4 -3 -4', 1.6, '#e8628f')}{line('M-6 0q2.5 -4 5 0M1.5 0q2.5 -4 5 0', 2)}<path d="M-4 3.500h8.500q-.5 5 -4.250 5t-4.250 -5z" fill={INK} /><path d="M-5 -10L0 -21l5 11z" fill="#7b61ff" /><circle cy={-21} r={2.2} fill="#ffc83d" /></g>

const Fish = ({ x, y }: { x: number; y: number }) => <g transform={`translate(${x} ${y})`}><ellipse className="iv-ring" rx={11} ry={4} fill="none" stroke="#fff" strokeWidth={2} /><g className="iv-leap"><ellipse rx={8} ry={5} fill="#ffa76b" /><path d="M-7 0l-6 -4.500v9z" fill="#d6702e" /><circle cx={3.5} cy={-1} r={1.3} fill={INK} /></g></g>

/** Every keyframe the islanders use. Each plays once, but for the waves and the boat, which are layers of their own. */
const CSS = `
.iv [class*="iv-"]{transform-box:fill-box}
.iv .iv-bob{animation:iv-bob 1.1s ease-in-out;transform-origin:50% 100%}
.iv .iv-hop{animation:iv-hop .62s cubic-bezier(.3,.7,.4,1);transform-origin:50% 100%}
.iv .iv-squash{animation:iv-squash .35s cubic-bezier(.3,1.6,.5,1);transform-origin:50% 100%}
.iv .iv-no{animation:iv-no .42s ease-in-out}
.iv .iv-lid{transform-origin:50% 50%}
.iv .iv-blink .iv-lid{animation:iv-lid .5s .25s}
.iv .iv-wave{animation:iv-wave .9s ease-in-out;transform-origin:0% 100%}
.iv .iv-ears{animation:iv-squash .5s ease-out;transform-origin:50% 100%}
.iv .iv-grow{animation:iv-grow .5s cubic-bezier(.3,1.7,.5,1);transform-origin:50% 100%}
.iv .iv-tear{animation:iv-tear 1.4s ease-in 2 both}
.iv .iv-swim{animation:iv-swim .45s ease-in-out 2 alternate}
.iv .iv-swim2{animation-delay:.12s}
.iv .iv-trot{animation:iv-trot .26s ease-in-out 5}
.iv .iv-leap{animation:iv-leap .9s ease-in-out both}
.iv .iv-ring{animation:iv-ring .9s ease-out both;transform-origin:50% 50%}
.iv-waves{animation:iv-drift 14s linear infinite;will-change:transform}
.iv-boat{animation:iv-sail 34s linear infinite;will-change:transform}
@keyframes iv-bob{0%,100%{transform:none}30%{transform:translateY(-2px) rotate(-3deg)}65%{transform:translateY(-1px) rotate(3deg)}}
@keyframes iv-hop{0%{transform:scale(1.12,.84)}35%{transform:translateY(-11px) scale(.94,1.08)}70%{transform:scale(1.1,.88)}100%{transform:none}}
@keyframes iv-squash{0%{transform:scale(1.14,.82)}100%{transform:none}}
@keyframes iv-no{0%,100%{transform:none}20%{transform:translateX(-4px)}45%{transform:translateX(4px)}70%{transform:translateX(-2.500px)}}
@keyframes iv-lid{0%,100%{transform:none}50%{transform:scaleY(.08)}}
@keyframes iv-wave{0%,100%{transform:none}25%,75%{transform:rotate(-24deg)}50%{transform:rotate(14deg)}}
@keyframes iv-grow{0%{transform:scale(0)}100%{transform:none}}
@keyframes iv-tear{0%{opacity:0;transform:none}25%{opacity:1}100%{opacity:0;transform:translateY(12px)}}
@keyframes iv-swim{from{transform:rotate(-16deg)}to{transform:rotate(16deg)}}
@keyframes iv-trot{0%,100%{transform:none}50%{transform:translateY(-4px)}}
@keyframes iv-leap{0%{transform:translate(-13px,8px) rotate(-50deg);opacity:0}15%{opacity:1}50%{transform:translate(0,-15px)}85%{opacity:1}100%{transform:translate(13px,8px) rotate(50deg);opacity:0}}
@keyframes iv-ring{0%{transform:scale(.3);opacity:1}100%{transform:scale(1.9);opacity:0}}
@keyframes iv-drift{from{transform:translateX(0)}to{transform:translateX(-96px)}}
@keyframes iv-sail{from{transform:translateX(-14%)}to{transform:translateX(110%)}}
@media (prefers-reduced-motion:reduce){.iv *,.iv-waves,.iv-boat{animation:none!important;transition:none!important}}
`

// ---------- playing ----------

interface Laid { v: readonly number[]; from: readonly number[] }
interface Drag { i: number; id: number; sx: number; sy: number; x: number; y: number; ran: boolean }
/** The last thing that happened: who a bridge joined, who refused, or which bridge was in the way. */
interface Beat { n: number; yay: readonly number[]; no: readonly number[]; gap: number; runner: { from: number; to: number } | null }
const QUIET: Beat = { n: 0, yay: [], no: [], gap: -1, runner: null }
/** Seconds before Pi sets off, and between islands. */
const SET_OFF = 0.5, STEP = 0.24

let audio: AudioContext | null = null
/** An islander's voice: two or three squeaky blips at a pitch of its own. Would move into sfx when this is built. */
function say(i: number, kind: 'hi' | 'yay' | 'no' | 'ow') {
  try {
    if (!getData().sound) return
    const c = (audio ??= new AudioContext()), base = 380 * 2 ** (((i * 5) % 12) / 12)
    const steps = { hi: [1, 1.26], yay: [1, 1.26, 1.5], no: [0.84, 0.7], ow: [1, 0.8, 0.63] }[kind]
    steps.forEach((m, k) => {
      const o = c.createOscillator(), v = c.createGain(), t = c.currentTime + k * (kind === 'ow' ? 0.16 : 0.075), d = kind === 'ow' ? 0.18 : 0.07
      o.type = 'triangle'
      o.frequency.setValueAtTime(base * m, t); o.frequency.exponentialRampToValueAtTime(base * m * (kind === 'hi' || kind === 'yay' ? 1.18 : 0.86), t + d)
      v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(0.09, t + 0.012); v.gain.exponentialRampToValueAtTime(0.0001, t + d)
      o.connect(v).connect(c.destination); o.start(t); o.stop(t + d + 0.02)
    })
  } catch { /* no sound here */ }
}

function Game({ look, level, b, onNext }: { look: Look; level: LevelId; b: Net; onNext: () => void }) {
  const still = !!useReducedMotion(), dark = useTheme() === 'dark', { w, h } = BOARDS[level], view = viewOf(w, h)
  const [laid, setLaid] = useState<Laid>(() => ({ v: b.gaps.map(() => 0), from: b.gaps.map(g => g[0]) }))
  const now = useRef(laid), hist = useRef<Laid[]>([]), over = useRef(false)
  const [won, setWon] = useState(false)
  const [cuts, setCuts] = useState(0)
  const [msg, setMsg] = useState('')
  const [beat, setBeat] = useState<Beat>(QUIET)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [tick, setTick] = useState(0)
  const [fish, setFish] = useState<{ x: number; y: number; n: number } | null>(null)
  const [pi, react] = usePi('focus')
  const svg = useRef<SVGSVGElement>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, s: number) => { timers.current.push(window.setTimeout(fn, s * 1000)) }

  const { v, from } = laid, deg = degrees(b, v), walk = useMemo(() => stroll(b, v), [b, v])
  const met = b.isles.map((x, i) => deg[i] === x[2])
  const lost = useMemo(() => {
    const out = new Set(cutOff(b, v))
    for (const i of out) for (const k of b.at[i]) if (v[k]) b.gaps[k].forEach(o => out.add(o))
    return out
  }, [b, v])
  /** Water squares that no bridge could ever cover, for the fish. */
  const open = useMemo(() => {
    const busy = new Set<string>()
    b.isles.forEach(([r, c]) => busy.add(`${r},${c}`))
    b.gaps.forEach(([p, q]) => { const [r, c] = b.isles[p], [y, x] = b.isles[q]; for (let i = r; i <= y; i++) for (let j = c; j <= x; j++) busy.add(`${i},${j}`) })
    const out: { x: number; y: number }[] = []
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) if (!busy.has(`${r},${c}`)) out.push(P([r, c]))
    return out
  }, [b, w, h])

  // A slow clock: each tick a few islanders fidget, and now and then a fish jumps. Off while the page is hidden.
  useEffect(() => {
    if (still) return
    const t = window.setInterval(() => { if (!document.hidden) setTick(x => x + 1) }, 1800)
    return () => clearInterval(t)
  }, [still])
  useEffect(() => { if (tick && tick % 3 === 0 && open.length) setFish({ ...open[(tick * 7) % open.length], n: tick }) }, [tick, open])
  const act = (i: number) => !still && !won && tick > 0 && (i * 5 + tick * 7) % b.isles.length < 3

  const feel = (x: Partial<Beat>) => setBeat(o => ({ ...QUIET, ...x, n: o.n + 1 }))
  useEffect(() => { if (!beat.n) return; const t = window.setTimeout(() => setBeat(o => (o.n === beat.n ? { ...QUIET, n: o.n } : o)), beat.runner ? 1350 : 650); return () => clearTimeout(t) }, [beat])

  function put(next: Laid) {
    const was = now.current, before = degrees(b, was.v), after = degrees(b, next.v)
    hist.current.push(was); now.current = next; setLaid(next); setMsg('')
    if (b.isles.some((x, i) => after[i] === x[2] && before[i] !== x[2])) sfx.bridgeFull(b.isles.filter((x, i) => after[i] === x[2]).length - 1)
    if (solved(b, next.v)) {
      over.current = true; setWon(true); setDrag(null); react('party'); buzz(30); setMsg('Everyone is linked! Here comes Pi.')
      if (still) return
      const path = stroll(b, next.v), seen = new Set<number>()
      path.forEach((i, k) => { if (!seen.has(i)) { const n = seen.size; seen.add(i); later(() => { sfx.plink(n); if (n % 2) say(i, 'yay') }, SET_OFF + k * STEP) } })
      later(() => blast(0.7), SET_OFF + path.length * STEP)
      return
    }
    const old = cutOff(b, was.v)
    if (cutOff(b, next.v).some(x => !old.includes(x))) {
      setCuts(c => c + 1); sfx.bridgeCut(); later(() => say(cutOff(b, next.v)[0] ?? 0, 'ow'), 0.35); buzz(60); react('oops')
      setMsg('Cut off! They are all full, but the others are still outside. That costs a star.')
    }
  }
  const refuse = (no: readonly number[], gap: number, text: string) => { sfx.bump(); buzz(20); if (no.length) say(no[0], 'no'); feel({ no, gap }); setMsg(text) }

  /** One go at a gap. In a run through several islands a full gap is passed over, not cleared. False when it was refused. */
  function build(k: number, start: number, run = false): boolean {
    if (over.current) return false
    const old = now.current, p = press(b, old.v, k), to = b.gaps[k][0] === start ? b.gaps[k][1] : b.gaps[k][0]
    if (!p.ok) {
      if (p.why === 'cross') refuse([], p.gap, "Bridges can't cross.")
      else refuse(p.isles, -1, p.isles.length > 1 ? 'Neither of them has room.' : 'No room for another there.')
      return false
    }
    if (p.v[k] < old.v[k] && run) return true
    if (p.v[k]) { sfx.bridgeLay(p.v[k]); buzz(8); later(() => say(to, 'yay'), 0.16); feel({ yay: [start, to], runner: p.v[k] === 1 ? { from: start, to } : null }) } else sfx.retract()
    put({ v: p.v, from: old.from.map((x, o) => (o === k ? start : x)) })
    return true
  }
  const undo = () => { if (over.current) return; const last = hist.current.pop(); if (!last) return; sfx.retract(); now.current = last; setLaid(last); setMsg(''); setBeat(o => ({ ...QUIET, n: o.n })) }
  const finish = () => { const { first } = solve(b); if (first && !over.current) { setBeat(o => ({ ...QUIET, n: o.n })); put({ v: first, from: now.current.from }) } }

  // ---------- one finger ----------
  const spotOf = (e: PointerEvent) => { const q = svg.current!.getBoundingClientRect(), k = view.w / q.width; return { x: (e.clientX - q.left) * k - (view.w - w * S) / 2, y: (e.clientY - q.top) * k - 10 } }
  /** Which way the finger has gone from where it set off, as a gap or -1. */
  const aim = (d: Drag) => {
    const dx = d.x - d.sx, dy = d.y - d.sy
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 16) return -1
    return Math.abs(dx) > Math.abs(dy) ? toward(b, d.i, 0, Math.sign(dx)) : toward(b, d.i, Math.sign(dy), 0)
  }
  const other = (k: number, i: number) => (b.gaps[k][0] === i ? b.gaps[k][1] : b.gaps[k][0])
  const down = (i: number) => (e: PointerEvent) => {
    if (won || drag) return
    e.stopPropagation(); svg.current!.setPointerCapture(e.pointerId)
    const { x, y } = spotOf(e)
    say(i, 'hi'); setDrag({ i, id: e.pointerId, sx: x, sy: y, x, y, ran: false })
  }
  const move = (e: PointerEvent) => {
    if (drag?.id !== e.pointerId) return
    const d = { ...drag, ...spotOf(e) }, k = aim(d)
    if (k >= 0) {
      const o = other(k, d.i), a = P(b.isles[d.i]), c = P(b.isles[o]), flat = isFlat(b.isles, b.gaps[k])
      const gone = flat ? Math.abs(d.x - a.x) : Math.abs(d.y - a.y), all = Math.abs(c.x - a.x) + Math.abs(c.y - a.y), off = flat ? Math.abs(d.y - a.y) : Math.abs(d.x - a.x)
      // Reaching the next island lays the bridge there and then, and the same finger can go on from it.
      if (gone > all - 18 && off < 24) { setDrag(build(k, d.i, d.ran) ? { ...d, i: o, sx: c.x, sy: c.y, ran: true } : null); return }
    }
    setDrag(d)
  }
  const up = (e: PointerEvent) => {
    if (drag?.id !== e.pointerId) return
    const d = drag; setDrag(null)
    // A short pull still builds, as it does today, but not at the end of a run.
    if (d.ran || Math.hypot(d.x - d.sx, d.y - d.sy) < 18) return
    const k = aim(d)
    if (k >= 0) build(k, d.i); else refuse([d.i], -1, 'Nobody lives that way.')
  }

  const reach = drag ? aim(drag) : -1, target = drag && reach >= 0 ? other(reach, drag.i) : -1
  const moodOf = (i: number): Mood => won ? 'party' : beat.no.includes(i) ? 'no' : drag?.i === i ? 'held' : target === i ? 'ooh' : lost.has(i) ? 'lost' : beat.yay.includes(i) ? 'yay' : met[i] ? 'glad' : act(i) && i % 2 === tick % 2 ? 'want' : 'idle'
  const gaze = (i: number) => {
    if (won || drag?.i === i) return -1
    const c = P(b.isles[i])
    if (drag) return (Math.round(Math.atan2(drag.y - c.y, drag.x - c.x) / (Math.PI / 4)) + 8) % 8
    return act(i) ? (i * 3 + tick) % 8 : -1
  }
  const stars = Math.max(1, 3 - cuts), done = met.filter(Boolean).length

  return <>
    <div className="mb-2 flex items-center gap-3">
      <Mascot {...pi} size={56} />
      <p className="grid min-h-14 flex-1 items-center text-[15px] font-bold leading-snug" aria-live="polite">{msg || (v.some(Boolean) ? 'Who still needs company?' : 'Drag from one islander to the next. Keep going to build a whole run.')}</p>
    </div>
    <div className="mb-2 flex items-center justify-between text-sm font-bold text-muted">
      <span><b className="num text-ink">{done}</b>/{b.isles.length} happy</span><span className="num" aria-label={`Worth ${stars} stars`}>{'★'.repeat(stars)}{'☆'.repeat(3 - stars)}</span>
    </div>
    <div className="iv relative overflow-hidden rounded-3xl p-2" style={{ background: dark ? 'linear-gradient(#1d4a72,#12304f)' : 'linear-gradient(#a6e6ff,#58c1ee)', boxShadow: `0 6px 0 ${dark ? '#0a2138' : '#2589bd'}` }}>
      <svg aria-hidden className="iv-waves pointer-events-none absolute inset-y-0 left-0 h-full" style={{ width: 'calc(100% + 96px)' }}>
        <defs><pattern id="iv-w" width={96} height={74} patternUnits="userSpaceOnUse"><path d="M8 16q5 -5 10 0t10 0M58 52q5 -5 10 0t10 0" fill="none" stroke="#fff" strokeOpacity={dark ? 0.16 : 0.55} strokeWidth={2.5} strokeLinecap="round" /></pattern></defs>
        <rect width="100%" height="100%" fill="url(#iv-w)" />
      </svg>
      <div aria-hidden className="iv-boat pointer-events-none absolute inset-x-0" style={{ top: `${(Math.floor(h / 2) / h) * 100}%` }}>
        <svg width={38} height={38} viewBox="-19 -24 38 38" className="-translate-y-1/2"><path d="M-12 2h24l-5 8h-14z" fill="#ff6b6b" stroke="#d64545" strokeWidth={1.2} /><path d="M0 1v-19" stroke={WOOD} strokeWidth={2} /><path d="M1.5 -17l10 14h-10z" fill="#fff" /><path d="M-1.5 -13l-8 10h8z" fill="#ffe3ae" /></svg>
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-0 transition-opacity duration-1000" style={{ background: 'linear-gradient(#5b3f9e,#24305f)', opacity: won ? 0.62 : 0 }} />
      <svg ref={svg} viewBox={`${-(view.w - w * S) / 2} -10 ${view.w} ${view.h}`} className="relative block w-full touch-none select-none overflow-visible" onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)}
        role="group" aria-label={`Sea ${w} wide and ${h} tall with ${b.isles.length} islands`}
        onPointerDown={e => { const { x, y } = spotOf(e); if (!won) setFish({ x, y, n: tick + performance.now() }) }}>
        {b.gaps.map(([a, z], k) => {
          const p = P(b.isles[a]), q = P(b.isles[z]), flat = isFlat(b.isles, b.gaps[k])
          return <g key={k} onPointerDown={e => e.stopPropagation()} onClick={() => build(k, a)} style={{ cursor: won ? undefined : 'pointer' }}>
            <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={reach === k ? '#fff' : dark ? '#fff' : INK} strokeOpacity={reach === k ? 0.9 : dark ? 0.2 : 0.16} strokeWidth={reach === k ? 5 : 3} strokeDasharray="1 8" strokeLinecap="round" />
            <rect x={p.x + (flat ? 20 : -14)} y={p.y + (flat ? -14 : 20)} width={flat ? q.x - p.x - 40 : 28} height={flat ? 28 : q.y - p.y - 40} fill="transparent" />
          </g>
        })}
        {fish && !still && <Fish key={fish.n} x={fish.x} y={fish.y} />}
        <AnimatePresence>
          {b.gaps.map((_, k) => v[k] > 0 && <motion.g key={k} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} onPointerDown={e => e.stopPropagation()} onClick={() => build(k, b.gaps[k][0])} style={{ cursor: won ? undefined : 'pointer' }}><Planks b={b} k={k} n={v[k]} from={from[k]} hit={beat.gap === k} still={still} /></motion.g>)}
        </AnimatePresence>
        {b.gaps.map(([p, q], k) => v[k] > 0 && met[p] && met[q] && !lost.has(p) && <Trim key={k} b={b} k={k} lit={won} />)}
        {drag && reach >= 0 && <line x1={P(b.isles[drag.i]).x} y1={P(b.isles[drag.i]).y} x2={isFlat(b.isles, b.gaps[reach]) ? drag.x : P(b.isles[drag.i]).x} y2={isFlat(b.isles, b.gaps[reach]) ? P(b.isles[drag.i]).y : drag.y} stroke="#7b61ff" strokeWidth={8} strokeLinecap="round" opacity={0.6} />}
        {b.isles.map((x, i) => (
          <g key={i} transform={`translate(${P(x).x} ${P(x).y})`} onPointerDown={down(i)} style={{ cursor: won ? undefined : 'grab' }} role="img" aria-label={`Row ${x[0] + 1}, column ${x[1] + 1}: wants ${x[2]}, has ${deg[i]}${lost.has(i) ? ', cut off' : ''}`}>
            <circle r={25} fill="transparent" />
            {lost.has(i) && <circle r={25.5} fill="none" stroke={PALETTE.coral[0]} strokeWidth={3} strokeDasharray="6 5" />}
            <One look={look} i={i} n={x[2]} got={deg[i]} mood={moodOf(i)} g={gaze(i)} act={act(i)} delay={SET_OFF + walk.indexOf(i) * STEP} beat={won ? -1e6 : beat.no.includes(i) || beat.yay.includes(i) ? beat.n : act(i) ? -tick : 0} />
          </g>
        ))}
        <AnimatePresence>{beat.runner && !still && !won && <Runner key={beat.n} look={look} i={beat.runner.from} from={P(b.isles[beat.runner.from])} to={P(b.isles[beat.runner.to])} />}</AnimatePresence>
        {won && !still && (
          <motion.g initial={{ x: P(b.isles[walk[0]]).x, y: P(b.isles[walk[0]]).y, opacity: 0 }} animate={{ x: walk.map(i => P(b.isles[i]).x), y: walk.map(i => P(b.isles[i]).y), opacity: 1 }}
            transition={{ duration: Math.max(0.1, (walk.length - 1) * STEP), delay: SET_OFF, ease: 'linear', opacity: { duration: 0.1, delay: SET_OFF - 0.1 } }}><TinyPi /></motion.g>
        )}
      </svg>
    </div>
    <div className="mt-5 grid grid-cols-2 gap-3">
      <Btn tone="white" depth={5} silent className="px-3 text-base" disabled={won || !v.some(Boolean)} onClick={undo}>Undo</Btn>
      <Btn tone="mint" depth={5} className="px-3 text-base" onClick={onNext}>Next board</Btn>
    </div>
    {!won && <div className="mt-3 flex justify-center"><Chip on={false} tone="sun" onClick={finish}>Skip to the ending</Chip></div>}
  </>
}

/** Every mood up close, so the faces can be judged without playing to each moment. */
function Meet({ look }: { look: Look }) {
  const [mood, setMood] = useState<Mood>('idle')
  const [n, setN] = useState(0)
  return (
    <Card className="mt-6">
      <p className="mb-3 text-center font-display text-lg font-bold">Meet them</p>
      <div className="mb-3 flex flex-wrap justify-center gap-1.5">{MOODS.map(m => <Chip key={m.v} on={mood === m.v} tone="violet" onClick={() => { setMood(m.v); setN(x => x + 1) }}>{m.label}</Chip>)}</div>
      <div className="iv grid grid-cols-3 gap-2 sm:grid-cols-6">
        {Array.from({ length: 18 }, (_, i) => <svg key={i} viewBox="-29 -36 58 66" className="block w-full overflow-visible rounded-2xl" style={{ background: '#7fd3f5' }} aria-hidden>
          <One look={look} i={i} n={(i % 5) + 1} got={mood === 'glad' || mood === 'party' || mood === 'lost' ? (i % 5) + 1 : i % 2 ? 1 : 0} mood={mood} g={mood === 'ooh' ? 0 : -1} act={mood === 'idle'} delay={(i % 6) * 0.1} beat={n} />
        </svg>)}
      </div>
    </Card>
  )
}

const LOOKS: { v: Look; label: string }[] = [{ v: 'villagers', label: 'A Villagers' }, { v: 'animals', label: 'B Animals' }, { v: 'turtles', label: 'C Turtles' }]

export default function IslandsVillagers() {
  const [look, setLook] = useState<Look>('animals')
  const [level, setLevel] = useState<LevelId>('Easy')
  const [n, setN] = useState(0)
  const all = BOARDS[level].all, b = useMemo(() => netFrom(all[n % all.length]), [all, n])
  return (
    <div className="mx-auto max-w-xl">
      <style>{CSS}</style>
      <PageTitle title="Islands" sub="Someone lives here now." back="/lab" />
      <div className="mb-3 flex justify-center"><Segmented value={look} onChange={setLook} options={LOOKS} /></div>
      <div className="mb-3 flex justify-center"><Segmented value={level} onChange={l => { setLevel(l); setN(0) }} options={LEVELS.map(l => ({ v: l, label: l }))} /></div>
      <Game key={`${level}${n}`} look={look} level={level} b={b} onNext={() => setN(x => x + 1)} />
      <Meet look={look} />
    </div>
  )
}
