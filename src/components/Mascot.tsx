import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useReducedMotion } from 'motion/react'
import './mascot.css'

/**
 * Pi, the mascot: a little pink brain with 27 moods.
 *
 * - A **base** mood loops for as long as it is shown: how Pi waits (idle, focus,
 *   memorize, nervous, think, worried, smug, dizzy, explain, sleepy).
 * - A **reaction** plays once and then Pi goes back to its `rest` mood (correct,
 *   impressed, cheer, aha, oops, encourage, shrug, party, proud, starstruck,
 *   levelup, deflated, greet, ready, wake, relieved, giggle). Pass `loop` to keep
 *   repeating it, as the results screens do.
 *
 * Each mood is meant for one kind of moment, so one face never means two
 * different things (README.md lists which moment uses which mood). The body,
 * faces and props are SVG; their animations live in mascot.css as the class
 * m-<mood> on the svg.
 */
export type Base = 'idle' | 'focus' | 'memorize' | 'nervous' | 'think' | 'worried' | 'smug' | 'dizzy' | 'explain' | 'sleepy'
export type Reaction = 'correct' | 'impressed' | 'cheer' | 'aha' | 'oops' | 'encourage' | 'shrug' | 'party' | 'proud'
  | 'starstruck' | 'levelup' | 'deflated' | 'greet' | 'ready' | 'wake' | 'relieved' | 'giggle'
/** The moods Pi had before. Kept so older code still compiles; each shows the closest new mood. */
type Legacy = 'happy' | 'wow' | 'sad' | 'sleep' | 'beaten'
export type Mood = Base | Reaction | Legacy

const LEGACY: Record<Legacy, Base | Reaction> = { happy: 'idle', wow: 'impressed', sad: 'oops', sleep: 'sleepy', beaten: 'dizzy' }
const norm = (m: Mood): Base | Reaction => (m in LEGACY ? LEGACY[m as Legacy] : (m as Base | Reaction))

/** How long each reaction shows before Pi goes back to rest, in ms. */
export const HOLD: Record<Reaction, number> = {
  correct: 900, impressed: 1400, cheer: 2000, aha: 2300, oops: 1300, encourage: 2600, shrug: 1500, party: 2400,
  proud: 3000, starstruck: 1900, levelup: 3000, deflated: 3400, greet: 2800, ready: 1300, wake: 2400, relieved: 3200, giggle: 900,
}
const isReaction = (m: Base | Reaction): m is Reaction => m in HOLD

const LABEL: Record<Base | Reaction, string> = {
  idle: 'relaxed', focus: 'concentrating', memorize: 'memorizing', nervous: 'nervous', think: 'thinking', worried: 'worried',
  smug: 'smug', dizzy: 'dizzy', explain: 'explaining', sleepy: 'sleepy', correct: 'pleased', impressed: 'impressed',
  cheer: 'cheering', aha: 'having an idea', oops: 'wincing', encourage: 'encouraging', shrug: 'shrugging', party: 'celebrating',
  proud: 'proud', starstruck: 'starstruck', levelup: 'levelling up', deflated: 'deflated', greet: 'waving hello', ready: 'ready',
  wake: 'waking up', relieved: 'relieved', giggle: 'giggling',
}

// ---------- parts ----------
const ink = '#2a1f5c', pink = '#ff8fb8', fold = '#e8628f', blush = '#ff6b8b', drop = '#6fd3ff', sun = '#ffc83d', sunD = '#d99a00'
const lilac = '#9a85e6', coral = '#ff6b6b', orange = '#ffa76b', mint = '#22c493', violet = '#7b61ff'

const S = (d: string, w = 3.5, c = ink) => <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
const F = (d: string, c = ink) => <path d={d} fill={c} />

/** Eyelids in body colour over the top of the eyes, `h` deep, with an optional lash line. */
function Lids({ h, line }: { h: number; line?: boolean }) {
  const y = 44 + h, w = Math.sqrt(Math.max(0, 81 - (56 - y) ** 2))
  return <>
    <g className="lid"><rect x="29" y="44" width="22" height={h} fill={pink} /><rect x="53" y="44" width="22" height={h} fill={pink} /></g>
    {line && S(`M${40 - w} ${y}h${2 * w}M${64 - w} ${y}h${2 * w}`, 2.5)}
  </>
}

/** Open eyes. r: eye radius, pr: pupil radius, dx/dy: where the pupils look, hi: shine, lid: lid depth. */
function Eyes({ r = 9, pr = 4.5, dx = 2, dy = 1, hi, lid, line }: { r?: number; pr?: number; dx?: number; dy?: number; hi?: boolean; lid?: number; line?: boolean }) {
  return (
    <g className="bl">
      <circle cx="40" cy="56" r={r} fill="#fff" /><circle cx="64" cy="56" r={r} fill="#fff" />
      <g className="pu">
        <circle className="pp" cx={40 + dx} cy={56 + dy} r={pr} fill={ink} /><circle className="pp" cx={64 + dx} cy={56 + dy} r={pr} fill={ink} />
        {hi && <><circle cx={41.6 + dx} cy={54.2 + dy} r="1.7" fill="#fff" /><circle cx={65.6 + dx} cy={54.2 + dy} r="1.7" fill="#fff" /></>}
      </g>
      {lid !== undefined && <Lids h={lid} line={line} />}
    </g>
  )
}

const happyEyes = S('M33 58q7-8 14 0M57 58q7-8 14 0', 5)
const closedEyes = S('M34 57q6 4 12 0M58 57q6 4 12 0')
const squeeze = S('M35 51l9 5-9 5M69 51l-9 5 9 5', 4)
const STAR = Array.from({ length: 10 }, (_, i) => {
  const a = ((-90 + i * 36) * Math.PI) / 180, r = i % 2 ? 4.5 : 10
  return `${i ? 'L' : 'M'}${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`
}).join('') + 'z'
const starEyes = <>{[40, 64].map(x => <g key={x} transform={`translate(${x} 56)`}><path className="spin slow" d={STAR} fill={sun} stroke={sunD} strokeWidth="1.2" strokeLinejoin="round" /></g>)}</>
const winkEyes = <><circle cx="40" cy="56" r="9" fill="#fff" /><circle cx="42" cy="57" r="4.5" fill={ink} />{S('M57 58q7-8 14 0', 5)}</>
const spiralEyes = <>{[40, 64].map(x => (
  <g key={x} transform={`translate(${x} 57)`}>
    <circle r="9" fill="#fff" />
    <path className="spin" d="M0 0a1 1 0 0 1 2 0a2 2 0 0 1-4 0a3 3 0 0 1 6 0a4 4 0 0 1-8 0" fill="none" stroke={ink} strokeWidth="2" strokeLinecap="round" />
  </g>
))}</>

const brow = {
  worry: S('M31 49l12-5M73 49l-12-5', 3), firm: S('M31 44l12 5M73 44l-12 5', 3), up: S('M33 43q7-5 14 0M57 43q7-5 14 0', 3),
  smug: S('M32 47h11M61 43q6-4 12 1', 3), soft: S('M32 46q6-3 12 0M60 46q6-3 12 0', 3), quiz: S('M33 47h12M57 42q7-5 14 0', 3),
  sad: S('M32 50l12-5M72 50l-12-5', 3),
}
const mouth = {
  smile: S('M44 68q8 7 16 0'), big: <>{F('M38 64q14 18 28 0z')}{F('M45 69q7 6 14 0', blush)}</>,
  o: <ellipse cx="52" cy="71" rx="5" ry="6" fill={ink} />, so: <ellipse cx="57" cy="71" rx="2.6" ry="2.8" fill={ink} />,
  flat: S('M46 70h12'), frown: S('M44 73q8-6 16 0'), smirk: S('M45 70q9 5 15-3'), wavy: S('M41 71q2.75-4 5.5 0t5.5 0t5.5 0t5.5 0', 3),
  tight: S('M45 71q3.5-3 7 0t7 0', 3), firm: S('M46 69q6 4 12 0'), tilt: S('M46 71l12-2.5'), focus: S('M47 70q5 2.5 10 0', 3),
  puff: <ellipse cx="49" cy="71" rx="3.5" ry="3" fill={ink} />, line: S('M48 70h8'),
  grim: <><rect x="42" y="66" width="20" height="9" rx="3.5" fill="#fff" stroke={ink} strokeWidth="2.5" />{S('M42 70.5h20M49 66v9M55 66v9', 1.5)}</>,
  talk: <ellipse className="talk" cx="52" cy="71" rx="4.5" ry="4" fill={ink} />,
}
const arms = {
  up: S('M16 42L6 22M88 42l10-20', 7, pink), wave: <g className="wave">{S('M84 48l13-17', 7, pink)}</g>,
  shrug: <g className="arms">{S('M22 58l-12-9M82 58l12-9', 7, pink)}</g>, hips: S('M22 55q-12 5-3 15M82 55q12 5 3 15', 7, pink),
  point: <g className="pt">{S('M82 58l19-7', 7, pink)}</g>,
}

const spark = (x: number, y: number, s: number, delay = 0) => (
  <path key={`${x},${y}`} className="spk" style={{ animationDelay: `${delay}s` }} fill={sun}
    d={`M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}z`} />
)
const sparks = <>{spark(8, 20, 7)}{spark(98, 16, 8, 0.2)}{spark(104, 56, 5, 0.4)}{spark(0, 58, 5, 0.3)}</>
const drip = (x: number, y: number, cls = 'sw') => <path className={cls} d={`M${x} ${y}q-4 7 0 9.5q4-2.5 0-9.5z`} fill={drop} />
const zed = (cls: string, x: number, y: number, s: number) => (
  <text className={`z ${cls}`} x={x} y={y} fontFamily="Fredoka,sans-serif" fontWeight="700" fontSize={s} fill={lilac}>z</text>
)
const CONFETTI = [sun, pink, drop, mint, violet]

const prop = {
  sweat: drip(82, 34),
  sweat2: <>{drip(82, 34)}{drip(22, 38, 'sw sw2')}</>,
  tear: <path className="tr" d="M69 63q-3 6 0 8q3-2 0-8z" fill={drop} />,
  zzz: <>{zed('z1', 78, 28, 11)}{zed('z2', 84, 18, 14)}{zed('z3', 92, 6, 17)}</>,
  dots: <>
    <circle cx="76" cy="26" r="2" fill={lilac} /><circle cx="82" cy="17" r="3" fill={lilac} />
    <ellipse cx="98" cy="2" rx="17" ry="11" fill="#fff" stroke={lilac} strokeWidth="2" />
    {[90, 98, 106].map((x, i) => <circle key={x} className={`dt dt${i + 1}`} cx={x} cy="2" r="2.6" fill={violet} />)}
  </>,
  bulb: <g className="bulb">
    <g className="rays">{S('M52 -21v-3M40 -15l-3-3M64 -15l3-3M36 -6h-4M68 -6h4', 2.5, sun)}</g>
    <circle cx="52" cy="-7" r="9" fill={sun} /><rect x="48" y="1" width="8" height="5" rx="1.5" fill={lilac} />{S('M49 -5q3-4 6 0', 1.6, sunD)}
  </g>,
  heart: <path className="ht" d="M84 -2c-3-5-11-3-9 3 1 3 5 6 9 9 4-3 8-6 9-9 2-6-6-8-9-3z" fill={coral} />,
  crown: <g className="crown"><path d="M41 15l-3-14 8 7 6-10 6 10 8-7-3 14z" fill={sun} stroke={sunD} strokeWidth="1.5" strokeLinejoin="round" /><circle cx="52" cy="10" r="2" fill={coral} /></g>,
  ring: <circle className="ring" cx="52" cy="52" r="40" fill="none" stroke={sun} strokeWidth="4" />,
  ups: <g className="ups">{F('M0 38l9-11 9 11h-5.5v11h-7v-11z', mint)}{F('M86 30l9-11 9 11h-5.5v11h-7v-11z', mint)}</g>,
  speed: <g className="spd">{S('M96 38h14M100 51h16M96 64h12', 3, lilac)}</g>,
  bang: <text className="bang" x="84" y="18" fontFamily="Fredoka,sans-serif" fontWeight="700" fontSize="28" fill={coral}>!</text>,
  q: <text className="q" x="84" y="16" fontFamily="Fredoka,sans-serif" fontWeight="700" fontSize="26" fill={violet}>?</text>,
  ticks: <g className="tk">{S('M24 47l-6-3M24 65l-6 3M80 47l6-3M80 65l6 3', 2.5, lilac)}</g>,
  puff: <g className="pf">{[[38, 73, 4], [31, 70, 5.5], [24, 74, 4.5]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} className="fill-lilac" />)}</g>,
  confetti: <>{Array.from({ length: 14 }, (_, i) => (
    <rect key={i} className="cf" x={-8 + i * 9} y="-20" width="4" height="8" rx="1" fill={CONFETTI[i % 5]}
      style={{ animationDelay: `-${((i * 0.37) % 2).toFixed(2)}s`, animationDuration: `${(1.7 + (i % 4) * 0.3).toFixed(1)}s` }} />
  ))}</>,
  dizzy: <>
    <g className="orbit">
      <path d="M34 12l1.5 3 3 .5-2.2 2 .6 3-2.9-1.5-2.9 1.5.6-3-2.2-2 3-.5z" fill={sun} />
      <path d="M70 12l1.5 3 3 .5-2.2 2 .6 3-2.9-1.5-2.9 1.5.6-3-2.2-2 3-.5z" fill={sun} />
    </g>
    {S('M84 70L92 34', 3, lilac)}
    <path className="flag" d="M92 34q6-3 11 1q-4 5-12 6z" fill="#fff" stroke="#c9b8ff" strokeWidth="1.5" strokeLinejoin="round" />
  </>,
}

/** The combo flame on Pi's head; it grows with the combo multiplier. */
function Flame({ combo = 2 }: { combo?: number }) {
  const s = Math.min(1.5, 0.8 + 0.2 * Math.max(0, combo - 1))
  return (
    <g transform={`translate(52 13) scale(${s}) translate(-52 -13)`}>
      <g className="fl">
        <path d="M52 13c-9-3-11-13-4-21 0 6 4 7 5 3 2-5 0-9-2-12 9 4 14 14 10 23-2 5-5 7-9 7z" fill={orange} />
        <path d="M52 13c-4-2-4-7-1-10 1 3 3 3 4 1 2 3 2 7-3 9z" fill={sun} />
      </g>
    </g>
  )
}

type Def = {
  /** Faces in order; a reaction with several faces swaps them on the timings in mascot.css. */
  faces: ReactNode[]
  /** behind: arms behind the body; on: props that ride on the body; front: props in the air; out: behind everything. */
  behind?: ReactNode; on?: ReactNode; front?: ReactNode; out?: ReactNode
  /** With reduced motion nothing moves, so only props that read when still are kept: `on` ones, plus `front` ones marked here. */
  stillFront?: boolean
  /** An `on` prop that doesn't read when still (the tear, which only belongs to the first face). */
  movingOn?: boolean
  noBlush?: boolean
}

const MOODS: Record<Base | Reaction, Def> = {
  // Bases: loop while shown.
  idle: { faces: [<><Eyes />{mouth.smile}</>] },
  focus: { faces: [<><Eyes dx={0} dy={3} lid={5} line />{mouth.focus}</>] },
  memorize: { faces: [<><Eyes dx={0} dy={0} r={10} pr={4} />{brow.up}{mouth.flat}</>], on: prop.ticks },
  nervous: { faces: [<><Eyes dx={0} dy={0} pr={4} />{brow.worry}{mouth.wavy}</>], on: prop.sweat2 },
  think: { faces: [<><Eyes dx={3} dy={-3} />{mouth.so}</>], front: prop.dots, stillFront: true },
  worried: { faces: [<><Eyes dx={0} dy={1} />{brow.worry}{mouth.tight}</>], on: prop.sweat },
  smug: { faces: [<><Eyes dx={-2} dy={1} lid={9} line />{brow.smug}{mouth.smirk}</>], on: prop.crown },
  dizzy: { faces: [<>{spiralEyes}{mouth.wavy}</>], on: prop.dizzy },
  explain: { faces: [<><Eyes dx={3} dy={0} />{brow.quiz}{mouth.talk}</>], behind: arms.point },
  sleepy: { faces: [<><Eyes dx={0} dy={2} lid={21} />{mouth.line}</>], front: prop.zzz, stillFront: true, noBlush: true },
  // Reactions: play once, then rest.
  correct: { faces: [<>{happyEyes}{mouth.smile}</>, <><Eyes />{mouth.smile}</>] },
  impressed: {
    faces: [<><Eyes r={10} pr={5} dx={0} dy={0} hi />{brow.up}{mouth.o}</>, <><Eyes r={10} pr={5} dx={0} dy={0} hi />{mouth.big}</>],
    front: <>{prop.speed}{spark(14, 22, 7)}{spark(96, 14, 6, 0.15)}</>,
  },
  cheer: { faces: [<>{happyEyes}{mouth.big}</>], behind: arms.up, front: sparks },
  aha: { faces: [<><Eyes r={10} pr={4} dx={0} dy={-2} />{brow.up}{mouth.o}</>, <><Eyes r={10} dx={0} dy={-1} />{mouth.big}</>], on: prop.bulb },
  oops: { faces: [<>{squeeze}{mouth.grim}</>, <><Eyes dx={0} dy={2} pr={4} />{brow.worry}{mouth.tight}</>] },
  encourage: { faces: [<><Eyes dx={0} dy={0} />{brow.soft}{mouth.smile}</>], front: prop.heart, stillFront: true },
  shrug: { faces: [<><Eyes dx={-3} dy={-3} />{brow.quiz}{mouth.tilt}</>], behind: arms.shrug, front: prop.q, stillFront: true },
  party: { faces: [<>{happyEyes}{mouth.big}</>], behind: arms.up, front: <>{prop.confetti}{sparks}</> },
  proud: { faces: [<>{happyEyes}{mouth.smile}</>], behind: arms.hips, out: prop.ring },
  starstruck: { faces: [<>{starEyes}{mouth.big}</>], front: sparks },
  levelup: { faces: [<>{starEyes}{mouth.big}</>], out: prop.ring, front: prop.ups },
  deflated: {
    faces: [<><Eyes dx={0} dy={3} r={8} pr={4} />{brow.sad}{mouth.frown}</>, <><Eyes dx={0} dy={1} r={8} pr={4} />{brow.soft}{mouth.smile}</>],
    on: prop.tear, movingOn: true, noBlush: true,
  },
  greet: { faces: [<><Eyes />{mouth.smile}</>, <>{winkEyes}{mouth.big}</>], behind: arms.wave },
  ready: { faces: [<><Eyes dx={0} dy={0} />{brow.firm}{mouth.firm}</>] },
  wake: {
    faces: [<>{closedEyes}{mouth.line}</>, <><Eyes r={10} pr={3} dx={0} dy={0} />{brow.up}{mouth.o}</>, <><Eyes />{mouth.smile}</>],
    front: <>{prop.bang}{prop.zzz}</>, noBlush: true,
  },
  relieved: { faces: [<><Eyes dx={0} dy={0} />{brow.worry}{mouth.tight}</>, <>{closedEyes}{mouth.puff}</>, <>{happyEyes}{mouth.smile}</>], front: prop.puff },
  giggle: { faces: [<>{happyEyes}{mouth.big}</>, <><Eyes />{mouth.smile}</>], front: <>{spark(10, 26, 6)}{spark(96, 22, 7, 0.1)}</> },
}

const BODY = <>
  <path d="M20 54c-8-22 10-42 32-42s40 20 32 42c-4 14-16 24-32 24S24 68 20 54z" fill={pink} />
  <path d="M38 22c4 6 2 12-2 16M58 16c-2 8 2 14 8 16M30 44c6-2 10 2 12 6M66 40c-6 0-8 4-8 8" fill="none" stroke={fold} strokeWidth="3" strokeLinecap="round" />
</>
const BLUSH = <><circle cx="29" cy="67" r="4" fill={blush} opacity=".55" /><circle cx="75" cy="67" r="4" fill={blush} opacity=".55" /></>

type Props = {
  mood?: Mood
  size?: number
  className?: string
  /** Where a reaction returns to when it is done. */
  rest?: Base
  /** Bump this to play the same reaction again. */
  play?: number
  /** Keep repeating a reaction instead of returning to rest (results screens). */
  loop?: boolean
  /** Combo multiplier; sets the size of the flame when Pi cheers. */
  combo?: number
  /** Tapping Pi makes it giggle. */
  tappable?: boolean
  /** Something for Pi to wear, drawn on its face in the 104×104 box so it moves with Pi (One Lie's growing nose). */
  wear?: ReactNode
  /** Pi dozes off after a minute with no taps or keys, and wakes up on the next one. */
  dozes?: boolean
}

const DOZE_MS = 60_000

export default function Mascot({ mood = 'idle', size = 104, className = '', rest = 'idle', play = 0, loop, combo, tappable, dozes, wear }: Props) {
  const reduce = useReducedMotion()
  const asked = norm(mood)
  const key = `${asked}:${play}`

  // A reaction shows for its hold time and then hands back to `rest`, unless it loops.
  const [ended, setEnded] = useState<string>()
  const once = isReaction(asked) && !loop
  useEffect(() => {
    if (!once) return
    const t = window.setTimeout(() => setEnded(key), HOLD[asked as Reaction])
    return () => clearTimeout(t)
  }, [key, once, asked])

  // Moods Pi picks for itself: a giggle when tapped, dozing off, waking up.
  // A new mood from the screen replaces them.
  const [own, setOwn] = useState<{ m: Base | Reaction; n: number; key: string } | null>(null)
  const count = useRef(0)
  const timer = useRef(0)
  const keyRef = useRef(key)
  useEffect(() => { keyRef.current = key }, [key])
  const set = useCallback((m: Base | Reaction) => {
    clearTimeout(timer.current)
    setOwn({ m, n: ++count.current, key: keyRef.current })
    if (isReaction(m)) timer.current = window.setTimeout(() => setOwn(null), HOLD[m])
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  const mine = own && own.key === key ? own : null
  const asleep = useRef(false)
  useEffect(() => { asleep.current = mine?.m === 'sleepy' }, [mine])

  useEffect(() => {
    if (!dozes) return
    let doze = window.setTimeout(() => set('sleepy'), DOZE_MS)
    const wake = () => {
      clearTimeout(doze)
      if (asleep.current) set('wake')
      doze = window.setTimeout(() => set('sleepy'), DOZE_MS)
    }
    window.addEventListener('pointerdown', wake)
    window.addEventListener('keydown', wake)
    return () => { clearTimeout(doze); window.removeEventListener('pointerdown', wake); window.removeEventListener('keydown', wake) }
  }, [dozes, set])

  const shown: Base | Reaction = mine?.m ?? (once && ended === key ? rest : asked)
  const def = MOODS[shown]
  // With reduced motion nothing moves: show a reaction's final face and only the props that read when still.
  const faces = reduce ? def.faces.slice(-1) : def.faces
  const showOn = !reduce || !def.movingOn
  const showFront = !reduce || def.stillFront

  return (
    <svg key={`${shown}:${mine?.n ?? play}`} width={size} height={size} viewBox="0 0 104 104" overflow="visible"
      className={`pi m-${shown}${tappable ? ' tap' : ''} ${className}`} role="img" aria-label={`Pi the mascot, ${LABEL[shown]}`}
      onPointerDown={tappable ? () => set('giggle') : undefined}>
      <ellipse className="sh fill-side" cx="52" cy="99" rx="28" ry="4" />
      {!reduce && def.out}
      <g className="bd">
        {def.behind}
        {BODY}
        {!def.noBlush && BLUSH}
        {faces.map((f, i) => <g key={i} className={`fc fc${i}`}>{f}</g>)}
        {showOn && def.on}
        {wear}
        {shown === 'cheer' && <Flame combo={combo} />}
      </g>
      {showFront && def.front}
    </svg>
  )
}

/**
 * Pi's mood for a screen. `rest` is the base mood; `react(m)` plays a reaction
 * once (again, if it is already showing). Spread the first value onto <Mascot>.
 */
export function usePi(rest: Base = 'idle') {
  const [r, setR] = useState<{ mood: Reaction; play: number } | null>(null)
  const plays = useRef(0)
  const timer = useRef(0)
  const react = useCallback((mood: Reaction) => {
    clearTimeout(timer.current)
    setR({ mood, play: ++plays.current })
    timer.current = window.setTimeout(() => setR(null), HOLD[mood])
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  return [{ mood: r?.mood ?? rest, rest, play: r?.play ?? 0 }, react] as const
}
