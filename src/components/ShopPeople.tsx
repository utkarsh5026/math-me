import { motion } from 'motion/react'
import { PALETTE, type Tone } from './ui'
import { Buddy, type BuddyMood } from './CompassPieces'
import type { Kind } from '../lib/shopkeeper'

/**
 * Shopkeeper's customers: Pip the kid (a propeller cap that spins faster as
 * the wish fills up), Bea the bus rider (a driver's cap and a scarf), Mr Fuss
 * (top hat, moustache and a monocle that pops out at a 5), and the plain
 * customers, who are Compass's round buddies.
 */

export type ShopMood = 'hello' | 'idle' | 'yum' | 'no' | 'shudder' | 'cheer' | 'worried' | 'gone'

type Regular = Exclude<Kind, 'plain'>
export const REGULAR_TONE: Record<Regular, Tone> = { kid: 'orange', rider: 'sky', fuss: 'lilac' }

const BUDDY_MOOD: Record<ShopMood, BuddyMood> = { hello: 'hello', idle: 'idle', yum: 'wow', no: 'worried', shudder: 'worried', cheer: 'cheer', worried: 'worried', gone: 'worried' }

/** How the whole body moves when something happens. */
const MOVE: Partial<Record<ShopMood, { x?: number[]; y?: number[]; rotate?: number[]; scaleX?: number[]; scaleY?: number[] }>> = {
  hello: { rotate: [0, -9, 8, -4, 0] },
  yum: { y: [0, 3, -12, 0], scaleY: [1, 0.9, 1.08, 1], scaleX: [1, 1.07, 0.95, 1] },
  no: { x: [0, -10, 10, -8, 8, 0], rotate: [0, -6, 6, -4, 4, 0] },
  shudder: { x: [0, -5, 5, -5, 5, -3, 3, 0], scaleX: [1, 0.88, 0.92, 1], y: [0, 6, 0] },
  cheer: { y: [0, 4, -26, 0, -13, 0], scaleY: [1, 0.84, 1.12, 0.9, 1.05, 1], scaleX: [1, 1.12, 0.93, 1.08, 0.97, 1] },
}

/** What each one does while they wait: Pip can't stand still, Bea nods along, Mr Fuss breathes in through his nose. */
const WAIT: Record<Kind, { x?: number[]; y?: number[]; rotate?: number[]; scaleY?: number[]; duration: number }> = {
  kid: { rotate: [-4, 4, -4], y: [0, -4, 0, -4, 0], duration: 1.3 },
  rider: { y: [0, -3, 0], rotate: [0, 2.5, 0], duration: 1.8 },
  fuss: { scaleY: [1, 1.035, 1], rotate: [-1.5, 1, -1.5], duration: 3 },
  plain: { rotate: [0, 0, 0], duration: 2 },
}

/**
 * One customer. `beat` replays the reaction when the same mood comes twice;
 * `fill` (0 to 1) is how much of the change or wish is there; `gaze` (-1 to
 * 1) is where the last coin landed.
 */
export function Person({ kind, id, size, mood, beat = 0, fill = 0, gaze = 0, still = false }: {
  kind: Kind; id: number; size: number; mood: ShopMood; beat?: number; fill?: number; gaze?: number; still?: boolean
}) {
  const { duration, ...wait } = WAIT[kind]
  const antsy = mood === 'worried'
  return (
    <motion.div style={{ transformOrigin: '50% 95%' }} animate={still ? undefined : mood === 'idle' || antsy ? wait : { x: 0, y: 0, rotate: 0, scaleY: 1 }}
      transition={mood === 'idle' || antsy ? { duration: antsy ? 0.45 : duration, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.15 }}>
      <motion.div key={`${mood}${beat}`} style={{ transformOrigin: '50% 95%' }} animate={still ? undefined : MOVE[mood]} transition={{ duration: mood === 'cheer' ? 0.85 : 0.42 }}>
        {kind === 'plain'
          ? <Buddy i={id} size={size} mood={BUDDY_MOOD[mood]} gaze={{ x: gaze, y: 1 }} still={still} />
          : <Face kind={kind} size={size} mood={mood} fill={fill} gaze={gaze} still={still} />}
      </motion.div>
    </motion.div>
  )
}

/** A regular's round body, hat and face. */
export function Face({ kind, size, mood, fill = 0, gaze = 0, still = false }: { kind: Regular; size: number; mood: ShopMood; fill?: number; gaze?: number; still?: boolean }) {
  const [face, side, ink] = PALETTE[REGULAR_TONE[kind]]
  const ln = { fill: 'none', stroke: ink, strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  const shut = mood === 'shudder', smile = mood === 'cheer' || mood === 'hello', sad = mood === 'worried' || mood === 'gone'
  const down = mood === 'yum' || mood === 'idle' ? 4 : mood === 'gone' ? 5 : 0
  const r = mood === 'yum' ? 12 : mood === 'worried' ? 11 : 10
  const spin = mood === 'cheer' ? 0.14 : 1.6 - fill * 1.3
  const move = (a: { scaleX?: number[]; scaleY?: number[]; x?: number | number[]; y?: number | number[]; rotate?: number | number[] }) => (still ? undefined : a)
  return (
    <svg viewBox="-6 -22 112 124" width={size} height={size * (124 / 112)} className="overflow-visible" aria-hidden="true">
      <ellipse cx="50" cy="96" rx="28" ry="5" fill="#000" opacity=".22" />
      {kind === 'rider' && (
        <>
          <motion.path d="M72 84l22 4l-3 9l-22 -5z" fill={PALETTE.coral[0]} stroke={PALETTE.coral[1]} strokeWidth="2" strokeLinejoin="round" style={{ transformOrigin: '72px 88px' }}
            animate={move({ rotate: [0, -14, 4, 0] })} transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }} />
          <path d="M20 78q30 16 60 0l3 9q-33 17 -66 0z" fill={PALETTE.coral[0]} stroke={PALETTE.coral[1]} strokeWidth="2" />
        </>
      )}
      <circle cx="50" cy="56" r="39" fill={side} />
      <circle cx="50" cy="52" r="39" fill={face} />
      <ellipse cx="33" cy="31" rx="11" ry="6" fill="#fff" opacity=".45" transform="rotate(-28 33 31)" />

      {/* hats */}
      {kind === 'kid' && (
        <g>
          <path d="M17 31Q18 -1 50 -1Q82 -1 83 31Q50 20 17 31z" fill={PALETTE.sky[0]} />
          <path d="M43 -0.5Q50 -1.5 57 -0.5Q63 11 62 24Q50 21.5 38 24Q37 11 43 -0.5z" fill={PALETTE.sun[0]} />
          <path d="M17 31Q50 20 83 31" fill="none" stroke={PALETTE.sky[1]} strokeWidth="3.5" strokeLinecap="round" />
          <path d="M50 -1V-11" stroke={PALETTE.coral[1]} strokeWidth="3.5" strokeLinecap="round" />
          <motion.g key={spin.toFixed(1)} style={{ transformOrigin: '50px -12px' }} animate={move({ scaleX: [1, -1, 1] })} transition={{ duration: spin, repeat: Infinity, ease: 'linear' }}>
            <ellipse cx="35" cy="-12" rx="15" ry="4.5" fill={PALETTE.coral[0]} /><ellipse cx="65" cy="-12" rx="15" ry="4.5" fill={PALETTE.mint[0]} />
          </motion.g>
          <circle cx="50" cy="-12" r="4" fill={PALETTE.sun[0]} />
        </g>
      )}
      {kind === 'rider' && (
        <g>
          <path d="M15 29Q15 1 52 1Q87 2 86 29Q50 19 15 29z" fill={PALETTE.violet[0]} />
          <path d="M14 30Q50 18 87 30Q99 33 95 38Q55 25 14 30z" fill={PALETTE.violet[1]} />
          <circle cx="50" cy="13" r="6.5" fill={PALETTE.sun[0]} /><path d="M46.5 11h7v4.5h-7z" fill={PALETTE.sun[2]} />
        </g>
      )}
      {kind === 'fuss' && (
        <motion.g style={{ transformOrigin: '80px 24px' }} animate={move(mood === 'cheer' ? { rotate: [0, 30, 30, 0], y: [0, -10, -10, 0] } : shut ? { rotate: 0, y: [0, -12, 0] } : { rotate: 0, y: 0 })} transition={{ duration: shut ? 0.35 : 0.9 }}>
          <path d="M28 21V-13Q50 -19 72 -13V21z" fill="#4b3a86" /><path d="M28 10h44v8H28z" fill={PALETTE.pink[0]} />
          <path d="M14 23Q50 11 86 23Q50 31 14 23z" fill="#3a2c6e" />
        </motion.g>
      )}

      {/* cheeks and freckles */}
      {(smile || mood === 'yum') && <><ellipse cx="23" cy="64" rx="7" ry="4.5" fill="#ff6b8b" opacity=".5" /><ellipse cx="77" cy="64" rx="7" ry="4.5" fill="#ff6b8b" opacity=".5" /></>}
      {mood === 'no' && kind === 'kid' && <><circle cx="23" cy="68" r="9" fill="#ff6b8b" opacity=".45" /><circle cx="77" cy="68" r="9" fill="#ff6b8b" opacity=".45" /></>}
      {kind === 'kid' && [22, 28, 72, 78].map((x, k) => <circle key={x} cx={x} cy={k % 2 ? 61 : 58} r="1.5" fill={side} />)}

      {/* eyes: arcs when happy, squeezed shut at a shudder, otherwise watching the coins */}
      {smile ? <path d="M27 50q8 -11 17 0M56 50q8 -11 17 0" {...ln} />
        : shut ? <path d="M28 43l14 6l-14 6M72 43l-14 6l14 6" {...ln} />
        : (
          <motion.g style={{ transformOrigin: '50px 48px' }} animate={move({ scaleY: [1, 1, 0.1, 1] })} transition={{ duration: 0.25, times: [0, 0.4, 0.6, 1], repeat: Infinity, repeatDelay: 2.7 }}>
            {[36, 64].map(x => (
              <g key={x}>
                <circle cx={x} cy="48" r={r} fill="#fff" />
                <g style={{ transform: `translate(${gaze * 4}px, ${down}px)`, transition: 'transform 160ms ease-out' }}>
                  <circle cx={x} cy="48" r={mood === 'yum' ? 7 : 5.5} fill={ink} />
                  <circle cx={x + 2} cy="46" r="2.2" fill="#fff" />{mood === 'yum' && <circle cx={x - 2.5} cy="50.5" r="1.2" fill="#fff" />}
                </g>
              </g>
            ))}
          </motion.g>
        )}
      {mood === 'no' && <path d="M25 33l17 6M75 33l-17 6" {...ln} />}
      {sad && <path d="M25 37l15 -5M75 37l-15 -5" {...ln} />}
      {kind === 'fuss' && mood === 'idle' && <path d="M27 36q8 -4 16 0M57 31q8 -5 16 0" {...ln} />}
      {/* a bead of sweat as patience runs out */}
      {mood === 'worried' && !still && (
        <motion.path d="M86 30q6 9 0 12q-6 -3 0 -12z" fill="#7fd6ff" initial={{ y: 0, opacity: 0 }} animate={{ y: 18, opacity: [0, 1, 0] }} transition={{ duration: 0.9, repeat: Infinity }} />
      )}

      {/* the monocle, which pops out at a 5 */}
      {kind === 'fuss' && (
        <motion.g style={{ transformOrigin: '64px 48px' }} animate={move(shut ? { y: [0, -18, 30], x: [0, 10, 16], rotate: [0, 60, 110] } : { y: 0, x: 0, rotate: 0 })} transition={{ duration: 0.45 }}>
          <circle cx="64" cy="48" r="14" fill="#fff" fillOpacity={shut ? 0.5 : 0.12} stroke={PALETTE.sun[1]} strokeWidth="3" />
          <path d="M77 53q9 12 5 25" fill="none" stroke={PALETTE.sun[1]} strokeWidth="1.8" />
        </motion.g>
      )}

      {/* mouths */}
      {mood === 'cheer' ? <><path d="M35 65h30q-2 17 -15 17t-15 -17z" fill={ink} /><path d="M41 77q9 -6 18 0q-3 5 -9 5t-9 -5z" fill="#ff6b8b" /></>
        : mood === 'yum' ? <><path d="M40 65h20q-1 11 -10 11t-10 -11z" fill={ink} />{kind === 'kid' && <path d="M46 65h8v4.5h-8z" fill="#fff" />}</>
        : mood === 'hello' ? <><path d="M38 65q12 12 24 0" {...ln} />{kind === 'kid' && <path d="M46 70h8v5h-8z" fill="#fff" />}</>
        : mood === 'no' ? <path d="M41 73q9 -8 18 0" {...ln} />
        : shut ? <path d="M36 72q4 -6 8 0t8 0t8 0t5 -2" {...ln} />
        : sad ? <ellipse cx="50" cy="72" rx="5.5" ry="4.5" fill={ink} />
        : <path d="M43 69q7 5 14 0" {...ln} />}
      {kind === 'fuss' && (
        <>
          <motion.path d={smile ? 'M50 62q-9 -6 -17 0q-8 3 -11 -5q0 15 14 13q9 -1 14 -6q5 5 14 6q14 2 14 -13q-3 8 -11 5q-8 -6 -17 0z' : 'M50 62q-8 -6 -16 0q-6 6 -13 5q5 9 15 5q9 -2 14 -7q5 5 14 7q10 4 15 -5q-7 1 -13 -5q-8 -6 -16 0z'} fill="#4b3a86"
            style={{ transformOrigin: '50px 64px' }} animate={move(mood === 'yum' || mood === 'no' ? { rotate: [0, -8, 8, -5, 0] } : { rotate: 0 })} transition={{ duration: 0.4 }} />
          <path d="M50 92l-15 -8v16zM50 92l15 -8v16z" fill={PALETTE.pink[0]} stroke={PALETTE.pink[1]} strokeWidth="2" strokeLinejoin="round" /><circle cx="50" cy="92" r="4" fill={PALETTE.pink[1]} />
        </>
      )}
    </svg>
  )
}

/** Bea's bus: it pulls in, she hops on, and it drives away with her at the window. */
export function Bus() {
  return (
    <motion.div className="pointer-events-none absolute bottom-3 left-1/2 z-30 w-[236px]" style={{ marginLeft: -118 }} initial={{ x: 420, rotate: 0 }}
      animate={{ x: [420, 0, 0, -430], rotate: [0, -2, 0, 2] }} transition={{ duration: 2.1, delay: 0.35, times: [0, 0.32, 0.62, 1], ease: ['easeOut', 'linear', 'easeIn'] }} aria-hidden="true">
      <motion.div animate={{ y: [0, -3, 0] }} transition={{ duration: 0.22, repeat: Infinity }}>
        <svg viewBox="0 0 150 80" className="block w-full overflow-visible">
          <rect x="4" y="8" width="142" height="56" rx="13" fill={PALETTE.sun[1]} /><rect x="4" y="3" width="142" height="56" rx="13" fill={PALETTE.sun[0]} />
          <rect x="4" y="38" width="142" height="5" fill="#fff" opacity=".7" />
          {[14, 82, 114].map(x => <rect key={x} x={x} y="11" width="24" height="21" rx="5" fill={PALETTE.sky[0]} />)}
          <rect x="44" y="9" width="32" height="26" rx="6" fill="#d9f3ff" stroke={PALETTE.sun[1]} strokeWidth="2" />
          <circle cx="9" cy="48" r="4" fill="#fff7d1" />
          {[36, 112].map(x => (
            <g key={x}><circle cx={x} cy="64" r="12" fill="#2a1f5c" />
              <motion.g style={{ transformOrigin: `${x}px 64px` }} animate={{ rotate: -360 }} transition={{ duration: 0.5, repeat: Infinity, ease: 'linear' }}><circle cx={x} cy="64" r="5.5" fill="#fff" /><path d={`M${x} 59v10M${x - 5} 64h10`} stroke="#2a1f5c" strokeWidth="1.8" /></motion.g></g>
          ))}
        </svg>
        <motion.div className="absolute left-[29%] top-[4%]" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.45, duration: 0.18 }}><Face kind="rider" size={49} mood="cheer" /></motion.div>
      </motion.div>
      {[0, 1, 2].map(k => (
        <motion.span key={k} className="absolute -right-2 bottom-5 size-5 rounded-full bg-white/80" initial={{ opacity: 0, scale: 0.4, x: 0 }} animate={{ opacity: [0, 0.9, 0], scale: 1.7, x: 46, y: -16 - k * 6 }} transition={{ duration: 0.6, delay: 1.5 + k * 0.14 }} />
      ))}
    </motion.div>
  )
}
