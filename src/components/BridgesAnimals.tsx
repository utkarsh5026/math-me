import { memo } from 'react'
import { motion } from 'motion/react'
import './bridges.css'

/**
 * Who lives on Bridges' islands. Each island is an animal's face with its
 * number on a bib, and no two on a board look the same: twelve animals, a
 * second coat for the next six, and eighteen pairs of eyes and mouths.
 *
 * A face only ever shows what is already on the board, or where the finger is.
 * It never looks towards the right move, or it would give the answer away.
 * The moves are in bridges.css, and each plays once.
 */

export const INK = '#2a1f5c', WOOD = '#8a3f12'
const CREAM = '#fffaf0', BLUSH = '#ff6b8b'

/**
 * idle: waiting. want: waving for a bridge. held: you picked it up. ooh: you are reaching for it. yay: a bridge just
 * landed. glad: it has all its bridges. no: it can't take that one. lost: its group is cut off. party: everyone is linked.
 */
export type Mood = 'idle' | 'want' | 'held' | 'ooh' | 'yay' | 'glad' | 'no' | 'lost' | 'party'
type EyeKind = 'round' | 'big' | 'odd' | 'sleepy' | 'specs' | 'brave' | 'lashes' | 'wide' | 'dots'
type MouthKind = 'smile' | 'grin' | 'tongue' | 'kitty' | 'tooth' | 'smirk' | 'oh'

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

// ---------- faces, drawn in a 60 by 60 box around (30, 33), like Pal.tsx ----------

const line = (d: string, w = 2.8, c = INK) => <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
const EYES: Record<EyeKind, readonly (readonly [x: number, r: number])[]> = {
  round: [[21.5, 6.4], [38.5, 6.4]], big: [[21, 8.2], [39, 8.2]], odd: [[20.5, 8.8], [39, 5.4]], sleepy: [[21.5, 6.8], [38.5, 6.8]], specs: [[20.5, 4.6], [39.5, 4.6]],
  brave: [[21.5, 6.6], [38.5, 6.6]], lashes: [[21.5, 6.4], [38.5, 6.4]], wide: [[17, 6.2], [43, 6.2]], dots: [[21, 3.6], [39, 3.6]],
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
      : mood === 'no' ? <>{line(`M${at[0][0] - 5} ${Y - 5}l9 5-9 5`, 3.2)}{line(`M${at[1][0] + 5} ${Y - 5}l-9 5 9 5`, 3.2)}</>
      : <g className="isle-lid">{at.map(([x, r0], e) => {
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
    {sad && <>{line(`M${at[0][0] - 6} ${Y - 8}l10-5`, 3)}{line(`M${at[1][0] + 6} ${Y - 8}l-10-5`, 3)}</>}
    {mood === 'ooh' && <>{line(`M${at[0][0] - 4} ${Y - 12}q4-3 8 0`, 2.6)}{line(`M${at[1][0] - 4} ${Y - 12}q4-3 8 0`, 2.6)}</>}
    {sad && <path className="isle-tear" d="M46 37q4.5 6 0 8.500q-4.5-2.5 0-8.500z" fill="#6fd3ff" stroke="#2a9fd6" strokeWidth={1.2} />}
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
    <g className={mood === 'yay' || mood === 'party' || mood === 'held' ? 'isle-ears' : undefined}>{back}</g>
    <ellipse cx={30} cy={36} rx={25} ry={22} fill={side} /><ellipse cx={30} cy={33} rx={25} ry={22} fill={face} />
    <g transform="translate(0 -8)">{front}{whiskers}<Face i={i} eyes={EYE_ORDER[i % 18]} mouth={MOUTH_ORDER[i % 18]} mood={mood} g={g} lid={face} beak={kind === 'chick' || kind === 'penguin'} />{nose}</g>
  </>
}

// ---------- an island ----------

/** What grows once an island has all its bridges, so a finished board is a different place each time. */
function Garden({ i }: { i: number }) {
  const k = i % 6
  return <g className="isle-grow">
    {k === 0 && <g fill="none" strokeLinecap="round" transform="translate(-15 -2)"><path d="M0 4Q2 -4 0 -10" stroke={WOOD} strokeWidth={3} /><path d="M0 -10q-8 -4 -10 2M0 -10q8 -4 10 2M0 -10q-3 -8 -8 -6M0 -10q3 -8 8 -6" stroke="#138a66" strokeWidth={3} /></g>}
    {k === 1 && <g transform="translate(-16 -1)"><path d="M-6 3h12v-7h-12z" fill="#fff3d6" stroke={WOOD} strokeWidth={1.2} /><path d="M-8.5 -4L0 -12l8.5 8z" fill="#ff6b6b" stroke="#d64545" strokeWidth={1.2} strokeLinejoin="round" /><path d="M-1.7 3v-4.500h3.400V3z" fill={WOOD} /></g>}
    {k === 2 && <g transform="translate(-16 0)"><path d="M0 4V-9" stroke="#8a7a5c" strokeWidth={1.8} /><path d="M-9 -7q9 -11 18 0z" fill="#ff8fb8" stroke="#d65a8a" strokeWidth={1.2} /><path d="M-3 -7.500q3 -7 6 0" fill="#fff" /></g>}
    {k === 3 && <g transform="translate(-16 1)"><path d="M-3.5 3l1.5 -13h4l1.5 13z" fill="#fff" stroke="#9fb7d6" strokeWidth={1} /><path d="M-3 -2h6l.4 3h-6.800z" fill="#ff6b6b" /><rect x={-2.8} y={-14} width={5.6} height={4} rx={1} fill="#ffc83d" stroke="#d99a00" strokeWidth={1} /></g>}
    {k === 4 && <g transform="translate(-16 1)"><path d="M0 3v-5" stroke={WOOD} strokeWidth={3} /><circle cx={0} cy={-7} r={6.5} fill="#22c493" stroke="#138a66" strokeWidth={1.2} />{[[-2, -9], [2.5, -6], [-1.5, -4.5]].map(([x, y]) => <circle key={x} cx={x} cy={y} r={1.5} fill="#ff6b6b" />)}</g>}
    {k === 5 && <g transform="translate(-16 1)"><path d="M-7 3L0 -9l7 12z" fill="#7b61ff" stroke="#4a2fc4" strokeWidth={1.2} strokeLinejoin="round" /><path d="M-2.5 3L0 -4l2.5 7z" fill="#ffe3ae" /></g>}
  </g>
}

/** A slightly lumpy circle, a different one for each island. */
function coast(i: number, r: number) {
  const at = (k: number) => { const a = (k / 9) * 2 * Math.PI, q = r * (1 + 0.055 * Math.sin(i * 7.3 + k * 2.9)); return [Math.cos(a) * q, Math.sin(a) * q] as const }
  const mid = (k: number) => { const [x, y] = at(k), [u, v] = at(k + 1); return `${((x + u) / 2).toFixed(1)} ${((y + v) / 2).toFixed(1)}` }
  return `M${mid(8)}${Array.from({ length: 9 }, (_, k) => `Q${at(k)[0].toFixed(1)} ${at(k)[1].toFixed(1)} ${mid(k)}`).join('')}z`
}

/** Pips along the bottom, one for each bridge wanted, filled as they land. */
const Pips = ({ n, got }: { n: number; got: number }) => <>{Array.from({ length: n }, (_, k) => {
  const a = Math.PI / 2 - (k - (n - 1) / 2) * Math.min(0.42, 2.9 / n)
  return <circle key={k} cx={Math.cos(a) * 13.6} cy={10 + Math.sin(a) * 13.6} r={2.2} fill={k < got ? '#22c493' : '#fff'} stroke={INK} strokeWidth={1} />
})}</>

interface IslanderProps { i: number; n: number; got: number; mood: Mood; g: number; act: boolean; delay: number; beat: number }
/** An island and whoever lives on it. Redrawn only when something about it changes. A new `beat` replays its move. */
export const Islander = memo(function Islander({ i, n, got, mood, g, act, delay, beat }: IslanderProps) {
  const met = got === n
  const move = mood === 'no' ? 'isle-no' : mood === 'yay' || mood === 'party' ? 'isle-hop' : mood === 'held' ? 'isle-squash' : act ? 'isle-bob' : undefined
  return <>
    <path d={coast(i, 25.5)} fill="#fff" opacity={0.55} />
    <path d={coast(i, 22)} fill={met ? '#3aa566' : '#d99a4a'} transform="translate(0 3)" /><path d={coast(i, 22)} fill={met ? '#7bdc9a' : '#ffe0a3'} />
    <g key={beat} className={move} style={mood === 'party' ? { animationDelay: `${delay}s` } : undefined}>
      <g transform="translate(-20.4 -26.5) scale(.68)"><g className={act ? 'isle-blink' : undefined}><Animal i={i} mood={mood} g={g} /></g></g>
    </g>
    {met && <g transform="translate(-7 9) scale(.85)"><Garden i={i} /></g>}
    <circle cy={11} r={10.8} fill={met ? '#138a66' : WOOD} /><circle cy={10} r={10.4} fill={CREAM} />
    <text y={15.8} textAnchor="middle" fontSize={17} fontWeight={700} fill={INK} className="num pointer-events-none">{n}</text>
    <Pips n={n} got={got} />
  </>
})

/** A neighbour running across a new bridge, and back. */
export function Runner({ i, from, to }: { i: number; from: { x: number; y: number }; to: { x: number; y: number } }) {
  return (
    <motion.g initial={{ x: from.x, y: from.y - 6, opacity: 1 }} animate={{ x: [from.x, to.x, to.x, from.x], y: [from.y - 6, to.y - 6, to.y - 6, from.y - 6], opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.3, times: [0, 0.4, 0.6, 1], ease: 'easeInOut' }}>
      <g className="isle-trot"><g transform="translate(-8.4 -12) scale(.28)"><Animal i={i} mood="yay" g={-1} /></g></g>
    </motion.g>
  )
}

/** Pi, small enough for a bridge. */
export const TinyPi = () => <g><circle cy={1.5} r={12} fill="#e8628f" /><circle r={12} fill="#ff8fb8" />{line('M-6 -8q3 -3 5 0q3 -4 6 0M-10 -2q-1 -4 3 -4M10 -2q1 -4 -3 -4', 1.6, '#e8628f')}{line('M-6 0q2.5 -4 5 0M1.5 0q2.5 -4 5 0', 2)}<path d="M-4 3.500h8.500q-.5 5 -4.250 5t-4.250 -5z" fill={INK} /><path d="M-5 -10L0 -21l5 11z" fill="#7b61ff" /><circle cy={-21} r={2.2} fill="#ffc83d" /></g>

export const Fish = ({ x, y }: { x: number; y: number }) => <g transform={`translate(${x} ${y})`}><ellipse className="isle-ring" rx={11} ry={4} fill="none" stroke="#fff" strokeWidth={2} /><g className="isle-leap"><ellipse rx={8} ry={5} fill="#ffa76b" /><path d="M-7 0l-6 -4.500v9z" fill="#d6702e" /><circle cx={3.5} cy={-1} r={1.3} fill={INK} /></g></g>
