import type { ReactNode, Ref } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { PALETTE, type Tone } from './ui'
import { Burst } from './Celebrate'
import { Icon } from './icons'
import Mascot from './Mascot'
import type { Trio } from '../lib/rule'

/**
 * Rule's pieces, shared by the page and its How to play: number buddies (each
 * as tall as its digit, so "going up" looks like stairs), Bruno the doorman,
 * the club door with its sign, the strips of who got in and who didn't, and a
 * card for the rule book. The rules themselves live in src/lib/rule.ts.
 */

/** Each digit's colour, 1 to 9. */
const TONES: readonly Tone[] = ['pink', 'sky', 'sun', 'mint', 'orange', 'lilac', 'lime', 'coral', 'violet']
const toneOf = (v: number) => PALETTE[TONES[v - 1]]
const INK = '#2a1f5c'

export type NumMood = 'idle' | 'hope' | 'cheer' | 'sad'

/** A digit with a face, arms and feet. `mini` keeps only the eyes and makes the digit bigger, for the strips. */
export function NumBuddy({ v, mood = 'idle', w = 50, i = 0, mini = false, still = false }: { v: number; mood?: NumMood; w?: number; i?: number; mini?: boolean; still?: boolean }) {
  const [face, side, ink] = toneOf(v), h = (mini ? 56 : 62) + v * (mini ? 4 : 5)
  const ln = { fill: 'none', stroke: ink, strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  return (
    <svg width={w} height={((h + 10) * w) / 64} viewBox={`0 -4 64 ${h + 10}`} className="block overflow-visible" aria-hidden="true">
      <ellipse cx="32" cy={h + 3} rx="22" ry="3" fill="#000" opacity=".22" />
      <motion.g style={{ transformOrigin: '50% 100%' }} animate={still || mood === 'sad' ? { rotate: 0 } : { rotate: [-3, 3, -3] }}
        transition={still || mood === 'sad' ? { duration: 0.2 } : { duration: 0.9 + i * 0.1, repeat: Infinity, ease: 'easeInOut' }}>
        <path d={mood === 'cheer' ? 'M9 30L-1 16M55 30L65 16' : mood === 'sad' ? 'M8 34L1 50M56 34L63 50' : 'M8 34L0 40M56 34L64 40'} {...ln} stroke={side} strokeWidth={6} />
        <ellipse cx="21" cy={h - 1} rx="8" ry="5" fill={side} /><ellipse cx="43" cy={h - 1} rx="8" ry="5" fill={side} />
        <rect x="6" y="4" width="52" height={h - 6} rx="19" fill={side} />
        <rect x="6" y="0" width="52" height={h - 6} rx="19" fill={face} />
        <ellipse cx="19" cy="8" rx="7" ry="3.5" fill="#fff" opacity=".45" transform="rotate(-18 19 8)" />
        {mood === 'cheer' ? <path d="M17 19q5-7 10 0M37 19q5-7 10 0" {...ln} /> : (
          <motion.g style={{ transformOrigin: '50% 50%' }} animate={still ? undefined : { scaleY: [1, 1, 0.1, 1] }}
            transition={{ duration: 0.25, times: [0, 0.4, 0.6, 1], repeat: Infinity, repeatDelay: 2.2 + i * 0.8 }}>
            {[22, 42].map(x => <g key={x}><circle cx={x} cy="18" r="6.5" fill="#fff" /><circle cx={x + (mood === 'hope' ? 2 : 0)} cy={mood === 'sad' ? 20.5 : mood === 'hope' ? 16.5 : 18.5} r="3.2" fill={INK} /></g>)}
          </motion.g>
        )}
        {!mini && <path d={mood === 'cheer' ? 'M26 25q6 8 12 0z' : mood === 'sad' ? 'M27 29q5-4 10 0' : 'M28 27q4 3 8 0'} {...ln} fill={mood === 'cheer' ? ink : 'none'} strokeWidth={2.5} />}
        <text x="32" y={h - (mini ? 10 : 11)} textAnchor="middle" fontFamily="Fredoka,sans-serif" fontWeight="700" fontSize={mini ? 34 : 27} fill={ink}>{v}</text>
      </motion.g>
    </svg>
  )
}

/** A trio as three small coloured tiles, for a line of text or a list. */
export function TrioTiles({ t }: { t: Trio }) {
  return (
    <span className="num inline-flex shrink-0 gap-0.5 align-middle font-display text-sm font-bold" role="img" aria-label={t.join('-')}>
      {t.map((v, i) => <span key={i} aria-hidden className="grid size-6 place-items-center rounded-lg" style={{ background: toneOf(v)[0], color: toneOf(v)[2], boxShadow: `0 2px 0 ${toneOf(v)[1]}` }}>{v}</span>)}
    </span>
  )
}

export type DoorMood = 'idle' | 'think' | 'yes' | 'no' | 'break'

/** Bruno the doorman. He lowers his shades to look, nods for a yes, shakes his head and holds up a hand for a no, and dozes on his break. */
function Bruno({ mood, size, still }: { mood: DoorMood; size: number; still: boolean }) {
  const ln = { fill: 'none', stroke: '#1b1240', strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  const calm = mood === 'idle' || mood === 'break'
  const move = still ? {} : mood === 'yes' ? { y: [0, 9, 0, 7, 0] } : mood === 'no' ? { x: [0, -9, 9, -7, 7, 0] } : mood === 'think' ? { rotate: [0, -5, 5, 0] } : { y: [0, -2, 0] }
  return (
    <svg width={size} height={size * 1.2} viewBox="0 0 120 144" className="block overflow-visible" role="img" aria-label="Bruno the doorman">
      <ellipse cx="60" cy="140" rx="42" ry="5" fill="#000" opacity=".3" />
      <path d="M10 138Q6 62 60 60Q114 62 110 138z" fill="#4a2fc4" /><path d="M10 133Q6 57 60 55Q114 57 110 133z" fill="#7b61ff" />
      <path d="M60 80V132" stroke="#4a2fc4" strokeWidth="3" /><circle cx="60" cy="102" r="3.5" fill="#ffc83d" /><circle cx="60" cy="119" r="3.5" fill="#ffc83d" />
      {mood === 'no' ? <path d="M104 88Q126 84 124 62" fill="none" stroke="#7b61ff" strokeWidth="15" strokeLinecap="round" /> : <path d="M102 90Q118 104 92 112" fill="none" stroke="#4a2fc4" strokeWidth="14" strokeLinecap="round" />}
      <path d="M18 90Q2 104 28 112" fill="none" stroke="#4a2fc4" strokeWidth="14" strokeLinecap="round" />
      {mood === 'no' && <circle cx="124" cy="56" r="10" fill="#ffd7b0" />}
      <motion.g key={mood} animate={move} style={{ transformOrigin: '50% 100%' }}
        transition={calm ? { duration: 2.2, repeat: Infinity, ease: 'easeInOut' } : { duration: mood === 'think' ? 0.4 : 0.5 }}>
        <circle cx="60" cy="42" r="33" fill="#e0a878" /><circle cx="60" cy="39" r="33" fill="#ffd7b0" />
        <circle cx="27" cy="42" r="6" fill="#ffd7b0" /><circle cx="93" cy="42" r="6" fill="#ffd7b0" />
        {mood === 'break' ? <path d="M40 38q7 5 14 0M66 38q7 5 14 0" {...ln} /> : (
          <motion.g initial={false} animate={{ y: mood === 'think' ? 7 : 0 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}>
            <path d="M33 32h54" stroke="#1b1240" strokeWidth="4" /><rect x="35" y="30" width="22" height="15" rx="7" fill="#1b1240" /><rect x="63" y="30" width="22" height="15" rx="7" fill="#1b1240" />
            <path d="M40 35l5 5M68 35l5 5" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" opacity=".7" />
          </motion.g>
        )}
        <path d={mood === 'yes' ? 'M46 53q14 14 28 0z' : mood === 'no' ? 'M48 60q12-8 24 0' : mood === 'break' ? 'M55 58h10' : 'M50 56q10 4 20 0'} {...ln} fill={mood === 'yes' ? '#1b1240' : 'none'} />
        {/* on his break the cap is on Pi */}
        {mood !== 'break' && <><path d="M30 20Q34 0 60 0Q86 0 90 20z" fill="#d64545" /><path d="M28 21h64" stroke="#a82f2f" strokeWidth="7" strokeLinecap="round" /><path d="M60 5l2.4 5 5.6.6-4.2 3.8 1.2 5.6-5-2.9-5 2.9 1.2-5.6-4.2-3.8 5.6-.6z" fill="#ffc83d" /></>}
      </motion.g>
      <path d="M60 77L44 69v16zM60 77l16-8v16z" fill="#ff6b6b" stroke="#d64545" strokeWidth="2" strokeLinejoin="round" />
      {mood === 'break' && !still && [0, 1].map(k => (
        <motion.text key={k} x={20 - k * 12} y={12} fontFamily="Fredoka,sans-serif" fontWeight="700" fontSize={20 + k * 8} fill="#c9b8ff"
          animate={{ y: [0, -16], opacity: [0, 1, 0] }} transition={{ duration: 1.8, repeat: Infinity, delay: k * 0.7 }}>z</motion.text>
      ))}
    </svg>
  )
}

/** Bruno's cap, on Pi while you hold the door. */
const CAP = <g transform="translate(20 -8)"><path d="M4 22Q6 2 32 2Q58 2 60 22z" fill="#d64545" /><path d="M2 23h60" stroke="#a82f2f" strokeWidth="6" strokeLinecap="round" /><circle cx="32" cy="12" r="4.5" fill="#ffc83d" /></g>

/** Three buddies side by side; tap one to choose which digit the next key changes. */
function Trio3({ t, sel, onSel, mood, still }: { t: Trio; sel: number | null; onSel?: (i: number) => void; mood: NumMood; still: boolean }) {
  return (
    <div className="flex items-end gap-1">
      {t.map((v, i) => (
        <motion.button key={i} type="button" disabled={!onSel} onClick={() => onSel?.(i)} aria-label={`Number ${i + 1}: ${v}`} aria-pressed={sel === i}
          initial={false} animate={{ y: sel === i ? -7 : 0 }} whileTap={onSel ? { scale: 0.92 } : undefined} transition={{ type: 'spring', stiffness: 520, damping: 22 }} className="relative">
          <motion.span key={v} className="block" initial={still ? false : { scaleY: 0.6, scaleX: 1.2 }} animate={{ scaleY: 1, scaleX: 1 }}
            transition={{ type: 'spring', stiffness: 560, damping: 14 }} style={{ transformOrigin: '50% 100%' }}>
            <NumBuddy v={v} i={i} mood={mood} still={still} />
          </motion.span>
          {sel === i && <span className="absolute -bottom-2.5 left-1/2 size-2.5 -translate-x-1/2 rounded-full bg-sun" />}
        </motion.button>
      ))}
    </div>
  )
}

/** A trio on its way: with the doorman (ask), then walking in or away (go). */
export type Fly = { id: number; t: Trio; ok: boolean; stage: 'ask' | 'go'; label?: string }

/** What the door shows at one moment. */
export type DoorView = {
  trio: Trio
  /** Which digit is picked, or null when they can't be changed. */
  sel: number | null
  fly: Fly | null
  bruno: DoorMood
  /** The rule's name once it's out; until then the sign says ???. */
  sign: string | null
  /** You're on the door: Bruno dozes and Pi wears his cap. */
  proving: boolean
  /** The rule is proved: the door stays open and the lights go wild. */
  party?: boolean
  /** Trios still waiting behind the one at the rope. */
  waiting?: number
  /** Bumps each time a new trio should hop up. */
  n?: number
}

/** The door is drawn this many pixels wide and scaled to fit. */
const W = 358, H = 292
const BEAMS = ['#6fd3ff88', '#b8f28c88', '#ffffff77']

/** The club door at night: the queue on the red carpet, the doorman at the rope and the party behind the door. */
export function Door({ v, size, onSel, still = false }: { v: DoorView; size: number; onSel?: (i: number) => void; still?: boolean }) {
  const { fly, proving, party = false, n = 0, waiting = 0 } = v
  const open = party || (fly?.stage === 'go' && fly.ok), k = size / W
  return (
    <div className="relative mx-auto overflow-hidden rounded-3xl" style={{ width: size, height: H * k, boxShadow: '0 5px 0 #0c0920' }}>
      <div className="absolute left-0 top-0 origin-top-left overflow-hidden" style={{ width: W, height: H, transform: `scale(${k})`, background: 'linear-gradient(#2b1f66, #1d1450)' }}>
        <div className="absolute inset-0" style={{ backgroundImage: 'repeating-linear-gradient(0deg, transparent 0 16px, rgba(255,255,255,.05) 16px 18px), repeating-linear-gradient(90deg, transparent 0 34px, rgba(255,255,255,.05) 34px 36px)' }} />

        {/* the neon sign */}
        <div className="absolute inset-x-0 top-3 flex justify-center" style={{ perspective: 600 }}>
          <motion.div key={v.sign ?? '?'} initial={still ? false : { rotateX: 90 }} animate={{ rotateX: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}
            className="rounded-2xl border-[3px] px-4 py-1 text-center font-display font-bold leading-tight"
            style={{ borderColor: v.sign ? '#ffc83d' : '#ff8fb8', color: v.sign ? '#ffc83d' : '#ff8fb8', background: '#150e3c', boxShadow: `0 0 18px ${v.sign ? '#ffc83d88' : '#ff8fb866'}` }}>
            {v.sign ?? <>Only <motion.span className="inline-block text-xl" animate={still ? undefined : { opacity: [1, 0.55, 1], scale: [1, 1.12, 1] }} transition={{ duration: 1.4, repeat: Infinity }}>???</motion.span> get in</>}
          </motion.div>
        </div>
        <div className="absolute inset-x-0 bottom-0 h-11" style={{ background: '#150e3c' }} />
        <div className="absolute bottom-3 left-0 h-6 w-[68%] rounded-r-xl" style={{ background: '#d64545', boxShadow: 'inset 0 4px 0 #ff6b6b' }} />
        {/* light spilling onto the street */}
        <motion.div className="absolute bottom-0 right-0 h-24 w-64" initial={false} animate={{ opacity: open ? 0.55 : 0 }} transition={{ duration: 0.25 }}
          style={{ background: 'linear-gradient(270deg, #ffc83d, rgba(255,200,61,0))', clipPath: 'polygon(100% 40%, 70% 40%, 0 100%, 100% 100%)' }} />

        {/* the door, with the party behind it */}
        <div className="absolute bottom-9 right-3 h-[172px] w-[92px] rounded-t-[46px] p-[6px]" style={{ background: '#ffc83d' }}>
          <div className="relative h-full w-full overflow-hidden rounded-t-[40px]" style={{ background: 'linear-gradient(#ff8fb8, #ffc83d)', perspective: 500 }}>
            {BEAMS.map((c, i) => (
              <motion.span key={c} className="absolute -top-4 left-1/2 h-56 w-6 origin-top" style={{ background: c }}
                animate={open && !still ? { rotate: [-35 + i * 30, 25 + i * 12, -35 + i * 30] } : { rotate: i * 24 - 24 }} transition={open && !still ? { duration: 0.9, repeat: Infinity } : { duration: 0.2 }} />
            ))}
            <div className="absolute inset-x-0 bottom-0 flex items-end justify-center">
              {[3, 7, 5].map((d, i) => (
                <motion.span key={d} animate={open && !still ? { y: [0, -9, 0] } : { y: 0 }} transition={open && !still ? { duration: 0.42, repeat: Infinity, delay: i * 0.12 } : { duration: 0.2 }}>
                  <NumBuddy v={d} mood="cheer" w={24} still={still || !open} i={i} />
                </motion.span>
              ))}
            </div>
            <motion.div className="absolute inset-0 origin-right rounded-t-[40px]" initial={false} animate={{ rotateY: open ? 105 : 0 }} transition={{ type: 'spring', stiffness: 210, damping: 18 }}
              style={{ background: '#22c493', boxShadow: 'inset 0 0 0 5px #138a66' }}>
              <span className="absolute left-3 top-1/2 size-3.5 rounded-full bg-sun" />
              <span className="absolute left-1/2 top-8 grid size-9 -translate-x-1/2 place-items-center rounded-full" style={{ background: '#138a66' }}><span className="size-5 rounded-full" style={{ background: 'linear-gradient(#ff8fb8,#ffc83d)' }} /></span>
            </motion.div>
          </div>
        </div>

        {/* Bruno at the rope, or dozing by the wall while you hold the door */}
        <motion.div className="absolute bottom-7" style={{ transformOrigin: '50% 100%' }} initial={false}
          animate={{ right: proving ? -34 : 88, scale: proving ? 0.5 : 0.84 }} transition={{ type: 'spring', stiffness: 160, damping: 20 }}>
          <Bruno mood={proving ? 'break' : v.bruno} size={104} still={still} />
        </motion.div>
        <AnimatePresence>
          {proving && (
            <motion.div key="pi" className="absolute bottom-7 right-[96px]" initial={still ? false : { y: -120, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -80, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 15 }}>
              <Mascot mood={fly ? 'correct' : 'focus'} rest="focus" size={74} wear={CAP} />
            </motion.div>
          )}
        </AnimatePresence>
        <motion.div className="absolute bottom-8 h-1.5 w-11 origin-right rounded-full bg-sun" style={{ left: 178 }} initial={false} animate={{ rotate: open ? 72 : 0 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }} />

        {/* who's still in the queue */}
        <div className="absolute left-3 top-[66px] flex gap-1">
          {Array.from({ length: waiting }, (_, i) => <motion.span key={i} layout className="size-2.5 rounded-full bg-lilac" />)}
        </div>

        {/* the trio at the rope, or the one being answered */}
        {!party && !fly && (
          <motion.div key={`t${n}`} className="absolute bottom-6 left-3" initial={still ? false : { x: -190 }} animate={still ? { x: 0 } : { x: 0, y: [0, -12, 0, -7, 0] }}
            transition={{ x: { type: 'spring', stiffness: 240, damping: 24 }, y: { duration: 0.45 } }}>
            <Trio3 t={v.trio} sel={v.sel} onSel={onSel} mood="hope" still={still} />
          </motion.div>
        )}
        {fly && (
          <motion.div key={`f${fly.id}`} className="absolute bottom-6 left-3" style={{ transformOrigin: '50% 100%' }} initial={false}
            animate={fly.stage === 'ask' || still ? { x: 0 }
              : fly.ok ? { x: [0, 90, 205], y: [0, -26, -6], scale: [1, 0.85, 0.35], opacity: [1, 1, 0] }
              : { x: [0, 14, -60, -230], y: [0, 0, -4, 0], opacity: [1, 1, 1, 0] }}
            transition={{ duration: fly.ok ? 0.7 : 0.85, ease: 'easeInOut' }}>
            <Trio3 t={fly.t} sel={null} mood={fly.stage === 'ask' ? 'hope' : fly.ok ? 'cheer' : 'sad'} still={still} />
          </motion.div>
        )}

        {/* the verdict, and music when the door opens */}
        <AnimatePresence>
          {fly?.stage === 'go' && (
            <motion.div key={fly.id} className="absolute inset-x-0 top-[66px] z-10 flex justify-center" initial={{ scale: 0, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0.4, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 560, damping: 18 }}>
              <span className="flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-1.5 font-display text-lg font-bold" style={{ background: PALETTE[fly.ok ? 'mint' : 'coral'][0], color: PALETTE[fly.ok ? 'mint' : 'coral'][2] }}>
                <Icon name={fly.ok ? 'check' : 'x'} size={18} weight={4} />{fly.label ?? (fly.ok ? 'Come in!' : 'Not tonight')}
              </span>
            </motion.div>
          )}
        </AnimatePresence>
        {open && !still && ['♪', '♫', '♪'].map((note, i) => (
          <motion.span key={`${fly?.id ?? 'p'}-${i}`} className="pointer-events-none absolute bottom-40 right-24 font-display text-2xl font-bold" style={{ color: ['#ffc83d', '#6fd3ff', '#ff8fb8'][i] }}
            initial={{ opacity: 0, x: 0, y: 0 }} animate={{ opacity: [0, 1, 0], x: -20 - i * 26, y: -30 - i * 12, rotate: [0, -20, 15] }} transition={{ duration: 0.9, delay: i * 0.14, repeat: party ? Infinity : 0 }}>{note}</motion.span>
        ))}
        {party && (
          <motion.div className="absolute bottom-6 left-3 flex items-end" initial={still ? false : { y: 120 }} animate={{ y: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 14 }}>
            {([4, 9, 2] as const).map((d, i) => (
              <motion.span key={d} animate={still ? undefined : { y: [0, -26, 0], rotate: [0, i % 2 ? 9 : -9, 0] }} transition={{ duration: 0.55, repeat: Infinity, delay: i * 0.12 }}><NumBuddy v={d} mood="cheer" i={i} still={still} /></motion.span>
            ))}
          </motion.div>
        )}
        {party && !still && <span className="absolute left-1/2 top-24"><Burst color="#ffc83d" r={130} n={16} /></span>}
      </div>
    </div>
  )
}

/** Who got in (a dance floor) or who was turned away (the street), newest first. */
export function Strip({ ok, trios, still = false, children }: { ok: boolean; trios: readonly Trio[]; still?: boolean; children?: ReactNode }) {
  return (
    <div className="rounded-2xl px-2.5 pb-2 pt-1.5" style={{ background: `color-mix(in srgb, ${PALETTE[ok ? 'mint' : 'coral'][0]} 22%, var(--color-card))` }}>
      <div className="mb-1 flex items-center gap-1 font-display text-sm font-bold text-ink"><Icon name={ok ? 'check' : 'x'} size={16} weight={3.5} />{ok ? 'Got in' : 'Turned away'}{children}</div>
      <div className="flex min-h-9 flex-wrap items-end gap-x-3 gap-y-1.5">
        <AnimatePresence initial={false}>
          {[...trios].reverse().map(t => (
            <motion.span key={t.join('')} layout={!still} role="img" aria-label={t.join('-')} className="flex items-end" initial={still ? false : { scale: 0, y: ok ? -20 : 0, x: ok ? 0 : -30 }} animate={{ scale: 1, y: 0, x: 0 }}
              transition={{ type: 'spring', stiffness: 480, damping: 18 }}>
              {t.map((d, i) => <NumBuddy key={i} v={d} i={i} mini w={24} mood={ok ? 'idle' : 'sad'} still={still} />)}
            </motion.span>
          ))}
        </AnimatePresence>
      </div>
    </div>
  )
}

/** The digit keys, 1 to 9, each in its buddy's colour. */
export function DigitKeys({ onKey, aim }: { onKey?: (v: number) => void; aim?: (v: number) => Ref<HTMLButtonElement> }) {
  return (
    <div className="grid grid-cols-9 gap-1">
      {TONES.map((t, i) => (
        <motion.button key={t} ref={aim?.(i + 1)} type="button" onClick={() => onKey?.(i + 1)} whileTap={{ y: 4, scale: 0.94 }} transition={{ type: 'spring', stiffness: 700, damping: 30 }}
          className="num grid h-12 place-items-center rounded-xl font-display text-xl font-bold" style={{ background: PALETTE[t][0], color: PALETTE[t][2], boxShadow: `0 4px 0 ${PALETTE[t][1]}` }}>{i + 1}</motion.button>
      ))}
    </div>
  )
}

/** One rule in the rule book, with a trio that fits it. It flips over once it's crossed off. */
export function RuleCard({ name, eg, k, out, onClick, still = false }: { name: string; eg: Trio; k: number; out: boolean; onClick?: () => void; still?: boolean }) {
  const [face, side, ink] = PALETTE[TONES[k % 7]]
  const flip = still ? { duration: 0 } : { type: 'spring' as const, stiffness: 260, damping: 20, delay: onClick ? 0 : (k % 9) * 0.05 }
  return (
    <motion.button type="button" onClick={onClick} disabled={!onClick} aria-pressed={out} aria-label={`${name}, like ${eg.join('-')}${out ? ', crossed off' : ''}`}
      whileTap={onClick ? { scale: 0.95 } : undefined} className="relative min-h-16 w-full rounded-2xl" style={{ perspective: 500 }}>
      <motion.span className="absolute inset-0 flex flex-col justify-center rounded-2xl px-2.5 text-left leading-tight" initial={false} animate={{ rotateY: out ? 180 : 0 }} transition={flip}
        style={{ background: face, color: ink, boxShadow: `0 4px 0 ${side}`, backfaceVisibility: 'hidden' }}>
        <span className="font-display text-sm font-bold">{name}</span>
        <span className="num mt-0.5 text-xs font-bold opacity-75">like {eg.join('-')}</span>
      </motion.span>
      <motion.span className="absolute inset-0 grid place-items-center rounded-2xl border-2 border-dashed border-line bg-soft px-2 text-center text-xs font-bold leading-tight text-muted" initial={false}
        animate={{ rotateY: out ? 0 : -180 }} transition={flip} style={{ backfaceVisibility: 'hidden' }}><span className="line-through">{name}</span></motion.span>
    </motion.button>
  )
}
