import { memo, type ReactNode } from 'react'
import { PALETTE } from './ui'

/**
 * The little hexagon folk who hold hands across the pond. Drawn
 * around 0, 0 in board units, about 38 across. Your crew is yellow and no two
 * neighbours share a face; every rival brings a crew of their own colour that
 * wears something of theirs.
 */

export type CrewId = 'you' | 'pip' | 'dash' | 'swipe' | 'twins' | 'hoot' | 'pi'
export const CREW: Record<CrewId, { face: string; side: string; light: string }> = {
  you: { face: PALETTE.sun[0], side: PALETTE.sun[1], light: '#ffe08a' },
  pip: { face: '#b7e98f', side: '#6fae45', light: '#dcf7c6' },
  dash: { face: PALETTE.pink[0], side: PALETTE.pink[1], light: '#ffc4da' },
  swipe: { face: PALETTE.mint[0], side: PALETTE.mint[1], light: '#8fe9cc' },
  twins: { face: PALETTE.coral[0], side: PALETTE.coral[1], light: '#ffb0b0' },
  hoot: { face: '#b9a4ff', side: '#7f66dd', light: '#ded3ff' },
  pi: { face: PALETTE.violet[0], side: PALETTE.violet[1], light: '#b3a3ff' },
}

const INK = '#2a1f5c'
const S = (d: string, w = 1.9, c = INK) => <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />

type Eyes = 'round' | 'big' | 'one' | 'sleepy' | 'specs' | 'dots' | 'odd'
type Mouth = 'smile' | 'grin' | 'tongue' | 'smirk' | 'tooth' | 'kitty'
type Top = 'none' | 'tuft' | 'leaf' | 'bow' | 'cat' | 'bear' | 'cap' | 'antenna' | 'bunny' | 'mask' | 'owl' | 'crown' | 'capback'
const YOURS: readonly [Top, Eyes, Mouth][] = [
  ['tuft', 'round', 'smile'], ['cat', 'big', 'kitty'], ['none', 'one', 'grin'], ['leaf', 'round', 'tongue'], ['bear', 'dots', 'smile'], ['bow', 'big', 'tooth'],
  ['cap', 'sleepy', 'smirk'], ['none', 'specs', 'smile'], ['antenna', 'odd', 'grin'], ['cat', 'dots', 'tooth'], ['tuft', 'big', 'grin'], ['none', 'round', 'kitty'],
  ['bow', 'one', 'tongue'], ['leaf', 'sleepy', 'smile'], ['bear', 'specs', 'grin'], ['cap', 'big', 'tongue'],
]
const THEIRS: Record<Exclude<CrewId, 'you'>, readonly [Top, Eyes, Mouth][]> = {
  pip: [['tuft', 'big', 'smile'], ['tuft', 'round', 'tongue'], ['leaf', 'big', 'grin'], ['tuft', 'odd', 'smile']],
  dash: [['bunny', 'round', 'tooth'], ['bunny', 'sleepy', 'smirk'], ['bunny', 'dots', 'grin'], ['bunny', 'one', 'smile']],
  swipe: [['mask', 'round', 'smirk'], ['mask', 'sleepy', 'grin'], ['mask', 'big', 'kitty'], ['mask', 'odd', 'smirk']],
  twins: [['cap', 'round', 'grin'], ['capback', 'round', 'grin'], ['cap', 'big', 'tooth'], ['capback', 'big', 'tooth']],
  hoot: [['owl', 'specs', 'smirk'], ['owl', 'big', 'smile'], ['owl', 'sleepy', 'smirk'], ['owl', 'specs', 'smile']],
  pi: [['none', 'round', 'smirk'], ['antenna', 'big', 'grin'], ['cat', 'one', 'tooth'], ['none', 'odd', 'tongue'], ['leaf', 'dots', 'kitty'], ['bear', 'sleepy', 'smirk']],
}

function Topper({ top, face, side, light }: { top: Top; face: string; side: string; light: string }) {
  const f = (d: string, fill = face) => <path d={d} fill={fill} stroke={side} strokeWidth="1.5" strokeLinejoin="round" />
  switch (top) {
    case 'tuft': return S('M0 -15Q-2 -22 -7 -21M0 -15V-24M0 -15Q2 -22 7 -21', 2.6, side)
    case 'leaf': return <>{S('M0 -15Q0 -20 2 -22', 2, '#138a66')}<path d="M2 -22Q4 -29 13 -27Q11 -20 2 -22z" fill="#22c493" stroke="#138a66" strokeWidth="1.2" /></>
    case 'cat': return <>{f('M-15 -8L-13 -22L-3 -15z')}{f('M15 -8L13 -22L3 -15z')}</>
    case 'bear': return <>{[-11, 11].map(x => <g key={x}><circle cx={x} cy="-15" r="5" fill={face} stroke={side} strokeWidth="1.5" /><circle cx={x} cy="-15" r="2.2" fill={side} /></g>)}</>
    case 'bunny': return <>{f('M-8 -13C-13 -21 -12 -31 -8 -30s5 10 5 16z')}{f('M8 -13C13 -21 12 -31 8 -30s-5 10 -5 16z')}{S('M-8 -26v8M8 -26v8', 2, light)}</>
    case 'antenna': return <>{S('M0 -15V-22', 2, side)}<circle cy="-24" r="3" fill="#ff6b6b" stroke={side} strokeWidth="1" /></>
    case 'owl': return <>{f('M-16 -7L-17 -20L-5 -15z')}{f('M16 -7L17 -20L5 -15z')}</>
    default: return null
  }
}
/** Worn in front of the face. */
function Worn({ top, side, light }: { top: Top; side: string; light: string }) {
  switch (top) {
    case 'bow': return <><path d="M8 -14l-7 -5v9zM8 -14l7 -4v9z" fill="#ff6b8b" stroke={INK} strokeWidth="1.1" strokeLinejoin="round" /><circle cx="8" cy="-14" r="2" fill="#fff" /></>
    case 'cap': return <><path d="M-11 -10Q-10 -21 0 -21T11 -10z" fill="#6fd3ff" stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />{S('M-11 -10H17', 2.6, '#2a9fd6')}</>
    case 'capback': return <><path d="M-11 -10Q-10 -21 0 -21T11 -10z" fill="#ffc83d" stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />{S('M11 -10H-17', 2.6, '#d99a00')}</>
    case 'crown': return <path d="M-9 -12L-11 -22L-4 -17L0 -24L4 -17L11 -22L9 -12z" fill="#ffc83d" stroke="#d99a00" strokeWidth="1.3" strokeLinejoin="round" />
    case 'owl': return <path d="M-2.5 5h5L0 9.500z" fill="#ffa76b" stroke={INK} strokeWidth="1" strokeLinejoin="round" />
    case 'mask': return S('M-8 -13q8 -4 16 0', 1.6, light)
    default: return <g stroke={side} />
  }
}

export type FolkMood = 'calm' | 'joy' | 'gasp' | 'sad' | 'sleep' | 'sly' | 'think' | 'dizzy' | 'wink' | 'yawn' | 'blep' | 'talk'
const AT: Record<Eyes, readonly [number, number][]> = { round: [[-6.4, 4.6], [6.4, 4.6]], big: [[-6.8, 5.8], [6.8, 5.8]], one: [[0, 7.4]], sleepy: [[-6.4, 5], [6.4, 5]], specs: [[-6.6, 3.2], [6.6, 3.2]], dots: [[-6.2, 0], [6.2, 0]], odd: [[-6.8, 6.4], [6.6, 3.8]] }

function Face({ eyes, mouth, mood, lx, ly, skin, blink, lid = INK }: { eyes: Eyes; mouth: Mouth; mood: FolkMood; lx: number; ly: number; skin: string; blink: number; lid?: string }) {
  const at = AT[eyes], Y = -2.5
  if (mood === 'joy') return <>{at.map(([x]) => <g key={x}>{S(`M${x - 3.8} ${Y + 1.5}q3.8 -6 7.6 0`, 2.2, lid)}</g>)}<path d="M-6 4h12q-.6 7.500 -6 7.500t-6 -7.500z" fill="#8a2b57" stroke={INK} strokeWidth="1.3" strokeLinejoin="round" /><g fill="#ff5f87" opacity=".5"><ellipse cx="-11" cy="4" rx="2.8" ry="1.8" /><ellipse cx="11" cy="4" rx="2.8" ry="1.8" /></g></>
  if (mood === 'sleep') return <>{at.map(([x]) => <g key={x}>{S(`M${x - 3.5} ${Y}q3.5 2.800 7 0`, 1.9, lid)}</g>)}<circle cy="6" r="1.8" fill={INK} /></>
  if (mood === 'dizzy') return <>{[-6.6, 6.6].map(x => <g key={x}>{S(`M${x - 3} ${Y - 3}l6 6m0 -6l-6 6`, 2.1, lid)}</g>)}{S('M-6 7q2 -3 4 0t4 0t4 0', 1.8)}</>
  if (mood === 'yawn') return <>{at.map(([x]) => <g key={x}>{S(`M${x - 3.5} ${Y}q3.5 -2.600 7 0`, 1.9, lid)}</g>)}<g className="hx-yawn"><ellipse cy="6.500" rx="4" ry="5" fill="#8a2b57" stroke={INK} strokeWidth="1.3" /><ellipse cy="9.300" rx="2.500" ry="1.700" fill="#ff6b8b" /></g></>
  const wide = mood === 'gasp', sad = mood === 'sad', dot = eyes === 'dots' && !wide
  return (
    <>
      <g className="hx-blink" style={{ animationDelay: `${-blink}s` }}>
        {at.map(([x, r0], i) => {
          // The wink closes one eye; a one-eyed friend just shuts it.
          if (mood === 'wink' && i === at.length - 1) return <g key={x}>{S(`M${x - 3.8} ${Y + 0.500}q3.800 3.400 7.600 0`, 2.2, lid)}</g>
          const r = wide ? Math.max(5.2, r0) : dot ? 2.6 : Math.max(r0, eyes === 'specs' ? 4.6 : r0), p = wide ? 1.7 : r * 0.52
          return (
            <g key={x}>
              {!dot && <circle cx={x} cy={Y} r={r} fill="#fff" stroke={eyes === 'specs' ? INK : 'none'} strokeWidth="1.5" />}
              <g className="hx-look" style={{ transform: `translate(${(lx * (dot ? 1.2 : r * 0.4)).toFixed(2)}px, ${(ly * (dot ? 1 : r * 0.4)).toFixed(2)}px)` }}>
                <circle cx={x} cy={Y} r={dot ? 2.5 : p} fill={INK} />
                <circle cx={x + p * 0.35} cy={Y - p * 0.4} r={Math.max(0.6, p * 0.32)} fill="#fff" />
              </g>
              {eyes === 'sleepy' && !wide && <path d={`M${x - r - 0.4} ${Y - 0.6}a${r + 0.4} ${r + 0.4} 0 0 1 ${2 * r + 0.8} 0z`} fill={skin} stroke={INK} strokeWidth=".9" />}
              {mood === 'sly' && S(i ? `M${x - 4.5} ${Y - 4}l8.500 -3` : `M${x - 4} ${Y - 7}l8.500 3`, 2)}
              {sad && S(i ? `M${x - 4} ${Y - 7}l7 3` : `M${x - 3} ${Y - 4}l7 -3`, 1.7)}
            </g>
          )
        })}
        {eyes === 'specs' && S(`M-2 ${Y}h4`, 1.5)}
      </g>
      {wide ? <ellipse cy="7.5" rx="2.6" ry="3.2" fill={INK} />
        : sad ? S('M-4.5 8.500q4.5 -4 9 0')
          : mood === 'blep' ? <>{S('M-5 4.500q5 4 10 0')}<path className="hx-blep" d="M-3 6.200h6v3.600a3 3 0 0 1 -6 0z" fill="#ff6b8b" stroke={INK} strokeWidth="1.100" /></>
          : mood === 'talk' ? <g className="hx-talk"><path d="M-4.500 4.500h9q-.500 6 -4.500 6t-4.500 -6z" fill="#8a2b57" stroke={INK} strokeWidth="1.300" strokeLinejoin="round" /></g>
          : mood === 'think' ? <circle cx="2.500" cy="7" r="1.7" fill={INK} />
            : mood === 'sly' || mood === 'wink' || mouth === 'smirk' ? S('M-4.5 6.500q5 3 8.500 -1.8')
              : mouth === 'smile' ? S('M-4.5 5.500q4.5 4.500 9 0')
                : mouth === 'kitty' ? S('M-5 5.500q2.500 3.500 5 0q2.500 3.500 5 0', 1.7)
                  : mouth === 'grin' ? <path d="M-5 5h10q-.6 5.500 -5 5.500t-5 -5.500z" fill={INK} />
                    : mouth === 'tooth' ? <>{S('M-5 5.500q5 3.500 10 0')}<path d="M1 7l3.400 -.8l-1 3.700z" fill="#fff" stroke={INK} strokeWidth=".8" /></>
                      : <>{S('M-5 5q5 4 10 0')}<path d="M-.5 7h4.600v1.500a2.300 2.300 0 0 1 -4.600 0z" fill="#ff6b8b" stroke={INK} strokeWidth="1" /></>}
    </>
  )
}

const HEX = 'M0 -13.500L11.700 -6.750V6.750L0 13.500L-11.700 6.750V-6.750z'
/** One of the crew. `look` picks the face; lx, ly is where the eyes point, each -1 to 1. */
export const Folk = memo(function Folk({ crew, look, mood = 'calm', lx = 0, ly = 0, crown }: { crew: CrewId; look: number; mood?: FolkMood; lx?: number; ly?: number; crown?: boolean }) {
  const c = CREW[crew], cast = crew === 'you' ? YOURS : THEIRS[crew], [top, eyes, mouth] = cast[look % cast.length]
  const wear: Top = crown ? 'crown' : top, onFace = wear === 'owl' || wear === 'mask'
  return (
    <>
      <g className="hx-ears" style={{ transform: `rotate(${(lx * 7).toFixed(1)}deg)` }}><Topper top={top} {...c} /></g>
      <path d={HEX} transform="translate(0 3.500)" fill={c.side} stroke={c.side} strokeWidth="9" strokeLinejoin="round" />
      <path d={HEX} fill={c.face} stroke={c.face} strokeWidth="9" strokeLinejoin="round" />
      <path d="M-12.500 -7.500L-1 -14" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="3" strokeLinecap="round" />
      {/* The whole face turns with the eyes, so a glance is a turn of the head. */}
      <g className="hx-look" style={{ transform: `translate(${(lx * 2.2).toFixed(2)}px, ${(ly * 1.6).toFixed(2)}px)` }}>
        {top === 'mask' && <path d="M-15.500 -5.500Q0 -11 15.500 -5.500V1.500Q8 5.500 0 1.500Q-8 5.500 -15.500 1.500z" fill="#1c4f43" />}
        {top === 'owl' && <path d="M-15 -4a8.300 8.300 0 0 1 15 -3a8.300 8.300 0 0 1 15 3q-2 8 -8 8t-7 -4q-1 4 -7 4t-8 -8z" fill={c.light} />}
        <Face eyes={eyes} mouth={mouth} mood={mood} lx={lx} ly={ly} skin={c.face} blink={(look * 1.37) % 5} lid={top === 'mask' ? '#dffbf1' : INK} />
        {onFace && <Worn top={wear} {...c} />}
      </g>
      {!onFace && <Worn top={wear} {...c} />}
    </>
  )
})

/** A big face for the corner of the board, the road and the cards. The twins bring both of them. */
export function Portrait({ crew, mood = 'calm', size = 72, lx = 0, ly = 0, className }: { crew: CrewId; mood?: FolkMood; size?: number; lx?: number; ly?: number; className?: string }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="-25 -31 50 54" overflow="visible" className={className}>
      {crew === 'twins'
        ? <><g transform="translate(-9 3) scale(.78)"><g className="hx-breath"><Folk crew={crew} look={0} mood={mood} lx={lx} ly={ly} /></g></g><g transform="translate(10 -2) scale(.78)"><g className="hx-breath" style={{ animationDelay: '-1.1s' }}><Folk crew={crew} look={1} mood={mood} lx={lx} ly={ly} /></g></g></>
        : <g className="hx-breath"><Folk crew={crew} look={0} mood={mood} lx={lx} ly={ly} crown={crew === 'pi'} /></g>}
    </svg>
  )
}

const STAR = Array.from({ length: 10 }, (_, i) => { const a = ((-90 + i * 36) * Math.PI) / 180, r = i % 2 ? 5 : 10.500; return `${(r * Math.cos(a)).toFixed(2)},${(r * Math.sin(a)).toFixed(2)}` }).join(' ')
/** What each crew is trying to pass across. */
export const Star = ({ crew, ghost }: { crew: CrewId; ghost?: boolean }) => ghost
  ? <polygon points={STAR} fill="#ffffff55" stroke="#fff" strokeWidth="2" strokeDasharray="3 3" strokeLinejoin="round" />
  : <><polygon points={STAR} transform="translate(0 2)" fill={CREW[crew].side} stroke={CREW[crew].side} strokeWidth="3.500" strokeLinejoin="round" /><polygon points={STAR} fill={crew === 'you' ? '#fff3b0' : CREW[crew].light} stroke={CREW[crew].side} strokeWidth="2" strokeLinejoin="round" /><circle cx="-2.500" cy="-3" r="1.600" fill="#fff" /></>

/** The pictures on the trick buttons, 24 by 24. */
export const TRICK_ART: Record<'double' | 'shove' | 'paint', ReactNode> = {
  double: <><path d="M8 4l5 2.900v5.800L8 15.600l-5 -2.900V6.900z" fill="#ffc83d" stroke={INK} strokeWidth="1.700" strokeLinejoin="round" /><path d="M16 9l5 2.900v5.800l-5 2.900l-5 -2.900v-5.800z" fill="#ffc83d" stroke={INK} strokeWidth="1.700" strokeLinejoin="round" /></>,
  shove: <><path d="M6 7l4.500 2.600v5L6 17.200l-4.500 -2.600v-5z" fill="#ffc83d" stroke={INK} strokeWidth="1.700" strokeLinejoin="round" />{S('M12.500 12.100h9M18 8.500l3.700 3.600l-3.700 3.600', 2.300, 'currentColor')}</>,
  paint: <><path d="M12 3q7 8 7 12a7 7 0 0 1 -14 0q0 -4 7 -12z" fill="#ffc83d" stroke={INK} strokeWidth="1.700" strokeLinejoin="round" />{S('M9 15q0 3 3 3', 1.700, '#fff')}</>,
}
