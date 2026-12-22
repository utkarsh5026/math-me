import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import { blast, Burst } from '../components/Celebrate'
import { Icon } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'
import { at, book, LEVELS, makeBoard, makeProof, passes, PROOF, RULE, SPARE, standing, type Board, type Level, type Trio } from './rule.logic'

/**
 * Prototype: Rule (2-4-6). A hidden rule decides which trios of digits pass.
 * Try any trio, watch what happens, and when you think you know the rule, prove
 * it on six tricky trios. Three looks share the same game underneath:
 *
 * A. Door: number buddies queue at a club. The doorman lets them in or turns
 *    them away, and to prove it you take over the door.
 * B. Machine: drop three digits in, the machine rattles and spits the trio into
 *    the green or the red tray; to prove it you sort for the machine.
 * C. Suspects: every rule is a face on the wall, and each test flips over the
 *    ones it rules out.
 */
type Look = 'Door' | 'Machine' | 'Suspects'
const LOOKS: readonly Look[] = ['Door', 'Machine', 'Suspects']

// ---------- proposed sounds (they move into sfx when the game is built) ----------
let ctx: AudioContext | null = null
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.15, to?: number) {
  if (!getData().sound) return
  ctx ??= new AudioContext()
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + start
  o.type = type; o.frequency.setValueAtTime(freq, t)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02)
}
const snd = {
  /** A digit steps up: a soft blip pitched by the digit, so a trio plays as three notes. */
  digit(v: number) { tone(330 * Math.pow(2, (v * 2) / 12), 0, 0.09, 'triangle', 0.1) },
  /** Two knocks on the club door. */
  knock() { [0, 0.11].forEach(t => { tone(170, t, 0.07, 'sine', 0.18, 95); tone(900, t, 0.02, 'triangle', 0.04) }) },
  /** The door opens and a bar of music spills out: a kick, then a bright chord on the off-beat, twice. */
  letIn() { [0, 0.2].forEach((t, k) => { tone(120, t, 0.1, 'sine', 0.2, 55); [523, 659, 784].forEach(f => tone(f * (k ? 1.335 : 1), t + 0.1, 0.12, 'triangle', 0.07)) }) },
  /** Turned away: the rope clicks shut and a small "aww" slides down. */
  away() { tone(1500, 0, 0.02, 'square', 0.03); tone(392, 0.05, 0.16, 'triangle', 0.1, 330); tone(311, 0.2, 0.24, 'triangle', 0.1, 247) },
  /** The machine shakes, thinking: six quick low rattles. */
  rattle() { for (let i = 0; i < 6; i++) tone(130 + (i % 2) * 50, i * 0.05, 0.04, 'square', 0.03) },
  /** A suspect card flips over: a flick and a flop, a little lower for each one. */
  flipOut(i = 0) { tone(900 - i * 60, i * 0.07, 0.05, 'triangle', 0.08, 500 - i * 30); tone(160, i * 0.07 + 0.05, 0.06, 'sine', 0.12, 90) },
  /** You take over the door: a cap lands, three notes up. */
  yourTurn() { tone(200, 0, 0.08, 'sine', 0.15, 110); [523, 659, 988].forEach((f, i) => tone(f, 0.1 + i * 0.08, 0.13, 'triangle', 0.12)) },
}

// ---------- the number buddies ----------
const TONES: readonly Tone[] = ['pink', 'sky', 'sun', 'mint', 'orange', 'lilac', 'lime', 'coral', 'violet']
type NumMood = 'idle' | 'cheer' | 'sad' | 'hope'
const tallOf = (v: number) => 54 + v * 6

/** A digit with a face and feet. Its height is its value, so "going up" really looks like stairs. */
function Num({ v, mood = 'idle', w = 58, still = false, i = 0 }: { v: number; mood?: NumMood; w?: number; still?: boolean; i?: number }) {
  const [face, side, ink] = PALETTE[TONES[v - 1]], h = tallOf(v)
  const ln = { fill: 'none', stroke: ink, strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  return (
    <svg width={w} height={((h + 10) * w) / 64} viewBox={`0 -4 64 ${h + 10}`} className="block overflow-visible" role="img" aria-label={`${v}`}>
      <ellipse cx="32" cy={h + 3} rx="22" ry="3" fill="#000" opacity=".22" />
      <motion.g animate={still || mood === 'sad' ? { rotate: 0 } : { rotate: [-3, 3, -3] }} transition={{ duration: 0.9 + i * 0.1, repeat: Infinity, ease: 'easeInOut' }} style={{ transformOrigin: `32px ${h}px` }}>
        <path d={mood === 'cheer' ? 'M9 30L-1 16M55 30L65 16' : mood === 'sad' ? 'M8 34L1 50M56 34L63 50' : 'M8 34L0 40M56 34L64 40'} {...ln} stroke={side} strokeWidth={6} />
        <ellipse cx="21" cy={h - 1} rx="8" ry="5" fill={side} /><ellipse cx="43" cy={h - 1} rx="8" ry="5" fill={side} />
        <rect x="6" y="4" width="52" height={h - 6} rx="19" fill={side} />
        <rect x="6" y="0" width="52" height={h - 6} rx="19" fill={face} />
        <ellipse cx="19" cy="8" rx="7" ry="3.5" fill="#fff" opacity=".45" transform="rotate(-18 19 8)" />
        {mood === 'cheer' ? <path d="M17 19q5-7 10 0M37 19q5-7 10 0" {...ln} /> : (
          <motion.g style={{ transformOrigin: '32px 18px' }} animate={still ? undefined : { scaleY: [1, 1, 0.1, 1] }} transition={{ duration: 0.25, times: [0, 0.4, 0.6, 1], repeat: Infinity, repeatDelay: 2.2 + i * 0.8 }}>
            {[22, 42].map(x => <g key={x}><circle cx={x} cy="18" r="6.5" fill="#fff" /><circle cx={x + (mood === 'hope' ? 2 : 0)} cy={mood === 'sad' ? 20.5 : mood === 'hope' ? 16.5 : 18.5} r="3.2" fill="#2a1f5c" /></g>)}
          </motion.g>
        )}
        <path d={mood === 'cheer' ? 'M26 25q6 8 12 0z' : mood === 'sad' ? 'M27 29q5-4 10 0' : 'M28 27q4 3 8 0'} {...ln} fill={mood === 'cheer' ? ink : 'none'} strokeWidth={2.5} />
        <text x="32" y={h - 11} textAnchor="middle" fontFamily="Fredoka,sans-serif" fontWeight="700" fontSize="27" fill={ink}>{v}</text>
      </motion.g>
    </svg>
  )
}

/** A tried trio in the log: three little tiles and the verdict. */
function Tried({ t, ok, still }: { t: Trio; ok: boolean; still: boolean }) {
  return (
    <motion.span layout initial={still ? false : { scale: 0, rotate: ok ? -12 : 12 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 520, damping: 20 }}
      className="num inline-flex items-center gap-1 rounded-xl bg-card px-1.5 py-1 font-display text-base font-bold shadow-[0_3px_0_var(--color-side)]">
      {t.map((v, i) => <span key={i} className="grid size-6 place-items-center rounded-lg" style={{ background: PALETTE[TONES[v - 1]][0], color: PALETTE[TONES[v - 1]][2] }}>{v}</span>)}
    </motion.span>
  )
}

// ---------- the doorman ----------
type DoorMood = 'idle' | 'think' | 'yes' | 'no' | 'break'
/** Bruno the doorman: a big round fellow with shades and a bow tie. He nods, shakes his head, and dozes while you take the door. */
function Bruno({ mood, size = 118, still }: { mood: DoorMood; size?: number; still: boolean }) {
  const ln = { fill: 'none', stroke: '#1b1240', strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  const move = still ? {} : mood === 'yes' ? { y: [0, 9, 0, 7, 0] } : mood === 'no' ? { x: [0, -9, 9, -7, 7, 0] } : mood === 'think' ? { rotate: [0, -5, 5, 0] } : { y: [0, -2, 0] }
  return (
    <svg width={size} height={size * 1.2} viewBox="0 0 120 144" className="block overflow-visible" role="img" aria-label="Bruno the doorman">
      <ellipse cx="60" cy="140" rx="42" ry="5" fill="#000" opacity=".3" />
      <path d="M10 138Q6 62 60 60Q114 62 110 138z" fill="#4a2fc4" /><path d="M10 133Q6 57 60 55Q114 57 110 133z" fill="#7b61ff" />
      <path d="M60 80V132" stroke="#4a2fc4" strokeWidth="3" /><circle cx="60" cy="102" r="3.5" fill="#ffc83d" /><circle cx="60" cy="119" r="3.5" fill="#ffc83d" />
      {mood === 'no' ? <path d="M104 88Q126 84 124 62" fill="none" stroke="#7b61ff" strokeWidth="15" strokeLinecap="round" /> : <path d="M102 90Q118 104 92 112" fill="none" stroke="#4a2fc4" strokeWidth="14" strokeLinecap="round" />}
      <path d="M18 90Q2 104 28 112" fill="none" stroke="#4a2fc4" strokeWidth="14" strokeLinecap="round" />
      {mood === 'no' && <circle cx="124" cy="56" r="10" fill="#ffd7b0" />}
      <motion.g key={mood} animate={move} transition={mood === 'idle' || mood === 'break' ? { duration: 2.2, repeat: Infinity, ease: 'easeInOut' } : { duration: mood === 'think' ? 0.4 : 0.5 }} style={{ transformOrigin: '60px 70px' }}>
        <circle cx="60" cy="42" r="33" fill="#e0a878" /><circle cx="60" cy="39" r="33" fill="#ffd7b0" />
        <circle cx="27" cy="42" r="6" fill="#ffd7b0" /><circle cx="93" cy="42" r="6" fill="#ffd7b0" />
        {mood === 'break' ? <path d="M40 38q7 5 14 0M66 38q7 5 14 0" {...ln} /> : <>
          <motion.g animate={{ y: mood === 'think' ? 6 : 0 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}>
            {mood === 'think' && <path d="M40 20q7-5 14 0M66 20q7-5 14 0" {...ln} />}
            <path d="M33 32h54" stroke="#1b1240" strokeWidth="4" /><rect x="35" y="30" width="22" height="15" rx="7" fill="#1b1240" /><rect x="63" y="30" width="22" height="15" rx="7" fill="#1b1240" />
            <path d="M40 35l5 5M68 35l5 5" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" opacity=".7" />
          </motion.g>
        </>}
        <path d={mood === 'yes' ? 'M46 53q14 14 28 0z' : mood === 'no' ? 'M48 60q12-8 24 0' : mood === 'break' ? 'M55 58h10' : 'M50 56q10 4 20 0'} {...ln} fill={mood === 'yes' ? '#1b1240' : 'none'} />
        {mood !== 'break' && <><path d="M30 20Q34 0 60 0Q86 0 90 20z" fill="#d64545" /><path d="M28 21h64" stroke="#a82f2f" strokeWidth="7" strokeLinecap="round" /><path d="M60 5l2.4 5 5.6.6-4.2 3.8 1.2 5.6-5-2.9-5 2.9 1.2-5.6-4.2-3.8 5.6-.6z" fill="#ffc83d" /></>}
      </motion.g>
      <path d="M60 77L44 69v16zM60 77l16-8v16z" fill="#ff6b6b" stroke="#d64545" strokeWidth="2" strokeLinejoin="round" />
      {mood === 'break' && !still && [0, 1].map(k => <motion.text key={k} x={92 + k * 10} y={14} fontFamily="Fredoka" fontWeight="700" fontSize={16 + k * 6} fill="#c9b8ff" animate={{ y: [0, -16], opacity: [0, 1, 0] }} transition={{ duration: 1.8, repeat: Infinity, delay: k * 0.7 }}>z</motion.text>)}
    </svg>
  )
}
/** The doorman's cap, worn by Pi while you hold the door. */
const capOnPi = <g transform="translate(20 -8)"><path d="M4 22Q6 2 32 2Q58 2 60 22z" fill="#d64545" /><path d="M2 23h60" stroke="#a82f2f" strokeWidth="6" strokeLinecap="round" /><circle cx="32" cy="12" r="4.5" fill="#ffc83d" /></g>

// ---------- the scenes ----------
type Fly = { id: number; t: Trio; ok: boolean; stage: 'ask' | 'go' }
type SceneProps = {
  trio: Trio; sel: number | null; onSel?: (i: number) => void; fly: Fly | null; doorman: DoorMood; sign: string | null
  proving: boolean; still: boolean; n: number; party: boolean; inside: number; waiting: number
}

/** Three digits standing side by side; tap one to change it. */
function Trio3({ t, sel, onSel, mood, still }: { t: Trio; sel: number | null; onSel?: (i: number) => void; mood: NumMood; still: boolean }) {
  return (
    <div className="flex items-end gap-1">
      {t.map((v, i) => (
        <motion.button key={i} type="button" disabled={!onSel} onClick={() => onSel?.(i)} aria-label={`Digit ${i + 1}: ${v}`} aria-pressed={sel === i}
          animate={{ y: sel === i ? -7 : 0 }} whileTap={onSel ? { scale: 0.92 } : undefined} transition={{ type: 'spring', stiffness: 520, damping: 22 }} className="relative">
          <motion.span key={v} className="block" initial={still ? false : { scaleY: 0.6, scaleX: 1.2 }} animate={{ scaleY: 1, scaleX: 1 }} transition={{ type: 'spring', stiffness: 560, damping: 14 }} style={{ transformOrigin: '50% 100%' }}>
            <Num v={v} i={i} mood={mood} still={still} w={56} />
          </motion.span>
          {sel === i && <motion.span layoutId="rule-sel" className="absolute -bottom-2.5 left-1/2 size-2.5 -translate-x-1/2 rounded-full bg-sun" />}
        </motion.button>
      ))}
    </div>
  )
}

const NIGHT = { wall: '#2b1f66', wall2: '#1d1450', floor: '#150e3c', brick: 'rgba(255,255,255,.05)' }

function DoorScene({ trio, sel, onSel, fly, doorman, sign, proving, still, n, party, inside, waiting }: SceneProps) {
  const open = (fly?.stage === 'go' && fly.ok) || party
  return (
    <div className="relative overflow-hidden rounded-3xl" style={{ height: 292, background: `linear-gradient(${NIGHT.wall}, ${NIGHT.wall2})`, boxShadow: '0 5px 0 #0c0920' }}>
      <div className="absolute inset-0" style={{ backgroundImage: `repeating-linear-gradient(0deg, transparent 0 16px, ${NIGHT.brick} 16px 18px), repeating-linear-gradient(90deg, transparent 0 34px, ${NIGHT.brick} 34px 36px)` }} />
      {/* the neon sign: ? until the rule is proved */}
      <div className="absolute inset-x-0 top-3 flex justify-center">
        <motion.div key={sign ?? '?'} initial={still ? false : { rotateX: 90 }} animate={{ rotateX: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }}
          className="rounded-2xl border-[3px] px-4 py-1 text-center font-display font-bold" style={{ borderColor: sign ? '#ffc83d' : '#ff8fb8', color: sign ? '#ffc83d' : '#ff8fb8', background: '#150e3c', boxShadow: `0 0 18px ${sign ? '#ffc83d88' : '#ff8fb866'}` }}>
          {sign ? sign : <>Only <motion.span className="inline-block text-xl" animate={still ? undefined : { opacity: [1, 0.55, 1], scale: [1, 1.12, 1] }} transition={{ duration: 1.4, repeat: Infinity }}>???</motion.span> get in</>}
        </motion.div>
      </div>
      <div className="absolute inset-x-0 bottom-0 h-11" style={{ background: NIGHT.floor }} />
      <div className="absolute bottom-3 left-0 h-6 w-[68%] rounded-r-xl" style={{ background: '#d64545', boxShadow: 'inset 0 4px 0 #ff6b6b' }} />

      {/* the door, with the party behind it */}
      <div className="absolute bottom-9 right-3 h-[172px] w-[92px] rounded-t-[46px] p-[6px]" style={{ background: '#ffc83d' }}>
        <div className="relative h-full w-full overflow-hidden rounded-t-[40px]" style={{ background: 'linear-gradient(#ff8fb8, #ffc83d)', perspective: 500 }}>
          {[0, 1, 2].map(k => <motion.span key={k} className="absolute -top-4 left-1/2 h-56 w-6 origin-top" style={{ background: ['#6fd3ff88', '#b8f28c88', '#ffffff77'][k] }} animate={open && !still ? { rotate: [-35 + k * 30, 25 + k * 12, -35 + k * 30] } : { rotate: k * 24 - 24 }} transition={{ duration: 0.9, repeat: Infinity }} />)}
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-center">
            {Array.from({ length: Math.min(3, inside) }, (_, k) => <motion.span key={k} animate={still ? undefined : { y: [0, -9, 0] }} transition={{ duration: 0.42, repeat: Infinity, delay: k * 0.12 }}><Num v={[3, 7, 5][k]} mood="cheer" w={24} still={still} i={k} /></motion.span>)}
          </div>
          <motion.div className="absolute inset-0 origin-right rounded-t-[40px]" initial={false} animate={{ rotateY: open ? 105 : 0 }} transition={{ type: 'spring', stiffness: 210, damping: 18 }}
            style={{ background: '#22c493', boxShadow: 'inset 0 0 0 5px #138a66' }}>
            <span className="absolute left-3 top-1/2 size-3.5 rounded-full bg-sun" /><span className="absolute left-1/2 top-8 grid size-9 -translate-x-1/2 place-items-center rounded-full bg-[#138a66]"><span className="size-5 rounded-full" style={{ background: 'linear-gradient(#ff8fb8,#ffc83d)' }} /></span>
          </motion.div>
        </div>
      </div>

      {/* the doorman, or the cap on Pi while you hold the door */}
      <motion.div className="absolute bottom-7" initial={false} animate={{ right: proving ? -8 : 88, scale: proving ? 0.62 : 0.84 }} transition={{ type: 'spring', stiffness: 160, damping: 20 }} style={{ transformOrigin: '50% 100%' }}>
        <Bruno mood={proving ? 'break' : doorman} size={104} still={still} />
      </motion.div>
      <AnimatePresence>{proving && (
        <motion.div key="pi" className="absolute bottom-7 right-[96px]" initial={still ? false : { y: -120, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -80, opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 15 }}>
          <Mascot mood={fly ? (fly.stage === 'go' ? 'correct' : 'focus') : 'focus'} size={74} wear={capOnPi} />
        </motion.div>
      )}</AnimatePresence>

      {/* the rope */}
      <motion.div className="absolute bottom-8 left-[53%] h-1.5 w-11 origin-right rounded-full bg-sun" initial={false} animate={{ rotate: open ? 72 : 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }} />

      {/* whoever is still in the queue while you prove it */}
      <div className="absolute bottom-[92px] left-2 flex gap-1 opacity-70">{Array.from({ length: waiting }, (_, k) => <span key={k} className="size-2.5 rounded-full bg-lilac" />)}</div>

      {/* the trio on the carpet, and the one the doorman is answering */}
      {!party && !fly && (
        <motion.div key={`t${n}`} className="absolute bottom-6 left-3" initial={still ? false : { x: -190 }} animate={{ x: 0, y: still ? 0 : [0, -12, 0, -7, 0] }} transition={{ x: { type: 'spring', stiffness: 240, damping: 24 }, y: { duration: 0.45 } }}>
          <Trio3 t={trio} sel={sel} onSel={onSel} mood="hope" still={still} />
        </motion.div>
      )}
      {fly && (
        <motion.div key={`f${fly.id}`} className="absolute bottom-6 left-3" style={{ transformOrigin: '50% 100%' }} initial={false}
          animate={fly.stage === 'ask' ? { x: 0 } : fly.ok ? { x: [0, 90, 205], y: [0, -26, -6], scale: [1, 0.85, 0.35], opacity: [1, 1, 0] } : { x: [0, 14, -60, -230], y: [0, 0, -4, 0], opacity: [1, 1, 1, 0] }}
          transition={{ duration: still ? 0 : fly.ok ? 0.7 : 0.9, ease: 'easeInOut' }}>
          <Trio3 t={fly.t} sel={null} mood={fly.stage === 'ask' ? 'hope' : fly.ok ? 'cheer' : 'sad'} still={still} />
        </motion.div>
      )}
      <Verdict fly={fly} yes="Come in!" no="Not tonight" />
      {party && !still && <span className="absolute right-14 top-28"><Burst color="#ffc83d" r={110} n={16} /></span>}
    </div>
  )
}

function Verdict({ fly, yes, no }: { fly: Fly | null; yes: string; no: string }) {
  return (
    <AnimatePresence>{fly?.stage === 'go' && (
      <motion.span key={fly.id} className="absolute left-1/2 top-[74px] z-10 whitespace-nowrap rounded-full px-4 py-1.5 font-display text-lg font-bold" style={{ x: '-50%', background: fly.ok ? PALETTE.mint[0] : PALETTE.coral[0], color: fly.ok ? '#0b3d2e' : '#fff' }}
        initial={{ scale: 0, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0.4, opacity: 0 }} transition={{ type: 'spring', stiffness: 560, damping: 18 }}>
        {fly.ok ? <>✓ {yes}</> : <>✗ {no}</>}
      </motion.span>
    )}</AnimatePresence>
  )
}

function MachineScene({ trio, sel, onSel, fly, sign, proving, still, n, party }: SceneProps) {
  const lamp = fly?.stage === 'go' ? (fly.ok ? PALETTE.mint[0] : PALETTE.coral[0]) : party ? PALETTE.sun[0] : '#6b5fa3'
  const busy = fly?.stage === 'ask'
  return (
    <div className="relative overflow-hidden rounded-3xl" style={{ height: 332, background: 'light-dark(#dff3ff, #1c2a4d)', boxShadow: '0 5px 0 var(--color-side)' }}>
      <div className="absolute inset-x-0 top-2 flex justify-center">
        {!fly && !party && <motion.div key={`t${n}`} initial={still ? false : { y: -110 }} animate={{ y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}><Trio3 t={trio} sel={sel} onSel={onSel} mood="hope" still={still} /></motion.div>}
        {busy && <motion.div key={`d${fly.id}`} initial={false} animate={still ? { opacity: 0 } : { y: [0, -14, 96], scale: [1, 1, 0.25], opacity: [1, 1, 0] }} transition={{ duration: 0.34 }}><Trio3 t={fly.t} sel={null} mood="hope" still={still} /></motion.div>}
      </div>
      <motion.div className="absolute inset-x-6 top-[122px]" animate={busy && !still ? { x: [0, -5, 5, -5, 5, 0], y: [0, -3, 0, -3, 0] } : { x: 0 }} transition={{ duration: 0.36 }}>
        <div className="mx-auto h-7 w-40" style={{ background: PALETTE.lilac[1], clipPath: 'polygon(0 0,100% 0,78% 100%,22% 100%)' }} />
        <div className="relative rounded-3xl px-4 py-3 text-center" style={{ background: PALETTE.violet[0], boxShadow: `0 8px 0 ${PALETTE.violet[1]}` }}>
          <motion.span className="absolute -top-2.5 right-6 size-6 rounded-full border-4 border-white/60" animate={{ background: lamp, scale: fly?.stage === 'go' ? [1, 1.5, 1] : 1 }} />
          <div className="flex justify-center gap-5" aria-hidden>{[0, 1].map(k => <span key={k} className="relative grid size-8 place-items-center rounded-full bg-white"><motion.span className="size-3.5 rounded-full bg-deep" animate={busy && !still ? { x: [0, 6, -6, 0], y: [0, -5, 4, 0] } : { x: 0, y: fly || party ? 5 : -4 }} transition={{ duration: 0.36 }} /></span>)}</div>
          <div className="mt-1.5 rounded-xl px-3 py-1 font-display text-lg font-bold" style={{ background: '#1b1240', color: sign ? '#ffc83d' : '#ff8fb8' }}>{sign ?? (proving ? 'You sort!' : 'Rule: ???')}</div>
          {[0, 1].map(k => <motion.span key={k} className="absolute top-3 h-8 w-2 rounded-full bg-sun" style={{ [k ? 'right' : 'left']: -6 }} animate={busy && !still ? { rotate: [0, 360] } : { rotate: 0 }} transition={{ duration: 0.36 }} />)}
        </div>
      </motion.div>
      {(['mint', 'coral'] as const).map((tn, k) => (
        <motion.div key={tn} className="absolute bottom-3 grid h-12 w-[42%] place-items-center rounded-2xl font-display font-bold" style={{ [k ? 'right' : 'left']: 14, background: PALETTE[tn][0], color: PALETTE[tn][2], boxShadow: `0 5px 0 ${PALETTE[tn][1]}` }}
          animate={fly?.stage === 'go' && fly.ok === !k && !still ? { y: [0, 6, 0], scale: [1, 1.05, 1] } : { y: 0 }}>{k ? '✗ Breaks it' : '✓ Fits the rule'}</motion.div>
      ))}
      {fly?.stage === 'go' && !still && (
        <motion.div key={`o${fly.id}`} className="absolute bottom-10 left-1/2 flex -translate-x-1/2 gap-1" initial={{ y: -46, scale: 0.3, x: 0 }} animate={{ y: [-46, -60, 4], x: fly.ok ? -92 : 92, scale: 0.8 }} transition={{ duration: 0.45 }}>
          {fly.t.map((v, i) => <Num key={i} v={v} w={28} mood={fly.ok ? 'cheer' : 'sad'} still={still} i={i} />)}
        </motion.div>
      )}
      {party && !still && <span className="absolute left-1/2 top-44"><Burst color="#ffc83d" r={130} n={16} /></span>}
    </div>
  )
}

/** One rule on the suspects wall: a face that worries when few are left, and flips over once ruled out. */
function Suspect({ id, out, last, guilty, k, onClick, still }: { id: string; out: boolean; last: boolean; guilty: boolean; k: number; onClick?: () => void; still: boolean }) {
  const [face, side, ink] = guilty ? PALETTE.sun : PALETTE[TONES[k % 7]]
  return (
    <motion.button type="button" onClick={onClick} disabled={!onClick} aria-pressed={out} className="relative min-h-[62px] w-full rounded-2xl" style={{ perspective: 500 }} whileTap={onClick ? { scale: 0.95 } : undefined}>
      <motion.span className="absolute inset-0 flex items-center gap-1.5 rounded-2xl px-2 text-left" initial={false} animate={{ rotateY: out ? 180 : 0 }} transition={still ? { duration: 0 } : { type: 'spring', stiffness: 260, damping: 20 }}
        style={{ background: face, color: ink, boxShadow: `0 4px 0 ${side}`, backfaceVisibility: 'hidden' }}>
        <svg width="26" height="26" viewBox="0 0 30 30" className="shrink-0" aria-hidden><circle cx="9" cy="11" r="5" fill="#fff" /><circle cx="21" cy="11" r="5" fill="#fff" /><circle cx={last ? 9 : 10} cy="12" r="2.4" fill="#2a1f5c" /><circle cx={last ? 21 : 22} cy="12" r="2.4" fill="#2a1f5c" /><path d={guilty ? 'M8 20q7 8 14 0z' : last ? 'M10 24q5-5 10 0' : 'M10 22q5 3 10 0'} fill={guilty ? ink : 'none'} stroke={ink} strokeWidth="2.4" strokeLinecap="round" /></svg>
        <span className="font-display text-[13px] font-bold leading-tight">{RULE.get(id)!.name}</span>
      </motion.span>
      <motion.span className="absolute inset-0 grid place-items-center rounded-2xl bg-soft text-xs font-bold text-muted" initial={false} animate={{ rotateY: out ? 0 : -180 }} transition={still ? { duration: 0 } : { type: 'spring', stiffness: 260, damping: 20 }}
        style={{ backfaceVisibility: 'hidden', border: '2px dashed var(--color-line)' }}><span className="line-through">{RULE.get(id)!.name}</span></motion.span>
    </motion.button>
  )
}

function SuspectScene({ trio, sel, onSel, fly, still, n, party, sign }: SceneProps) {
  return (
    <div className="relative overflow-hidden rounded-3xl bg-soft" style={{ height: 156 }}>
      <motion.div className="pointer-events-none absolute left-1/2 top-0 h-full w-72 -translate-x-1/2" style={{ background: 'linear-gradient(rgba(255,200,61,.55), rgba(255,200,61,0))', clipPath: 'polygon(40% 0,60% 0,100% 100%,0 100%)' }} animate={fly && !still ? { opacity: [1, 0.3, 1] } : { opacity: 0.7 }} />
      <div className="absolute inset-x-0 bottom-3 flex justify-center">
        {party ? <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className="self-center rounded-2xl bg-sun px-4 py-3 font-display text-xl font-bold text-deep">{sign}</motion.div>
          : <motion.div key={fly ? `f${fly.id}` : `t${n}`} initial={still || fly ? false : { y: 90 }} animate={fly?.stage === 'go' && !still ? (fly.ok ? { y: [0, -22, 0] } : { x: [0, -10, 10, -6, 0] }) : { y: 0 }} transition={fly ? { duration: 0.4 } : { type: 'spring', stiffness: 280, damping: 18 }}>
              <Trio3 t={fly?.t ?? trio} sel={fly ? null : sel} onSel={fly ? undefined : onSel} mood={fly?.stage === 'go' ? (fly.ok ? 'cheer' : 'sad') : 'hope'} still={still} />
            </motion.div>}
      </div>
      <Verdict fly={fly} yes="Fits!" no="Doesn't fit" />
    </div>
  )
}

// ---------- the game ----------
type Phase = 'test' | 'prove' | 'done'

function Game({ look, level, board, onNew }: { look: Look; level: Level; board: Board; onNew: () => void }) {
  const still = !!useReducedMotion()
  const [trio, setTrio] = useState<Trio>(board.open)
  const [sel, setSel] = useState(0)
  const [tests, setTests] = useState<{ t: Trio; ok: boolean }[]>([])
  const [fly, setFly] = useState<Fly | null>(null)
  const [door, setDoor] = useState<DoorMood>('idle')
  const [phase, setPhase] = useState<Phase>('test')
  const [proof, setProof] = useState<Trio[]>([])
  const [done, setDone] = useState<Trio[]>([])
  const [slips, setSlips] = useState(0)
  const [shown, setShown] = useState<Trio[]>([])
  const [n, setN] = useState(0)
  const [flipped, setFlipped] = useState<Set<string>>(() => new Set())
  const [wall, setWall] = useState(false)
  const [line, setLine] = useState<ReactNode>(<>{board.open.join('-')} gets in. Tap a number to change it, then try your trio.</>)
  const [pi, react] = usePi('focus')
  const ids = useRef(0), busy = useRef(false), timers = useRef<number[]>([])
  const later = useCallback((f: () => void, ms: number) => { timers.current.push(window.setTimeout(f, still ? Math.min(ms, 350) : ms)) }, [still])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const name = RULE.get(board.rule)!.name
  const seen = [{ t: board.open, ok: true }, ...tests, ...shown.map(t => ({ t, ok: passes(board.rule, t) }))]
  const left = standing(book(level), board.rule, seen.map(x => x.t))
  // Easy flips the ruled-out rules for you; after that it's your job.
  const auto = level === 'Easy'
  const isOut = (id: string) => (phase === 'done' ? id !== board.rule : auto ? !left.includes(id) : flipped.has(id))
  const already = seen.some(x => at(x.t) === at(trio))

  const put = (v: number) => {
    if (phase !== 'test' || busy.current) return
    snd.digit(v); buzz(6)
    setTrio(t => t.map((x, i) => (i === sel ? v : x)) as unknown as Trio); setSel(s => (s + 1) % 3)
  }
  const run = (t: Trio, ok: boolean, after: () => void) => {
    busy.current = true
    const id = ++ids.current
    setFly({ id, t, ok, stage: 'ask' }); setDoor('think')
    if (look === 'Machine') snd.rattle(); else snd.knock()
    later(() => { setFly({ id, t, ok, stage: 'go' }); setDoor(ok ? 'yes' : 'no'); if (ok) snd.letIn(); else snd.away(); buzz(ok ? 20 : 35) }, 420)
    later(() => { setFly(null); setDoor('idle'); setN(x => x + 1); busy.current = false; after() }, 1250)
  }
  const test = () => {
    if (busy.current || already || phase !== 'test') return
    const t = trio, ok = passes(board.rule, t)
    run(t, ok, () => {
      const now = [...tests, { t, ok }]
      setTests(now)
      const gone = left.length - standing(left, board.rule, [t]).length
      if (gone && (look === 'Suspects' || wall) && auto) for (let i = 0; i < Math.min(gone, 5); i++) snd.flipOut(i)
      const yes = [...now].reverse().findIndex(x => !x.ok), run4 = yes === -1 ? now.length : yes
      if (run4 >= 3) { react('shrug'); setLine(<>{run4} in a row got in. What would <b className="text-ink">not</b> get in?</>) }
      else if (!ok) { react('aha'); setLine(<>A no! That tells you a lot. What changed?</>) }
      else { react('correct'); setLine(<>In they go. Is that because of the rule you're thinking of, or a simpler one?</>) }
    })
  }
  const prove = () => {
    if (busy.current) return
    setProof(makeProof(board, [...tests.map(x => x.t), ...shown])); setDone([]); setPhase('prove'); setN(x => x + 1); snd.yourTurn(); react('ready')
    setLine(look === 'Door' ? <>Bruno's on a break. <b className="text-ink">You're on the door:</b> who gets in?</> : <>Your turn to judge. Does each trio fit the rule?</>)
  }
  const judge = (say: boolean) => {
    if (busy.current || phase !== 'prove') return
    const t = proof[done.length], ok = passes(board.rule, t)
    if (say === ok) {
      run(t, ok, () => {
        const d = [...done, t]; setDone(d)
        if (d.length < PROOF) { setLine(<>{PROOF - d.length} to go.</>); return }
        setPhase('done'); react('party'); sfx.win(); blast(0.8); setLine(<>You've got it!</>)
      })
      return
    }
    busy.current = true; sfx.wrong(); buzz(60); react('oops'); setSlips(s => s + 1)
    setLine(<>{t.join('-')} {ok ? 'should get in' : "shouldn't get in"}. So the rule isn't quite what you think. Test some more.</>)
    later(() => { busy.current = false; setShown(s => [...s, ...done, t]); setPhase('test'); setN(x => x + 1) }, 1600)
  }

  // Keyboard: 1 to 9 set a digit, arrows move, Enter tries it; Y and N judge.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key >= '1' && e.key <= '9') put(Number(e.key))
      else if (e.key === 'ArrowLeft') setSel(s => (s + 2) % 3)
      else if (e.key === 'ArrowRight') setSel(s => (s + 1) % 3)
      else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) test()
      else if (e.key === 'y') judge(true)
      else if (e.key === 'n') judge(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const stars = Math.max(1, 3 - (tests.length > board.par + SPARE ? 1 : 0) - Math.min(2, slips))
  const Scene = look === 'Door' ? DoorScene : look === 'Machine' ? MachineScene : SuspectScene
  const showWall = look === 'Suspects' || wall
  const never = standing(board.suspects, board.rule, tests.map(x => x.t)).filter(i => i !== board.rule)

  return (
    <div className="mx-auto max-w-md select-none">
      <div className="mb-3 flex items-center justify-between text-sm font-extrabold text-muted">
        <span>Tests <b className="num font-display text-lg text-ink">{tests.length}</b> · par {phase === 'done' ? board.par : '?'} · ★★★ up to <b className="text-ink">{board.par + SPARE}</b></span>
        <Chip on={false} onClick={onNew}>New rule</Chip>
      </div>
      <Scene trio={phase === 'prove' ? proof[done.length] ?? trio : trio} sel={phase === 'test' ? sel : null} onSel={phase === 'test' ? i => { sfx.tap(); setSel(i) } : undefined}
        fly={fly} doorman={door} sign={phase === 'done' ? name : null} proving={phase === 'prove'} still={still} n={n} party={phase === 'done'} inside={1 + tests.filter(x => x.ok).length} waiting={phase === 'prove' ? Math.max(0, PROOF - done.length - 1) : 0} />

      <div className="mt-3 flex items-center gap-2">
        <Mascot {...pi} size={50} />
        <div className="min-h-12 flex-1 rounded-2xl bg-card px-3 py-2 font-semibold leading-snug text-body shadow-[0_3px_0_var(--color-side)]" aria-live="polite">{line}</div>
      </div>

      {phase === 'test' && <>
        <div className="mt-3 grid grid-cols-9 gap-1">
          {Array.from({ length: 9 }, (_, i) => i + 1).map(v => (
            <motion.button key={v} type="button" onClick={() => put(v)} whileTap={{ y: 4, scale: 0.94 }} className="num grid h-12 place-items-center rounded-xl font-display text-xl font-bold"
              style={{ background: PALETTE[TONES[v - 1]][0], color: PALETTE[TONES[v - 1]][2], boxShadow: `0 4px 0 ${PALETTE[TONES[v - 1]][1]}` }}>{v}</motion.button>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-[3fr_2fr] gap-2">
          <Btn tone="mint" onClick={test} disabled={already} className="text-xl">{already ? 'Already tried' : `Try ${trio.join('-')}`}</Btn>
          <Btn tone="sun" onClick={prove} disabled={!tests.length}>I know it!</Btn>
        </div>
      </>}
      {phase === 'prove' && <>
        <div className="mt-3 flex justify-center gap-1.5">{Array.from({ length: PROOF }, (_, i) => <motion.span key={i} className="size-3.5 rounded-full" animate={{ scale: i === done.length ? 1.35 : 1, background: i < done.length ? PALETTE.mint[0] : i === done.length ? PALETTE.sun[0] : '#9a85e655' }} />)}</div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Btn tone="coral" silent onClick={() => judge(false)} className="text-xl">{look === 'Door' ? 'Turn away' : "Doesn't fit"}</Btn>
          <Btn tone="mint" silent onClick={() => judge(true)} className="text-xl">{look === 'Door' ? 'Let in' : 'Fits'}</Btn>
        </div>
      </>}
      {phase === 'done' && (
        <Card className="mt-3">
          <div className="flex items-center justify-between"><span className="font-display text-xl font-bold">{name}</span><span className="font-display text-2xl text-sun-d">{'★'.repeat(stars)}{'☆'.repeat(3 - stars)}</span></div>
          <p className="mt-2 font-semibold leading-snug text-body">You used {tests.length} {tests.length === 1 ? 'test' : 'tests'}. Par was {board.par}: {board.best.map(t => t.join('-')).join(' and ')} would have ruled out every other rule.</p>
          {never.length > 0 && <p className="mt-2 font-semibold leading-snug text-body">Your tests never ruled out <b className="text-ink">{never.map(i => RULE.get(i)!.name).join(', ')}</b>.</p>}
          <Btn tone="mint" className="mt-3 w-full" onClick={onNew}>Next rule</Btn>
        </Card>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3">
        {[true, false].map(ok => (
          <div key={String(ok)} className="rounded-2xl p-2.5" style={{ background: `color-mix(in srgb, ${PALETTE[ok ? 'mint' : 'coral'][0]} 20%, var(--color-card))` }}>
            <div className="mb-1.5 flex items-center gap-1 font-display text-sm font-bold"><Icon name={ok ? 'check' : 'x'} size={16} weight={3.5} />{look === 'Door' ? (ok ? 'Got in' : 'Turned away') : ok ? 'Fits' : "Doesn't fit"}</div>
            <div className="flex min-h-9 flex-wrap gap-1.5">{seen.filter(x => x.ok === ok).map(x => <Tried key={at(x.t)} t={x.t} ok={ok} still={still} />)}</div>
          </div>
        ))}
      </div>

      {look !== 'Suspects' && <div className="mt-4 flex justify-center"><Chip on={wall} onClick={() => setWall(w => !w)}><Icon name="book" size={16} className="mr-1 inline" />Rule book</Chip></div>}
      {showWall && (
        <div className="mt-3">
          <p className="mb-2 text-center text-sm font-bold text-muted">{auto ? `${left.length} of ${book(level).length} rules still fit what you've seen` : 'Tap a rule to cross it off'}</p>
          <div className="grid grid-cols-2 gap-2 min-[420px]:grid-cols-3">{book(level).map((id, k) => (
            <Suspect key={id} id={id} k={k} out={isOut(id)} last={auto && left.length <= 2} guilty={phase === 'done' && id === board.rule} still={still}
              onClick={auto || phase === 'done' ? undefined : () => { snd.flipOut(); setFlipped(f => { const g = new Set(f); if (!g.delete(id)) g.add(id); return g }) }} />
          ))}</div>
        </div>
      )}
    </div>
  )
}

export default function RuleProto() {
  const [look, setLook] = useState<Look>('Door')
  const [run, setRun] = useState<{ level: Level; board: Board; n: number }>(() => ({ level: 'Easy', board: makeBoard('Easy'), n: 0 }))
  const deal = (level: Level) => setRun(r => ({ level, board: makeBoard(level, Math.random, r.board.rule), n: r.n + 1 }))
  return (
    <div>
      <PageTitle title="Rule" sub="Three numbers, one hidden rule. Test it, then prove it." back="/lab" />
      <div className="mb-3 flex flex-col items-center gap-3">
        <Segmented value={look} onChange={setLook} options={LOOKS.map(v => ({ v, label: v }))} />
        <Segmented value={run.level} onChange={deal} options={LEVELS.map(v => ({ v, label: v }))} />
      </div>
      <Game key={`${look}-${run.n}`} look={look} level={run.level} board={run.board} onNew={() => deal(run.level)} />
      <Card className="mx-auto mt-6 max-w-md">
        <div className="mb-2 font-display text-lg font-bold">New sounds</div>
        <div className="flex flex-wrap gap-2">
          {([['Digits', () => [2, 4, 6].forEach((v, i) => setTimeout(() => snd.digit(v), i * 130))], ['Knock', snd.knock], ['Let in', snd.letIn], ['Turned away', snd.away], ['Machine', snd.rattle], ['Card flips', () => snd.flipOut()], ['Your turn', snd.yourTurn]] as [string, () => void][]).map(([l, f]) => <Chip key={l} on={false} onClick={f}>{l}</Chip>)}
        </div>
      </Card>
    </div>
  )
}
