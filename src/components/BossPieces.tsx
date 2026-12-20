import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import { PALETTE, type Tone } from './ui'
import { Icon } from './icons'
import { sfx } from '../lib/sound'
import { ALL_LOOKS, BOSSES, bossAt, HEARTS, LOOKS, lookId, SYM, TURNS, WINDUP_AT, type BossOp, type Gear, type Match, type Shape } from '../lib/bossBattle'
import Mascot from './Mascot'

/**
 * Boss Battle's pieces, shared by the page (src/pages/BossBattle.tsx) and its
 * How to play (BossHowTo.tsx): the bosses, drawn in the candy style, their
 * health and attack bars, your hearts, the question cards, the answer box and
 * the keypad.
 */

/** Each operation's colour on its card badge. */
export const OP_TONE: Record<BossOp, Tone> = { add: 'mint', sub: 'sky', mul: 'pink', div: 'orange' }

export type BossMood = 'idle' | 'wind' | 'hurt' | 'ko'

const BODY: Record<Shape, string> = {
  blob: 'M20 96 C8 62 28 22 60 22 C92 22 112 62 100 96 Q92 104 82 97 Q72 106 60 97 Q48 106 38 97 Q28 104 20 96Z',
  crab: 'M18 74 C18 52 38 42 60 42 C82 42 102 52 102 74 C102 94 84 104 60 104 C36 104 18 94 18 74Z',
  owl: 'M28 100 V50 L22 22 L44 38 Q60 32 76 38 L98 22 L92 50 V100 Q60 114 28 100Z',
  golem: 'M26 40 Q26 28 38 28 H82 Q94 28 94 40 V96 Q94 106 84 106 H36 Q26 106 26 96Z',
}
const EYES: Record<Shape, [number, number, number]> = { blob: [46, 58, 9], crab: [48, 34, 8], owl: [47, 58, 12], golem: [46, 56, 8] }
/** Where each boss's head starts, for its horns and crown. */
const HEAD: Record<Shape, number> = { blob: 26, crab: 44, owl: 36, golem: 30 }

/**
 * Each boss's idle move, so it looks alive between hits: Gloop wobbles like
 * jelly, Pinch side-steps and snaps, Hoot tilts its head, Grumble sways like a
 * heavy stone. Wound up, they all do it faster. MotionConfig's reducedMotion
 * turns these off for players who asked for less motion.
 */
const IDLE: Record<Shape, { body: Record<string, number[]>; s: number }> = {
  blob: { body: { scaleY: [1, 1.07, 0.96, 1], scaleX: [1, 0.95, 1.04, 1] }, s: 1.6 },
  crab: { body: { x: [0, -3, 0, 3, 0], y: [0, -1.5, 0, -1.5, 0] }, s: 1.4 },
  owl: { body: { rotate: [0, -4, 0, 4, 0], y: [0, -1, 0, -1, 0] }, s: 2.6 },
  golem: { body: { rotate: [0, -2, 0, 2, 0], y: [0, -2, 0, -2, 0] }, s: 2.8 },
}

/**
 * A boss, drawn in the candy style: the body twice (the darker "side" under it),
 * eyes that tell its mood and blink, an idle move of its own, and the gear its
 * floor's lap gives it (horns, armour, a crown, flames). `still` stops the idle
 * motion (small or locked pictures); `locked` draws it as a dark silhouette.
 */
export function BossArt({ shape, tone: t, mood, size = 120, gear = [], still = false, locked = false }: {
  shape: Shape; tone: Tone; mood: BossMood; size?: number | string; gear?: readonly Gear[]; still?: boolean; locked?: boolean
}) {
  const [face, side] = locked ? ['#7a6fb3', '#564b94'] : PALETTE[t]
  const [ex, ey, er] = EYES[shape]
  const eyes = [ex, 120 - ex]
  const deep = '#2a1f5c'
  const head = HEAD[shape]
  const alive = !still && !locked && (mood === 'idle' || mood === 'wind')
  const idle = IDLE[shape], fast = mood === 'wind' ? 0.45 : 1
  const loop = (s: number, delay = 0) => ({ duration: s * fast, repeat: Infinity, ease: 'easeInOut' as const, delay })
  const has = (g: Gear) => !locked && gear.includes(g)
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden className="overflow-visible" style={locked ? { opacity: 0.28 } : undefined}>
      <motion.ellipse cx="60" cy="112" rx="38" ry="5" fill="rgb(42 31 92 / .15)"
        animate={alive && shape === 'blob' ? { scaleX: [1, 0.94, 1.05, 1] } : undefined} transition={loop(idle.s)} />
      {has('flames') && (
        <motion.g style={{ originX: 0.5, originY: 1 }} animate={still ? undefined : { scaleY: [1, 1.1, 0.95, 1.06, 1], skewX: [0, 3, -2, 1, 0] }} transition={{ duration: 0.8, repeat: Infinity }}>
          <path d="M22 88 Q8 50 30 22 Q30 44 42 48 Q38 18 60 2 Q82 18 78 48 Q90 44 90 22 Q112 50 98 88Z" fill="#ff6b6b" />
          <path d="M34 88 Q24 58 40 38 Q42 54 50 56 Q48 32 60 18 Q72 32 70 56 Q78 54 80 38 Q96 58 86 88Z" fill="#ffc83d" />
        </motion.g>
      )}
      <motion.g style={{ originX: 0.5, originY: 1 }} animate={alive ? idle.body : undefined} transition={loop(idle.s)}>
        {shape === 'crab' && [20, 100].map((x, k) => (
          <motion.g key={x} style={{ originX: 0.5, originY: 1 }} animate={alive ? { rotate: k ? [0, 0, 14, 0] : [0, 0, -14, 0] } : undefined} transition={loop(1.4, k * 0.2)}>
            <path d={`M${x} 64 L${x === 20 ? 30 : 90} 72`} stroke={side} strokeWidth="7" strokeLinecap="round" />
            <circle cx={x} cy="52" r="15" fill={side} />
            <circle cx={x} cy="48" r="15" fill={face} />
            <path d={`M${x - 4} 34 L${x} 46 L${x + 4} 34Z`} fill={side} />
          </motion.g>
        ))}
        {shape === 'crab' && eyes.map(x => <path key={x} d={`M${x} 46 V${ey + 4}`} stroke={side} strokeWidth="5" strokeLinecap="round" />)}
        {shape === 'golem' && [16, 104].map((x, k) => (
          <motion.rect key={x} x={x - 10} y="48" width="20" height="34" rx="8" fill={side}
            animate={alive ? { y: k ? [48, 44, 48] : [44, 48, 44] } : undefined} transition={loop(idle.s / 2)} />
        ))}
        <path d={BODY[shape]} fill={side} transform="translate(0 6)" />
        <path d={BODY[shape]} fill={face} />
        {shape === 'owl' && !locked && <ellipse cx="60" cy="86" rx="18" ry="14" fill="#fff" opacity=".35" />}
        {shape === 'golem' && <path d="M40 92 L48 84 L44 78" stroke={side} strokeWidth="3" fill="none" strokeLinecap="round" />}
        {shape === 'blob' && !locked && <ellipse cx="44" cy="38" rx="9" ry="5" fill="#fff" opacity=".45" transform="rotate(-20 44 38)" />}
        {!locked && (
          <motion.g style={{ originX: 0.5, originY: 0.5 }} animate={alive ? { scaleY: [1, 1, 0.1, 1] } : undefined}
            transition={{ duration: 3.6, times: [0, 0.93, 0.96, 1], repeat: Infinity, delay: shape.length * 0.4 }}>
            {eyes.map((x, k) => mood === 'ko'
              ? <path key={x} d={`M${x - 6} ${ey - 6} L${x + 6} ${ey + 6} M${x + 6} ${ey - 6} L${x - 6} ${ey + 6}`} stroke={deep} strokeWidth="4" strokeLinecap="round" />
              : mood === 'hurt'
                ? <path key={x} d={k === 0 ? `M${x - 7} ${ey - 5} L${x + 5} ${ey} L${x - 7} ${ey + 5}` : `M${x + 7} ${ey - 5} L${x - 5} ${ey} L${x + 7} ${ey + 5}`} stroke={deep} strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                : <g key={x}>
                    <circle cx={x} cy={ey} r={er} fill="#fff" />
                    <motion.circle cx={x + (k === 0 ? 2 : -2)} cy={ey + 2} r={er * 0.5} fill={deep}
                      animate={alive ? { x: [0, -2, -2, 2, 2, 0] } : undefined} transition={{ duration: 5, repeat: Infinity, times: [0, 0.1, 0.4, 0.5, 0.8, 0.9] }} />
                    {mood === 'wind' && <path d={k === 0 ? `M${x - er - 2} ${ey - er - 4} L${x + er} ${ey - er + 3}` : `M${x + er + 2} ${ey - er - 4} L${x - er} ${ey - er + 3}`} stroke={deep} strokeWidth="4" strokeLinecap="round" />}
                  </g>)}
          </motion.g>
        )}
        {!locked && (mood === 'wind'
          ? <path d={`M48 ${ey + 22} Q60 ${ey + 12} 72 ${ey + 22}`} stroke={deep} strokeWidth="4" fill={deep} strokeLinejoin="round" />
          : mood === 'idle'
            ? <path d={`M50 ${ey + 18} Q60 ${ey + 24} 70 ${ey + 18}`} stroke={deep} strokeWidth="4" fill="none" strokeLinecap="round" />
            : <path d={`M48 ${ey + 20} q4 -4 8 0 q4 4 8 0 q4 -4 8 0`} stroke={deep} strokeWidth="3.5" fill="none" strokeLinecap="round" />)}
        {has('armour') && (
          <g>
            <path d="M40 86 Q60 81 80 86 V99 Q60 106 40 99Z" fill="#d9d4f0" stroke="#8d84b8" strokeWidth="3" strokeLinejoin="round" />
            <path d="M46 88 Q60 85 74 88" stroke="#fff" strokeOpacity=".7" strokeWidth="2.5" fill="none" strokeLinecap="round" />
            {[48, 60, 72].map((x, k) => (
              <motion.circle key={x} cx={x} cy="94" r="2.3" fill="#8d84b8" animate={still ? undefined : { fill: ['#8d84b8', '#ffffff', '#8d84b8'] }} transition={{ duration: 0.5, repeat: Infinity, repeatDelay: 2.6, delay: k * 0.12 }} />
            ))}
          </g>
        )}
        {has('horns') && [-1, 1].map(d => {
          const x = 60 + d * 15
          return <path key={d} d={`M${x - d * 6} ${head + 4} Q${x + d * 8} ${head - 4} ${x + d * 14} ${head - 16} Q${x + d * 2} ${head - 8} ${x - d * 8} ${head - 1}Z`} fill="#fff4d6" stroke={side} strokeWidth="3" strokeLinejoin="round" />
        })}
        {has('crown') && (
          <motion.g style={{ originX: 0.5, originY: 1 }} animate={alive ? { rotate: [0, -6, 0, 6, 0] } : undefined} transition={loop(idle.s * 1.3)}>
            <path d={`M45 ${head + 2} L44 ${head - 13} L52 ${head - 5} L60 ${head - 17} L68 ${head - 5} L76 ${head - 13} L75 ${head + 2}Z`} fill="#ffc83d" stroke="#d99a00" strokeWidth="3" strokeLinejoin="round" />
            <circle cx="60" cy={head - 4} r="3" fill="#ff6b6b" />
            <motion.path d={`M76 ${head - 22} l2 4 4 2 -4 2 -2 4 -2 -4 -4 -2 4 -2Z`} fill="#fff" style={{ originX: 0.5, originY: 0.5 }}
              animate={still ? { opacity: 0 } : { scale: [0, 1.2, 0], opacity: [0, 1, 0] }} transition={{ duration: 0.9, repeat: Infinity, repeatDelay: 1.8 }} />
          </motion.g>
        )}
      </motion.g>
    </svg>
  )
}

/**
 * A window of the endless tower, shown as you arrive on a floor: the floor
 * above still a mystery, yours with Pi springing up onto it, the ones below
 * beaten, and a trophy on your best floor.
 */
export function Tower({ floor, best }: { floor: number; best: number }) {
  const rows = [floor + 1, floor, floor - 1, floor - 2].filter(f => f >= 0)
  return (
    <div className="mx-auto grid w-full max-w-72 gap-1.5" aria-label={`Floor ${floor + 1} of the tower`}>
      {rows.map(f => {
        const here = f === floor, above = f > floor, b = bossAt(f)
        return (
          <motion.div key={f} layout initial={here ? { y: 30, opacity: 0 } : false} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 22 }}
            className={`flex items-center gap-2 rounded-2xl px-3 py-1 ${here ? 'bg-violet text-white shadow-[0_4px_0_#4a2fc4]' : above ? 'border-2 border-dashed border-line' : 'bg-soft'}`}>
            <span className={`num w-7 font-display text-lg font-bold ${here ? '' : 'text-muted'}`}>{f + 1}</span>
            <div className={f < floor ? 'opacity-50' : ''}><BossArt shape={b.shape} tone={b.tone} gear={b.gear} mood={f < floor ? 'ko' : 'idle'} size={34} still locked={above} /></div>
            <span className={`min-w-0 flex-1 truncate text-left text-sm font-bold ${here ? '' : 'text-muted'}`}>{above ? '?' : b.name}</span>
            {f < floor && <span className="text-mint-d"><Icon name="check" size={18} /></span>}
            {f + 1 === best && !here && <span className="text-sun-d"><Icon name="trophy" size={18} /></span>}
            {here && (
              <motion.div initial={{ y: 44, scale: 0.7 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 14, delay: 0.25 }}>
                <Mascot mood="cheer" size={30} />
              </motion.div>
            )}
          </motion.div>
        )
      })}
    </div>
  )
}

/**
 * The boss collection: every boss in every lap's gear, the ones you've beaten
 * in colour (and moving), the rest as silhouettes with the floor they first
 * appear on. `fresh` looks, just won, get a pop and a glow.
 */
export function BossCollection({ have, fresh = [] }: { have: readonly string[]; fresh?: readonly string[] }) {
  const got = ALL_LOOKS.filter(id => have.includes(id)).length
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="text-[11px] font-extrabold tracking-widest text-muted">BOSS COLLECTION</span>
        <span className="num font-display font-bold">{got} / {ALL_LOOKS.length}</span>
      </div>
      <div className="mt-2 grid gap-1.5">
        {LOOKS.map((look, l) => (
          <div key={l} className="flex items-center gap-1 rounded-2xl bg-soft px-2 py-1">
            <span className="w-[4.5rem] shrink-0 text-[10px] font-extrabold tracking-wider text-muted">{l === 0 ? 'FIRST CLIMB' : look.title.toUpperCase()}</span>
            {BOSSES.map((_, i) => {
              const f = l * BOSSES.length + i, b = bossAt(f), id = lookId(f), owned = have.includes(id), isNew = fresh.includes(id)
              return (
                <motion.div key={id} className="relative flex flex-1 flex-col items-center" initial={isNew ? { scale: 0.3, rotate: -20 } : false} animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 12, delay: isNew ? 0.3 + fresh.indexOf(id) * 0.15 : 0 }} title={owned ? b.name : `Floor ${f + 1}`}>
                  {isNew && <span className="absolute -top-1 z-10 rounded-full bg-sun px-1.5 text-[9px] font-extrabold tracking-wider text-deep shadow-[0_2px_0_#d99a00]">NEW</span>}
                  <BossArt shape={b.shape} tone={b.tone} gear={b.gear} mood="idle" size={50} locked={!owned} />
                  {!owned && <span className="num -mt-1 text-[10px] font-bold text-muted">Floor {f + 1}</span>}
                </motion.div>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

/** The boss's health, with a pale "ghost" that catches up a moment later so you see how big the hit was. */
export function HpBar({ hp, max }: { hp: number; max: number }) {
  const w = `${Math.max(0, hp / max) * 100}%`
  return (
    <div className="relative h-4 overflow-hidden rounded-full bg-line" role="meter" aria-valuenow={hp} aria-valuemin={0} aria-valuemax={max} aria-label="Boss health">
      <motion.div className="absolute inset-y-0 left-0 rounded-full bg-[#ffb3b3]" initial={false} animate={{ width: w }} transition={{ delay: 0.35, duration: 0.4 }} />
      <motion.div className="absolute inset-y-0 left-0 rounded-full bg-mint" initial={false} animate={{ width: w }} transition={{ type: 'spring', stiffness: 400, damping: 30 }}
        style={{ boxShadow: 'inset 0 -4px 0 rgba(0,0,0,.12), inset 0 3px 0 rgba(255,255,255,.35)' }} />
    </div>
  )
}

/** The boss's attack: a red bar that fills on a timer, or (no clock) pips for the answers left before it strikes. */
export function Charge({ charge, turns }: { charge: number; turns?: number }) {
  if (turns !== undefined) {
    return (
      <div className="flex items-center justify-center gap-1.5" aria-label={`The boss strikes in ${TURNS - turns} answers`}>
        <span className="mr-1 text-[11px] font-extrabold tracking-widest text-muted">STRIKES IN</span>
        {Array.from({ length: TURNS }, (_, i) => (
          <motion.span key={i} animate={{ scale: i < turns ? 0.8 : 1 }} className={`block size-3.5 rounded-full ${i < turns ? 'bg-line' : 'bg-coral'}`} />
        ))}
      </div>
    )
  }
  const hot = charge >= WINDUP_AT
  return (
    <div className="flex items-center gap-2">
      <span className={`text-[11px] font-extrabold tracking-widest ${hot ? 'text-bad' : 'text-muted'}`}>ATTACK</span>
      <div className="relative h-3 flex-1 overflow-hidden rounded-full bg-line" role="meter" aria-valuenow={Math.round(charge * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Boss attack">
        <motion.div className="absolute inset-y-0 left-0 rounded-full bg-coral" animate={{ width: `${Math.min(charge, 1) * 100}%`, opacity: hot ? [1, 0.55, 1] : 1 }}
          transition={{ width: { duration: 0.1, ease: 'linear' }, opacity: { duration: 0.4, repeat: hot ? Infinity : 0 } }} />
      </div>
    </div>
  )
}

export function Hearts({ n, hurt }: { n: number; hurt: number }) {
  return (
    <motion.div key={hurt} animate={hurt ? { x: [0, -8, 8, -5, 5, 0] } : undefined} transition={{ duration: 0.35 }} className="flex gap-0.5" role="img" aria-label={`${n} of ${HEARTS} hearts left`}>
      {Array.from({ length: HEARTS }, (_, i) => (
        <motion.span key={i} animate={i < n ? { scale: 1, opacity: 1 } : { scale: [1.5, 0.8], opacity: 0.3 }} className={i < n ? 'text-coral' : 'text-lilac-d'}>
          <Icon name="heart" size={24} fill="currentColor" weight={0} />
        </motion.span>
      ))}
    </motion.div>
  )
}

/** What a card does to this boss: ×2 on its weakness, ½ on its shield. */
export function Tag({ match }: { match: Match }) {
  if (match === 'plain') return null
  return match === 'weak'
    ? <span className="absolute -right-2 -top-2.5 rotate-6 rounded-full bg-sun px-2 py-0.5 font-display text-sm font-bold text-deep shadow-[0_2px_0_#d99a00]">×2</span>
    : <span className="absolute -right-2 -top-2.5 -rotate-6 rounded-full bg-lilac px-2 py-0.5 font-display text-sm font-bold text-deep shadow-[0_2px_0_#9a85e6]">½</span>
}

/** One question card: the operation badge, the sum, its level, and what it does to this boss. */
export function CardFace({ op, text, lv, match, picked }: { op: BossOp; text: string; lv?: number; match: Match; picked: boolean }) {
  const [face, side] = PALETTE[OP_TONE[op]]
  return (
    <div className={`relative rounded-2xl border-[3px] bg-card px-2 pb-2.5 pt-2 text-center transition-colors ${picked ? 'border-violet' : 'border-line'}`}
      style={{ boxShadow: `0 ${picked ? 6 : 4}px 0 var(--color-side)` }}>
      <Tag match={match} />
      <div className="mx-auto grid size-8 place-items-center rounded-xl font-display text-xl font-bold text-deep" style={{ background: face, boxShadow: `0 3px 0 ${side}` }}>{SYM[op]}</div>
      <div className="num mt-1.5 whitespace-nowrap font-display text-[clamp(15px,4.6vw,22px)] font-bold leading-tight">{text}</div>
      {lv !== undefined && <div className="mt-0.5 text-[10px] short:hidden font-extrabold tracking-widest text-muted">LEVEL {Math.round(lv)}</div>}
    </div>
  )
}

export function AnswerBox({ value, reveal, active }: { value: string; reveal?: string | null; active: boolean }) {
  return (
    <div className={`num mx-auto flex h-[clamp(44px,7dvh,56px)] w-full max-w-56 items-center justify-center rounded-2xl border-[3px] text-3xl font-bold transition-colors ${reveal ? 'border-coral bg-coral-l text-bad' : value ? 'border-violet bg-soft text-ink' : 'border-line bg-soft text-lilac'}`}>
      {reveal ?? (value || (active ? '?' : '·'))}
    </div>
  )
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
export function Keypad({ onKey, disabled, skip }: { onKey: (k: string) => void; disabled: boolean; skip?: string }) {
  const key = (k: string, label: ReactNode, aria?: string) => (
    <motion.button key={k} type="button" aria-label={aria} disabled={disabled} onClick={() => { sfx.tap(); onKey(k) }}
      whileTap={disabled ? undefined : { y: 3, boxShadow: '0 1px 0 var(--color-side)' }} transition={{ type: 'spring', stiffness: 800, damping: 30 }}
      className="h-[clamp(40px,6.5dvh,52px)] rounded-2xl border-2 border-line bg-card font-display text-2xl font-semibold text-ink shadow-[0_4px_0_var(--color-side)] disabled:opacity-40">
      {label}
    </motion.button>
  )
  return (
    <div className="grid grid-cols-3 gap-2">
      {KEYS.map(d => key(d, d))}
      {key('ok', <span className="text-base">{skip ?? 'Check'}</span>, skip ?? 'Check')}
      {key('0', '0')}
      {key('del', <Icon name="del" size={26} className="mx-auto text-muted" />, 'Delete')}
    </div>
  )
}
