import { motion } from 'motion/react'
import { total } from '../lib/dollar'

/**
 * The Dollar Game's pieces, shared by the page (src/pages/Dollar.tsx) and its
 * How to play (DollarHowTo.tsx): the cast of villagers, the lines between
 * them, a flying coin, and the sum the "Can't be done" reveal adds up.
 */

/** The village's drawing box: room above for names and hats, below for the money tags. */
export const VB_TOP = -9, VB_H = 118
/** The name and money sit together in a tag below the body, so nothing covers a face. Villagers are drawn at this size, so their faces read on a phone. */
export const FACE = 1.3
export const RED = 'light-dark(#d64545,#ff8a8a)', RED_BG = 'light-dark(#ffe3e3,#4a1f33)', INK = '#2a1f5c'

export type Hat = 'bow' | 'cap' | 'glasses' | 'flower' | 'beanie' | 'curl' | 'tophat'
export const CAST: { name: string; col: string; side: string; hat: Hat; got: string[]; give: string[]; broke: string[]; free: string; owe: string; win: string }[] = [
  { name: 'Ada', col: '#7b61ff', side: '#4a2fc4', hat: 'bow', got: ['Thank you!', 'Ooh!'], give: ['Here you go!', 'Sharing!'], broke: ['Oh no…', 'Uh oh.'], free: 'Phew!', owe: 'I owe money…', win: 'Hooray!' },
  { name: 'Bo', col: '#ff6b6b', side: '#d64545', hat: 'cap', got: ['Nice!', 'Sweet!'], give: ['Catch!', 'Take it!'], broke: ['Hey, wait…', 'Hmm.'], free: 'Back in the black!', owe: 'Anyone? A dollar?', win: 'Woo!' },
  { name: 'Cy', col: '#6fd3ff', side: '#2a9fd6', hat: 'glasses', got: ['Noted. +1.', 'Excellent.'], give: ['Fair is fair.', 'For you.'], broke: ['Miscalculated…', 'Oh dear.'], free: 'Balanced!', owe: 'My sums are red…', win: 'Splendid!' },
  { name: 'Dee', col: '#22c493', side: '#138a66', hat: 'flower', got: ['Yay!', 'For me?!'], give: ['Share and care!', 'Have one!'], broke: ['Eep!', 'Oh no!'], free: 'I’m free!', owe: 'I feel so poor…', win: 'Yippee!' },
  { name: 'Eli', col: '#ff9f43', side: '#d9761a', hat: 'beanie', got: ['Cool, thanks!', 'Score!'], give: ['No worries!', 'Go on!'], broke: ['Welp.', 'Bummer.'], free: 'All good now!', owe: 'Kinda broke here…', win: 'Let’s go!' },
  { name: 'Fay', col: '#ff7ac6', side: '#d14b97', hat: 'curl', got: ['Lovely!', 'Aww, thanks!'], give: ['A gift!', 'Here, darling!'], broke: ['Oh my…', 'Tsk.'], free: 'Fabulous!', owe: 'This is awkward…', win: 'Marvellous!' },
  { name: 'Gus', col: '#b4e05a', side: '#7ea82a', hat: 'tophat', got: ['Much obliged.', 'Indeed!'], give: ['Charity!', 'On me.'], broke: ['Most irregular!', 'Hmph.'], free: 'Solvent again!', owe: 'I am… short.', win: 'Bravo!' },
]
export const fmt = (x: number) => (x < 0 ? `−$${-x}` : `$${x}`)

/** A villager's look for a moment: reactions override the mood their money sets. */
export type Mood = 'rich' | 'happy' | 'calm' | 'worried' | 'cry' | 'give' | 'got' | 'free' | 'win' | 'gloom'
export const moodOf = (m: number): Mood => (m <= -3 ? 'cry' : m < 0 ? 'worried' : m === 0 ? 'calm' : m >= 3 ? 'rich' : 'happy')

/**
 * One villager on the board: the dashed hint ring, the body that bounces
 * when `bounce` changes, the face, and the money tag under it. `settled`
 * stops the idle wobble once the board is over.
 */
export function Dweller({ v, x, y, money: m, mood: md, blink, px, py, bounce, nudge, rests = false, reduce, settled, onPress }: {
  v: number; x: number; y: number; money: number; mood: Mood; blink: boolean; px: number; py: number
  bounce: number; nudge: boolean; rests?: boolean; reduce: boolean; settled: boolean; onPress: () => void
}) {
  const sad = m < 0
  return (
    <g transform={`translate(${x} ${y})`} role="button" tabIndex={0} className="cursor-pointer outline-none [&:focus-visible>circle:first-child]:stroke-violet"
      aria-label={`${CAST[v].name}: ${sad ? `owes $${-m}` : `has $${m}`}${rests ? ', can sit out' : ''}`}
      onPointerDown={e => { e.preventDefault(); onPress() }} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPress() } }}>
      <circle r={13.4} fill="transparent" stroke={nudge ? '#ffc83d' : 'transparent'} strokeWidth={1.6} strokeDasharray="3 2" />
      <g opacity={rests ? 0.4 : 1}><motion.g key={bounce} initial={reduce || !bounce ? false : md === 'give' ? { scaleX: 1.12, scaleY: 0.8, y: 1.5 } : { y: -3, scale: 1.08 }}
        animate={{ scaleX: 1, scaleY: 1, scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 520, damping: 11 }}>
        <g transform={`scale(${FACE})`}><motion.g animate={!reduce && md === 'cry' && !settled ? { x: [0, -0.5, 0.5, -0.4, 0] } : !reduce && md === 'rich' && !settled ? { rotate: [0, -4, 4, 0] } : { x: 0, rotate: 0 }}
          transition={md === 'cry' ? { duration: 0.35, repeat: Infinity, repeatDelay: 0.9 } : { duration: 1.2, repeat: Infinity, repeatDelay: 2 + v * 0.3 }}>
          <Villager v={v} mood={md} blink={blink} px={px} py={py} reduce={reduce} />
        </motion.g></g>
      </motion.g></g>
      <g transform="translate(0 16.4)"><motion.g key={`t${m}`} initial={reduce ? false : { scale: 1.2 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 15 }}>
        <rect x={-11} y={-2.9} width={22} height={5.8} rx={2.9} fill={sad ? RED_BG : 'var(--color-card)'} stroke={sad ? RED : 'var(--color-line)'} strokeWidth={0.5} />
        <text x={-1} textAnchor="end" dominantBaseline="central" fontSize={3.3} fontWeight={600} fill="var(--color-muted)" className="font-display">{CAST[v].name}</text>
        <text x={0.6} textAnchor="start" dominantBaseline="central" fontSize={4.6} fontWeight={700} fill={sad ? RED : 'var(--color-ink)'} className="font-display">{fmt(m)}</text>
      </motion.g></g>
    </g>
  )
}

/** The lines between villagers. */
export function Lines({ pts, edges }: { pts: readonly (readonly [number, number])[]; edges: readonly (readonly [number, number])[] }) {
  return <>{edges.map(([u, v]) => <line key={`${u}-${v}`} x1={pts[u][0]} y1={pts[u][1]} x2={pts[v][0]} y2={pts[v][1]} stroke="var(--color-line)" strokeWidth={1.8} strokeLinecap="round" />)}</>
}

/** A coin flying along a line from a to b; the `i`th coin of a tap leaves a little later. */
export function CoinFlight({ a: [x1, y1], b: [x2, y2], i, onDone }: { a: readonly [number, number]; b: readonly [number, number]; i: number; onDone?: () => void }) {
  const mx = (x1 + x2) / 2 + (y2 - y1) * 0.12, my = (y1 + y2) / 2 - (x2 - x1) * 0.12 - 4
  return (
    <motion.g initial={{ x: x1, y: y1, scale: 0.4, rotate: 0 }} animate={{ x: [x1, mx, x2], y: [y1, my, y2], scale: [0.4, 1.2, 0.7], rotate: [0, 180, 360] }}
      transition={{ duration: 0.42, delay: i * 0.045, ease: [0.4, 0, 0.3, 1] }} onAnimationComplete={onDone}>
      <circle r={2.8} fill="#ffc83d" stroke="#d99a00" strokeWidth={0.6} />
      <text textAnchor="middle" dominantBaseline="central" fontSize={3.4} fontWeight={700} fill="#8a5a00" className="font-display">$</text>
    </motion.g>
  )
}

/** The "Can't be done" reveal: everyone's money, added up, ending on the total. */
export function MoneySum({ money, still = false }: { money: readonly number[]; still?: boolean }) {
  return (
    <div className="mt-3 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 font-display text-xl font-bold">
      {money.map((x, i) => (
        <motion.span key={i} initial={still ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.12 }} className="inline-flex items-center gap-1">
          {i > 0 && <span className="text-muted">{x < 0 ? '−' : '+'}</span>}
          <span className="rounded-lg px-1.5" style={{ background: `${CAST[i].col}33`, color: x < 0 ? RED : undefined }}>{i === 0 && x < 0 ? `−${-x}` : Math.abs(x)}</span>
        </motion.span>
      ))}
      <motion.span initial={still ? false : { opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.3 + money.length * 0.12, type: 'spring' }}>= <span style={{ color: RED }}>{fmt(total(money))}</span></motion.span>
    </div>
  )
}

/** A villager: body, hat, and a face whose eyes follow (px, py) and whose look follows the mood. */
export function Villager({ v, mood, blink, px, py, reduce }: { v: number; mood: Mood; blink: boolean; px: number; py: number; reduce: boolean }) {
  const C = CAST[v], ink = { fill: 'none', stroke: INK, strokeWidth: 0.95, strokeLinecap: 'round' } as const
  const closed = mood === 'win' || mood === 'free' || mood === 'rich'
  const squeeze = mood === 'give'
  const wide = mood === 'got'
  const brows = mood === 'worried' || mood === 'cry' || mood === 'gloom'
  const blush = mood === 'got' || mood === 'free' || mood === 'win' || mood === 'rich'
  const mouth = {
    rich: <path d="M-3.4 1.6 Q0 6.2 3.4 1.6 Z" fill={INK} />,
    happy: <path d="M-3 2.2 Q0 5 3 2.2" {...ink} />,
    calm: <path d="M-2 2.9 Q0 3.9 2 2.9" {...ink} />,
    worried: <path d="M-2.6 3.6 q.85 -.9 1.7 0 t1.7 0 t1.7 0" {...ink} />,
    cry: <path d="M-2.4 4.4 Q0 1.6 2.4 4.4 Z" fill={INK} />,
    gloom: <path d="M-2.6 4 Q0 2 2.6 4" {...ink} />,
    give: <ellipse cy={3.2} rx={1.1} ry={0.9} fill={INK} />,
    got: <ellipse cy={3} rx={1.6} ry={1.9} fill={INK} />,
    free: <path d="M-3.4 1.8 Q0 6.4 3.4 1.8 Z" fill={INK} />,
    win: <path d="M-3.6 1.6 Q0 7 3.6 1.6 Z" fill={INK} />,
  }[mood]
  return (
    <g>
      <circle r={8.6} cy={0.9} fill={C.side} />
      <circle r={8.6} fill={C.col} />
      <circle r={3} cx={-3.6} cy={-3.6} fill="#fff" opacity={0.25} />
      {C.hat !== 'glasses' && <HatShape hat={C.hat} side={C.side} />}
      {blush && <><ellipse cx={-5} cy={1.6} rx={1.6} ry={0.9} fill="#ff8fb8" opacity={0.7} /><ellipse cx={5} cy={1.6} rx={1.6} ry={0.9} fill="#ff8fb8" opacity={0.7} /></>}
      {brows && <><path d="M-4.8 -4.6 L-1.9 -3.5" {...ink} /><path d="M4.8 -4.6 L1.9 -3.5" {...ink} /></>}
      {closed ? <><path d="M-4.2 -1 Q-3 -2.6 -1.8 -1" {...ink} /><path d="M1.8 -1 Q3 -2.6 4.2 -1" {...ink} /></>
        : squeeze ? <><path d="M-4.2 -2.4 L-2 -1.4 L-4.2 -0.4" {...ink} /><path d="M4.2 -2.4 L2 -1.4 L4.2 -0.4" {...ink} /></>
        : [-3, 3].map(ex => (
          <g key={ex}>
            <circle cx={ex} cy={-1.4} r={wide ? 2.3 : 1.9} fill="#fff" />
            <circle cx={ex + px} cy={-1.4 + py} r={wide ? 1.1 : 1} fill={INK} style={{ transition: 'cx .18s, cy .18s' }} />
            {blink && <rect x={ex - 2.4} y={-3.8} width={4.8} height={4.8} fill={C.col} />}
          </g>))}
      {mood === 'rich' && !reduce && <motion.path d="M6.6 -7.4 l.5 1.1 1.1 .5 -1.1 .5 -.5 1.1 -.5 -1.1 -1.1 -.5 1.1 -.5z" fill="#ffc83d" animate={{ opacity: [0, 1, 0], scale: [0.6, 1.2, 0.6] }} transition={{ duration: 1.4, repeat: Infinity }} />}
      {mouth}
      {C.hat === 'glasses' && <HatShape hat={C.hat} side={C.side} />}
      {(mood === 'worried' || mood === 'gloom') && <motion.path d="M6.4 -6.6 q1.6 2.4 0 3.2 q-1.6 -.8 0 -3.2z" fill="#6fd3ff" animate={reduce ? undefined : { y: [0, 2.5, 3], opacity: [1, 1, 0] }} transition={{ duration: 1.4, repeat: Infinity }} />}
      {mood === 'cry' && [-3, 3].map(ex => (
        <motion.path key={ex} d={`M${ex} 0.6 q.8 1.4 0 2 q-.8 -.6 0 -2z`} fill="#6fd3ff" animate={reduce ? undefined : { y: [0, 4.5], opacity: [1, 0] }} transition={{ duration: 0.9, repeat: Infinity, delay: ex > 0 ? 0.45 : 0 }} />
      ))}
    </g>
  )
}

/** Ada's bow, Bo's cap, Cy's glasses, Dee's flower, Eli's beanie, Fay's curl, Gus's top hat. */
export function HatShape({ hat, side }: { hat: Hat; side: string }) {
  switch (hat) {
    case 'bow': return <g transform="translate(-4.6 -7.4) rotate(-20)"><path d="M0 0 L-2.6 -1.6 L-2.6 1.6 Z M0 0 L2.6 -1.6 L2.6 1.6 Z" fill="#ff8fb8" stroke="#d65a8a" strokeWidth={0.4} /><circle r={0.8} fill="#d65a8a" /></g>
    case 'cap': return <g><path d="M-6.4 -5.2 Q0 -11 6.4 -5.2 Z" fill={side} /><path d="M3 -5.4 L9.4 -5 Q9.6 -4 8 -4.2 L3 -4.6Z" fill={side} /></g>
    case 'glasses': return <g fill="none" stroke={INK} strokeWidth={0.55}><circle cx={-3} cy={-1.4} r={2.6} /><circle cx={3} cy={-1.4} r={2.6} /><path d="M-0.4 -1.6 h0.8" /></g>
    case 'flower': return <g transform="translate(5.2 -6.2)">{[0, 72, 144, 216, 288].map(a => <ellipse key={a} rx={1} ry={1.8} cy={-1.4} fill="#fff" transform={`rotate(${a})`} />)}<circle r={1} fill="#ffc83d" /></g>
    case 'beanie': return <g><path d="M-6.6 -4.6 Q0 -12 6.6 -4.6 Z" fill={side} /><rect x={-6.8} y={-5.6} width={13.6} height={1.8} rx={0.9} fill="#fff" opacity={0.85} /><circle cy={-9.6} r={1.4} fill="#fff" /></g>
    case 'curl': return <path d="M-1 -8.4 q2.6 -2.4 3.4 0.2 q0.4 1.8 -1.4 1.6" fill="none" stroke={side} strokeWidth={1.2} strokeLinecap="round" />
    case 'tophat': return <g><rect x={-3.6} y={-13.4} width={7.2} height={5.6} rx={0.6} fill={INK} /><rect x={-5.6} y={-8.2} width={11.2} height={1.4} rx={0.7} fill={INK} /><rect x={-3.6} y={-9.6} width={7.2} height={1} fill="#d64545" /></g>
  }
}
