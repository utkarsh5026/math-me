import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import { PALETTE, type Tone } from './ui'
import { Icon } from './icons'
import { sfx } from '../lib/sound'
import { HEARTS, SYM, TURNS, WINDUP_AT, type BossOp, type Match, type Shape } from '../lib/bossBattle'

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

/** A boss, drawn in the candy style: the body twice (the darker "side" under it), eyes that tell its mood. */
export function BossArt({ shape, tone: t, mood, size = 120 }: { shape: Shape; tone: Tone; mood: BossMood; size?: number | string }) {
  const [face, side] = PALETTE[t]
  const [ex, ey, er] = EYES[shape]
  const eyes = [ex, 120 - ex]
  const deep = '#2a1f5c'
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden>
      <ellipse cx="60" cy="112" rx="38" ry="5" fill="rgb(42 31 92 / .15)" />
      {shape === 'crab' && [20, 100].map(x => (
        <g key={x}>
          <path d={`M${x} 64 L${x === 20 ? 30 : 90} 72`} stroke={side} strokeWidth="7" strokeLinecap="round" />
          <circle cx={x} cy="52" r="15" fill={side} />
          <circle cx={x} cy="48" r="15" fill={face} />
          <path d={`M${x - 4} 34 L${x} 46 L${x + 4} 34Z`} fill={side} />
        </g>
      ))}
      {shape === 'crab' && eyes.map(x => <path key={x} d={`M${x} 46 V${ey + 4}`} stroke={side} strokeWidth="5" strokeLinecap="round" />)}
      {shape === 'golem' && [16, 104].map(x => <rect key={x} x={x - 10} y="48" width="20" height="34" rx="8" fill={side} />)}
      <path d={BODY[shape]} fill={side} transform="translate(0 6)" />
      <path d={BODY[shape]} fill={face} />
      {shape === 'owl' && <ellipse cx="60" cy="86" rx="18" ry="14" fill="#fff" opacity=".35" />}
      {shape === 'golem' && <path d="M40 92 L48 84 L44 78" stroke={side} strokeWidth="3" fill="none" strokeLinecap="round" />}
      {shape === 'blob' && <ellipse cx="44" cy="38" rx="9" ry="5" fill="#fff" opacity=".45" transform="rotate(-20 44 38)" />}
      {eyes.map((x, k) => mood === 'ko'
        ? <path key={x} d={`M${x - 6} ${ey - 6} L${x + 6} ${ey + 6} M${x + 6} ${ey - 6} L${x - 6} ${ey + 6}`} stroke={deep} strokeWidth="4" strokeLinecap="round" />
        : mood === 'hurt'
          ? <path key={x} d={k === 0 ? `M${x - 7} ${ey - 5} L${x + 5} ${ey} L${x - 7} ${ey + 5}` : `M${x + 7} ${ey - 5} L${x - 5} ${ey} L${x + 7} ${ey + 5}`} stroke={deep} strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          : <g key={x}>
              <circle cx={x} cy={ey} r={er} fill="#fff" />
              <circle cx={x + (k === 0 ? 2 : -2)} cy={ey + 2} r={er * 0.5} fill={deep} />
              {mood === 'wind' && <path d={k === 0 ? `M${x - er - 2} ${ey - er - 4} L${x + er} ${ey - er + 3}` : `M${x + er + 2} ${ey - er - 4} L${x - er} ${ey - er + 3}`} stroke={deep} strokeWidth="4" strokeLinecap="round" />}
            </g>)}
      {mood === 'wind'
        ? <path d={`M48 ${ey + 22} Q60 ${ey + 12} 72 ${ey + 22}`} stroke={deep} strokeWidth="4" fill={deep} strokeLinejoin="round" />
        : mood === 'idle'
          ? <path d={`M50 ${ey + 18} Q60 ${ey + 24} 70 ${ey + 18}`} stroke={deep} strokeWidth="4" fill="none" strokeLinecap="round" />
          : <path d={`M48 ${ey + 20} q4 -4 8 0 q4 4 8 0 q4 -4 8 0`} stroke={deep} strokeWidth="3.5" fill="none" strokeLinecap="round" />}
    </svg>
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
