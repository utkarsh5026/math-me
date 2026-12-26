import { memo, type ReactNode } from 'react'
import { palOf, type Pal as Looks } from '../lib/pals'
import { Icon, type IconName } from './icons'
import { PALETTE, type Tone } from './ui'

/**
 * A game as a little character, for the toy box: its colour, a body and face
 * of its own (src/lib/pals.ts says whose is whose), and its icon on a badge so
 * it is still easy to tell what it is.
 */

/** awake: waiting. blink, look: small signs of life. found: the search found it. fall: dropping out of the box. */
export type PalMood = 'awake' | 'blink' | 'look' | 'found' | 'fall'

const INK = '#2a1f5c'
const line = (d: string, w = 2.8, c = INK) => <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />

// ---------- bodies, drawn in a 60 by 60 box around (30, 33) ----------
const BODY: Record<Looks['body'], { d: string; puff?: number }> = {
  ball: { d: 'M30 11a22 22 0 1 0 0 44a22 22 0 1 0 0-44z' },
  block: { d: 'M22 12h16q13 0 13 13v16q0 13-13 13H22Q9 54 9 41V25Q9 12 22 12z' },
  egg: { d: 'M30 9c12 0 20 14 20 26a20 19.5 0 0 1-40 0C10 23 18 9 30 9z' },
  gumdrop: { d: 'M30 10c13 0 20 10 21 24l1 13q0 7-7 7H15q-7 0-7-7l1-13C10 20 17 10 30 10z' },
  hex: { d: 'M30 16l15 8.5v17L30 50 15 41.5v-17z', puff: 10 },
  drop: { d: 'M30 6c3 8 21 17 21 29a21 19.5 0 0 1-42 0C9 23 27 14 30 6z' },
  cloud: { d: 'M17 54A10.5 10.5 0 0 1 11 35A11 11 0 0 1 18 18A13 13 0 0 1 41 17A11.5 11.5 0 0 1 49 35A10.5 10.5 0 0 1 43 54z' },
  bean: { d: 'M20 12c10-5 25-1 29 10 3 9-1 13 1 21 1 8-7 12-18 11C17 54 8 48 8 35 8 24 12 16 20 12z' },
}

/** Something on the head. Drawn behind the body, so it grows out of it, unless it is worn in front. */
const top = (t: Looks['top'], face: string, side: string): { back?: ReactNode; front?: ReactNode } => {
  const f = (d: string, fill = face) => <path d={d} fill={fill} stroke={side} strokeWidth="2" strokeLinejoin="round" />
  switch (t) {
    case 'cat': return { back: <>{f('M11 26L11 5l15 9z')}{f('M49 26L49 5l-15 9z')}</> }
    case 'bear': return { back: <>{[13, 47].map(x => <g key={x}><circle cx={x} cy="14" r="8" fill={face} stroke={side} strokeWidth="2" /><circle cx={x} cy="14" r="3.5" fill={side} /></g>)}</> }
    case 'bunny': return { back: <>{f('M20 18C11 6 13-9 19-8s8 14 7 24z')}{f('M40 18c9-12 7-27 1-26s-8 14-7 24z')}</> }
    case 'horns': return { back: <>{f('M12 22C5 16 5 8 8 3c3 6 8 8 14 10z', '#fff3d6')}{f('M48 22c7-6 7-14 4-19-3 6-8 8-14 10z', '#fff3d6')}</> }
    case 'antenna': return { back: <>{line('M30 14V0', 3, side)}<circle cx="30" cy="-3" r="4.5" fill="#ffc83d" stroke="#d99a00" strokeWidth="1.5" /></> }
    case 'feelers': return { back: <>{line('M24 14Q22 3 13 1M36 14Q38 3 47 1', 2.8, side)}<circle cx="12" cy="1" r="3.4" fill={side} /><circle cx="48" cy="1" r="3.4" fill={side} /></> }
    case 'tuft': return { back: line('M30 13Q28 3 20 3M30 13V-1M30 13Q32 3 40 3', 4, side) }
    case 'leaf': return { back: <>{line('M30 13Q30 6 33 2', 3, '#138a66')}<path d="M33 3Q36-8 49-5Q47 6 33 3z" fill="#22c493" stroke="#138a66" strokeWidth="1.8" /></> }
    case 'fuse': return { back: <>{line('M34 13Q36 3 44 2', 3.5, '#8a7a5c')}<path d="M46-6l1.5 4.500L52 0l-4 2.5 1 5-4-3-4 2 1.5-4.500L39-1l5-.5z" fill="#ffc83d" stroke="#d6702e" strokeWidth="1.2" strokeLinejoin="round" /></> }
    case 'crown': return { front: <path d="M17 14L15-2l8 6 7-9 7 9 8-6-2 16q-13-4-26 0z" fill="#ffc83d" stroke="#d99a00" strokeWidth="2" strokeLinejoin="round" /> }
    case 'party': return { front: <><path d="M21 13L31-9l9 22q-9-4-19 0z" fill="#fff" stroke={side} strokeWidth="2" strokeLinejoin="round" />{line('M25 5l11 3M28-2l6 2', 2.5, '#ff6b6b')}<circle cx="31" cy="-9" r="3.2" fill="#ffc83d" /></> }
    case 'phones': return { front: <>{line('M9 31C5 1 55 1 51 31', 4, INK)}{[8, 52].map(x => <rect key={x} x={x - 4} y="26" width="8" height="14" rx="4" fill="#fff" stroke={INK} strokeWidth="2" />)}</> }
    case 'bow': return { front: <><path d="M42 12L31 5v14zM42 12l11-7v14z" fill="#fff" stroke={side} strokeWidth="2" strokeLinejoin="round" /><circle cx="42" cy="12" r="3.2" fill={side} /></> }
    case 'cap': return { front: <><path d="M13 20Q14 3 30 3t17 17z" fill={side} />{line('M12 20h42', 4.5, side)}<circle cx="30" cy="3" r="2.5" fill="#fff" /></> }
    case 'spikes': return { back: f('M10 26L4 14l11 2 2-13 9 9 4-15 4 15 9-9 2 13 11-2-6 12z', side) }
    default: return {}
  }
}

// ---------- faces ----------
type At = { x: number; r: number }
const PAIR: Record<Exclude<Looks['eyes'], 'dots' | 'one' | 'three'>, [At, At]> = {
  round: [{ x: 22, r: 6 }, { x: 38, r: 6 }], big: [{ x: 21.5, r: 7.8 }, { x: 38.5, r: 7.8 }], sleepy: [{ x: 22, r: 6.5 }, { x: 38, r: 6.5 }],
  side: [{ x: 22, r: 6.5 }, { x: 38, r: 6.5 }], odd: [{ x: 21, r: 8.5 }, { x: 39, r: 5 }], specs: [{ x: 21, r: 4 }, { x: 39, r: 4 }],
  brave: [{ x: 22, r: 6.2 }, { x: 38, r: 6.2 }], lashes: [{ x: 22, r: 6 }, { x: 38, r: 6 }], wide: [{ x: 17, r: 5.8 }, { x: 43, r: 5.8 }],
}
const eyesAt = (e: Looks['eyes']): At[] => e === 'one' ? [{ x: 30, r: 10 }] : e === 'three' ? [{ x: 15.5, r: 5 }, { x: 30, r: 6 }, { x: 44.5, r: 5 }] : e === 'dots' ? [{ x: 21, r: 3 }, { x: 39, r: 3 }] : PAIR[e]
const Y = 30

function Eyes({ eyes, mood, face, side }: { eyes: Looks['eyes']; mood: PalMood; face: string; side: string }) {
  const at = eyesAt(eyes)
  const arc = (a: At) => Math.max(4.5, a.r * 0.8)
  const frames = eyes === 'specs' && <>{at.map(a => <circle key={a.x} cx={a.x} cy={Y} r="8" fill={mood === 'found' ? 'none' : '#ffffffaa'} stroke={INK} strokeWidth="2.4" />)}{line(`M29 ${Y}h2`, 2.4)}</>
  if (mood === 'found') return <>{frames}{at.map(a => <g key={a.x}>{line(`M${a.x - arc(a)} ${Y + 2}q${arc(a)}-${arc(a) * 1.7} ${arc(a) * 2} 0`, 3)}</g>)}</>
  if (mood === 'blink') return <>{frames}{at.map(a => <g key={a.x}>{line(`M${a.x - arc(a)} ${Y}q${arc(a)} 3 ${arc(a) * 2} 0`)}</g>)}</>
  const scared = mood === 'fall'
  const dx = mood === 'look' ? -0.32 : eyes === 'side' && !scared ? 0.4 : 0
  if (eyes === 'dots' && !scared) return <>{at.map(a => <g key={a.x}><circle cx={a.x + dx * 6} cy={Y} r="3.4" fill={INK} /><circle cx={a.x + 1.2 + dx * 6} cy={Y - 1.2} r="1.1" fill="#fff" /></g>)}</>
  return (
    <>
      {frames}
      {at.map((a, i) => {
        const r = scared ? Math.max(a.r, 6) : a.r, p = scared ? 1.8 : eyes === 'specs' ? 2.6 : r * 0.55
        return (
          <g key={a.x}>
            <circle cx={a.x} cy={Y} r={r} fill="#fff" />
            <circle cx={a.x + dx * r} cy={Y + (scared ? 0 : 0.5)} r={p} fill={INK} />
            {!scared && <circle cx={a.x + dx * r + p * 0.35} cy={Y - p * 0.35} r={p * 0.33} fill="#fff" />}
            {eyes === 'sleepy' && !scared && <><path d={`M${a.x - r - 0.5} ${Y}a${r + 0.5} ${r + 0.5} 0 0 1 ${2 * r + 1} 0z`} fill={face} />{line(`M${a.x - r} ${Y}h${2 * r}`, 2.4)}</>}
            {eyes === 'brave' && line(i ? `M${a.x - 6} ${Y - 6}l11-4` : `M${a.x - 5} ${Y - 10}l11 4`, 3)}
            {eyes === 'lashes' && line(i ? `M${a.x + 4} ${Y - 5}l4-3M${a.x + 6} ${Y - 1.5}l4-1` : `M${a.x - 4} ${Y - 5}l-4-3M${a.x - 6} ${Y - 1.5}l-4-1`, 2)}
            {eyes === 'one' && !scared && <circle cx={a.x} cy={Y} r={r + 1} fill="none" stroke={side} strokeWidth="2" />}
          </g>
        )
      })}
    </>
  )
}

const TOOTH = { fill: '#fff', stroke: INK, strokeWidth: 1.2 }
const MOUTH: Record<Looks['mouth'], ReactNode> = {
  smile: line('M24 42q6 5 12 0'),
  grin: <path d="M22 41h16q-1 9-8 9t-8-9z" fill={INK} />,
  oh: <ellipse cx="30" cy="44" rx="3.2" ry="3.8" fill={INK} />,
  tongue: <>{line('M23 41q7 5 14 0')}<path d="M29 43.500h7v2.500a3.5 3.5 0 0 1-7 0z" fill="#ff6b8b" stroke={INK} strokeWidth="1.5" /></>,
  flat: line('M25 43h10'),
  smirk: line('M24 43q8 3 13-3'),
  kitty: line('M22 41q4 5 8 0q4 5 8 0', 2.6),
  tooth: <>{line('M22 42q8 4 16 0')}<path d="M32 43.200l5-1.2-1.5 6z" {...TOOTH} /></>,
  wobble: line('M21 44q3-4 6 0t6 0t6 0', 2.6),
}
const YAY = <path d="M21 39h18q-1 11-9 11t-9-11z" fill={INK} />, EEK = <ellipse cx="30" cy="45" rx="4" ry="4.5" fill={INK} />

/** The character on its own, with its icon on a badge if it has one. The box leaves room above the body for ears and hats. */
export const Pal = memo(function Pal({ to, tone, icon, mood = 'awake', size = 54 }: { to: string; tone: Tone; icon?: IconName; mood?: PalMood; size?: number }) {
  const [face, side, text] = PALETTE[tone]
  const p = palOf(to), b = BODY[p.body], hat = top(p.top, face, side)
  const skin = (c: string) => <path d={b.d} fill={c} stroke={b.puff ? c : 'none'} strokeWidth={b.puff ?? 0} strokeLinejoin="round" />
  return (
    <svg aria-hidden width={size} height={size} viewBox="-7 -14 75 75" overflow="visible">
      {hat.back}
      <g transform="translate(0 3)">{skin(side)}</g>
      {skin(face)}
      {mood === 'found' && <g fill="#ff6b8b" opacity=".55"><ellipse cx="14.5" cy="38" rx="4" ry="2.6" /><ellipse cx="45.5" cy="38" rx="4" ry="2.6" /></g>}
      <Eyes eyes={p.eyes} mood={mood} face={face} side={side} />
      {mood === 'found' ? YAY : mood === 'fall' ? EEK : MOUTH[p.mouth]}
      {hat.front}
      {icon && <>
        <circle cx="53" cy="47" r="11" fill="#fff" stroke={side} strokeWidth="2" />
        <g transform="translate(45 39)" color={text === '#ffffff' ? side : text}><Icon name={icon} size={16} weight={2.6} /></g>
      </>}
    </svg>
  )
})
