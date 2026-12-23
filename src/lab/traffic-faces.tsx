import { useId, type CSSProperties } from 'react'

/**
 * PROTOTYPE (hook traffic-4): the faces of Traffic's vehicles.
 *
 * A feeling is a set of numbers (how wide the eyes are, how far the lids come
 * down, where the brows sit, the shape of the mouth), so a face glides from
 * one feeling to the next instead of swapping pictures. Four styles draw the
 * same feelings:
 *  - Cast: every vehicle is its own character (a grumpy cabbie with a
 *    moustache, a one-eyed baby, a bus in glasses...).
 *  - Movie: huge eyes that fill the windscreen, with lids and coloured irises.
 *  - Cute: small shiny eyes set wide apart, and pink cheeks.
 *  - Googly: stick-on eyes whose pupils swing about, over a big mouth.
 */

export const STYLES = ['Cast', 'Movie', 'Cute', 'Googly'] as const
export type FaceStyle = (typeof STYLES)[number]

export const MOODS = ['calm', 'curious', 'held', 'brace', 'ouch', 'stuck', 'worried', 'wink', 'wow', 'cool', 'cheer', 'sleepy', 'doze'] as const
export type Mood = (typeof MOODS)[number]

interface Feel {
  /** Which eyes show: open, two happy arcs, closed in sleep, screwed shut, stars, or one of each for a wink. */
  eyes: 'open' | 'arc' | 'nap' | 'shut' | 'star' | 'wink'
  /** Eye size, and pupil size. */
  size: number; pupil: number
  /** How far the lid is down, 0 to 1, and its slant (inner end down is cross, up is worried). */
  lid: number; slant: number
  /** Brow height (more negative is higher) and slant. */
  brow: number; tilt: number
  /** Mouth: half its width, its corners' height, and how far its top and bottom lips bend down. */
  mouth: readonly [number, number, number, number]
  tongue?: boolean; teeth?: boolean; round?: boolean
  /** Colour in the cheeks, 0 to 1. */
  blush: number
}

const FEEL: Record<Mood, Feel> = {
  calm: { eyes: 'open', size: 1, pupil: 1, lid: 0.1, slant: 0, brow: -21, tilt: 0, mouth: [8, 0, 7, 8], blush: 0.25 },
  curious: { eyes: 'open', size: 1.08, pupil: 1.05, lid: 0, slant: 0, brow: -25, tilt: -5, mouth: [5, 1, 2, 5], blush: 0.25 },
  held: { eyes: 'open', size: 1.14, pupil: 1.15, lid: 0, slant: 0, brow: -27, tilt: -8, mouth: [11, -3, 1, 24], tongue: true, blush: 0.8 },
  brace: { eyes: 'open', size: 1.2, pupil: 0.55, lid: 0, slant: 0, brow: -26, tilt: -20, mouth: [10, 2, -6, 11], teeth: true, round: true, blush: 0 },
  ouch: { eyes: 'shut', size: 1, pupil: 1, lid: 0, slant: 0, brow: -19, tilt: 14, mouth: [9, 5, -9, 9], round: true, blush: 0.6 },
  stuck: { eyes: 'open', size: 1, pupil: 0.8, lid: 0.36, slant: 20, brow: -13, tilt: 24, mouth: [9, 5, -7, -6], blush: 1 },
  worried: { eyes: 'open', size: 1.08, pupil: 0.85, lid: 0.14, slant: -14, brow: -24, tilt: -22, mouth: [7, 4, -4, -2], blush: 0 },
  wink: { eyes: 'wink', size: 1.05, pupil: 1.1, lid: 0, slant: 0, brow: -24, tilt: -4, mouth: [10, -1, 8, 15], blush: 0.8 },
  wow: { eyes: 'open', size: 1.3, pupil: 0.8, lid: 0, slant: 0, brow: -32, tilt: -10, mouth: [6, 4, -9, 18], round: true, blush: 0.4 },
  cool: { eyes: 'open', size: 1, pupil: 1, lid: 0.3, slant: 6, brow: -24, tilt: 8, mouth: [12, -3, 3, 18], teeth: true, blush: 0.4 },
  cheer: { eyes: 'star', size: 1.15, pupil: 1, lid: 0, slant: 0, brow: -28, tilt: -8, mouth: [12, -4, 1, 28], tongue: true, blush: 1 },
  sleepy: { eyes: 'open', size: 0.98, pupil: 0.9, lid: 0.55, slant: -4, brow: -17, tilt: -8, mouth: [5, 2, -7, 15], round: true, blush: 0.4 },
  doze: { eyes: 'nap', size: 0.95, pupil: 0.9, lid: 1, slant: 0, brow: -16, tilt: -6, mouth: [4, 3, 2, 6], blush: 0.6 },
}

const INK = '#2a1f5c'
const line = { fill: 'none', stroke: INK, strokeWidth: 5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
/** Every part of a face glides on the same quick curve, with a little bounce. */
const glide = (css: CSSProperties, bounce = true): CSSProperties => ({ ...css, transition: `transform .22s ${bounce ? 'cubic-bezier(.3,1.7,.5,1)' : 'ease-out'}, opacity .12s, d .18s ease-out` })

/** Who a vehicle is in Cast: what it wears, how heavy its brows and lids are, one eye or two. */
interface Who { wear: readonly ('tache' | 'specs' | 'lashes' | 'freckles' | 'tooth' | 'plaster' | 'cap' | 'stubble')[]; brow: number; lid: number; one?: boolean; r?: number }
export type Role = 'you' | 'taxi' | 'beetle' | 'camper' | 'mini' | 'sweetheart' | 'pickup' | 'sports' | 'icecream' | 'bus' | 'lorry'
const CAST: Record<Role, Who> = {
  you: { wear: [], brow: 5, lid: 0 },
  taxi: { wear: ['tache'], brow: 8, lid: 0.22 },
  beetle: { wear: ['freckles'], brow: 0, lid: 0.3 },
  camper: { wear: ['tooth'], brow: 5, lid: 0.12 },
  mini: { wear: [], brow: 0, lid: 0, one: true, r: 19 },
  sweetheart: { wear: ['lashes'], brow: 0, lid: 0.05 },
  pickup: { wear: ['plaster'], brow: 9, lid: 0.16 },
  sports: { wear: ['specs'], brow: 4, lid: 0 },
  icecream: { wear: ['freckles', 'tooth'], brow: 5, lid: 0 },
  bus: { wear: ['specs', 'lashes'], brow: 0, lid: 0.12 },
  lorry: { wear: ['cap', 'stubble'], brow: 0, lid: 0.28 },
}

/** How each style sets out a face. */
const SET: Record<FaceStyle, { r: number; gap: number; eyeY: number; mouthY: number; pupil: number; pad: boolean; brow: number; reach: number; cheeks: number }> = {
  Cast: { r: 13, gap: 16, eyeY: -7, mouthY: 14, pupil: 6.8, pad: true, brow: 5, reach: 5, cheeks: 29 },
  Movie: { r: 19, gap: 18.5, eyeY: -10, mouthY: 19, pupil: 7, pad: false, brow: 0, reach: 8, cheeks: 0 },
  Cute: { r: 8.5, gap: 22, eyeY: -4, mouthY: 6, pupil: 0, pad: false, brow: 0, reach: 2, cheeks: 31 },
  Googly: { r: 17, gap: 17.5, eyeY: -13, mouthY: 13, pupil: 9, pad: false, brow: 0, reach: 7, cheeks: 0 },
}

/** Always the same two curves, so one mouth can bend into any other. `round` opens it into an O instead of a smile's points. */
const mouthPath = ([w, c, t, b]: Feel['mouth'], k: number, round: boolean) => {
  const x = w * k, n = x * (round ? 1.05 : 0.36), up = c + t * k * 0.67, down = c + b * k * 0.67
  return `M${-x} ${c} C${-n} ${up} ${n} ${up} ${x} ${c} C${n} ${down} ${-n} ${down} ${-x} ${c} Z`
}
const STAR = 'M0 -13 L3.8 -4.4 L13 -3.6 L6 2.6 L8.2 11.8 L0 6.8 L-8.2 11.8 L-6 2.6 L-13 -3.6 L-3.8 -4.4 Z'

/** A face about 90 units wide, its middle at (x, y). `look` is where it looks, each way from -1 to 1. */
export function Face({ x, y, scale = 1.15, style, role, mood, look, seed, side }: {
  x: number; y: number; scale?: number; style: FaceStyle; role: Role; mood: Mood; look: readonly [number, number]; seed: number; side: string
}) {
  const f = FEEL[mood], s = SET[style], id = useId().replace(/[^a-zA-Z0-9]/g, '')
  const who = style === 'Cast' ? CAST[role] : null
  const one = !!who?.one, r = who?.r ?? s.r, gap = one ? 0 : s.gap
  const brow = who ? who.brow : s.brow, wears = who?.wear ?? []
  const lid = Math.min(1, f.lid + (who && f.eyes === 'open' && f.size <= 1.08 ? who.lid : 0))
  const lidPaint = style === 'Cast' ? '#b9dff0' : side
  const small = style === 'Cute', big = style === 'Googly' ? 1.35 : small ? 0.72 : 1
  const tache = wears.includes('tache')
  const mouth = mouthPath(f.mouth, big, f.round === true)
  const eyes = one ? [0] : [-1, 1]
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {s.pad && <rect x="-38" y="-29" width="76" height="57" rx="20" fill="#e8f8ff" />}
      {wears.includes('stubble') && [[-13, 20], [-5, 23], [4, 23], [12, 20], [-18, 14], [18, 14]].map(([a, b]) => <circle key={a} cx={a} cy={b} r="1.5" fill="#7d8fb3" />)}

      {/* Cheeks */}
      {s.cheeks > 0 && [-1, 1].map(e => <ellipse key={e} cx={e * s.cheeks} cy={small ? 9 : 10} rx={small ? 8.5 : 6} ry={small ? 5.5 : 4.5} fill="#ff5d8f" style={{ opacity: small ? 0.45 + f.blush * 0.5 : f.blush * 0.7, transition: 'opacity .2s' }} />)}
      {wears.includes('freckles') && [[-29, 6], [-24, 9], [-29, 12], [24, 6], [29, 9], [24, 12]].map(([a, b]) => <circle key={`${a}${b}`} cx={a} cy={b} r="1.7" fill="#d6702e" />)}

      {/* Mouth: one shape for every feeling, so it bends from a smile to a yelp. */}
      <g transform={`translate(0 ${s.mouthY + (tache ? 3 : 0) + (one ? 4 : 0)})`}>
        <clipPath id={`m${id}`}><path d={mouth} /></clipPath>
        <path d={mouth} fill={f.teeth ? '#ffffff' : '#7a1f45'} stroke={INK} strokeWidth={small ? 3.6 : 4} strokeLinejoin="round" strokeLinecap="round" style={glide({ ['d' as string]: `path("${mouth}")` })} />
        {f.tongue && <ellipse cx="0" cy={(f.mouth[1] + f.mouth[3] * 0.46) * big} rx={6.5 * big} ry={4 * big} fill="#ff7fa5" clipPath={`url(#m${id})`} />}
        {wears.includes('tooth') && !f.teeth && <rect x="-3" y={f.mouth[1] + (f.mouth[2] * big) / 2} width="6" height="5.5" rx="1.5" fill="#fff" stroke={INK} strokeWidth="1.6" />}
      </g>
      {tache && <path d="M0 8 C-5 3 -16 6 -20 13 C-12 17 -4 15 0 11 C4 15 12 17 20 13 C16 6 5 3 0 8 Z" fill="#6b3b1a" style={glide({ transform: `translateY(${f.mouth[3] > 14 ? -3 : 0}px)` })} />}

      {/* Eyes */}
      {eyes.map(e => {
        const arc = f.eyes === 'arc' || (f.eyes === 'wink' && e <= 0), show = arc ? 'arc' : f.eyes === 'wink' ? 'open' : f.eyes
        const inner = e <= 0 ? 1 : -1
        return (
          <g key={e} transform={`translate(${e * gap} ${s.eyeY})`}>
            <g style={glide({ transform: `scale(${show === 'open' ? f.size : 0.4})`, opacity: show === 'open' ? 1 : 0 })}>
              <g className={lid < 0.9 ? 'tf-blink' : undefined} style={{ animationDelay: `${-((seed * 1.37) % 4.6)}s` }}>
                {small
                  ? <>
                      <ellipse cx="0" cy="0" rx={r * 0.9} ry={r * (1 - lid * 0.82)} fill={INK} />
                      {lid < 0.5 && <g style={glide({ transform: `translate(${look[0] * 2}px, ${look[1] * 2}px)` })}><circle cx="-2.6" cy="-3" r="3.1" fill="#fff" /><circle cx="2.6" cy="3" r="1.6" fill="#fff" /></g>}
                    </>
                  : <>
                      <clipPath id={`e${id}${e + 1}`}><circle r={r} /></clipPath>
                      <circle r={r} fill="#fff" />
                      <g clipPath={`url(#e${id}${e + 1})`}>
                        <g className={style === 'Googly' ? 'tf-goo' : undefined} style={style === 'Googly'
                          ? { transform: `translate(${look[0] * s.reach}px, ${look[1] * s.reach}px)`, transition: 'transform .5s cubic-bezier(.3,2.6,.4,1)' }
                          : { transform: `translate(${look[0] * s.reach}px, ${look[1] * s.reach}px)`, transition: 'transform .16s ease-out' }}>
                          {style === 'Movie' && <circle r="12" fill={iris(role)} />}
                          <circle r={(one ? 9 : s.pupil) * f.pupil} fill={style === 'Movie' ? '#1b1438' : INK} style={{ transition: 'r .18s' }} />
                          <circle cx={one ? 4 : 2.8} cy={one ? -4 : -3.2} r={one ? 3.6 : 2.6} fill="#fff" />
                        </g>
                        <g style={glide({ transform: `translateY(${-2 * r + lid * 2 * r}px) rotate(${f.slant * inner}deg)` }, false)}>
                          <rect x={-r * 1.8} y={-r * 2} width={r * 3.6} height={r * 3} fill={lidPaint} /><path d={`M${-r * 1.8} ${r} H${r * 1.8}`} stroke={INK} strokeWidth="3" />
                        </g>
                      </g>
                      <circle r={r} fill="none" stroke={INK} strokeWidth={style === 'Movie' ? 2.6 : 3} />
                      {wears.includes('lashes') && [-1, 0, 1].map(k => <path key={k} d={`M${e * 7 + k * 5} ${-r + Math.abs(k)} l${e * 2 + k * 2.5} -6`} stroke={INK} strokeWidth="2.6" strokeLinecap="round" />)}
                    </>}
              </g>
            </g>
            <path {...line} strokeWidth={small ? 4.4 : 5} d={small ? 'M-8 3 Q0 -9 8 3' : 'M-11 4 Q0 -13 11 4'} style={glide({ transform: show === 'arc' ? 'scale(1)' : show === 'nap' ? 'translateY(1px) scale(1, -.7)' : 'scale(.3)', opacity: show === 'arc' || show === 'nap' ? 1 : 0 })} />
            <path {...line} strokeWidth={small ? 4 : 5} d={one ? 'M-12 -6 L0 2 L12 -6' : `M${-7 * inner} -8 L${6 * inner} 0 L${-7 * inner} 8`} style={glide({ transform: `scale(${show === 'shut' ? (small ? 0.75 : 1) : 0.3})`, opacity: show === 'shut' ? 1 : 0 })} />
            <path d={STAR} fill="#ffc83d" stroke={INK} strokeWidth="2.6" strokeLinejoin="round" style={glide({ transform: `scale(${show === 'star' ? (small ? 0.8 : style === 'Cast' && !one ? 1 : 1.3) : 0.2}) rotate(${show === 'star' ? 0 : -90}deg)`, opacity: show === 'star' ? 1 : 0 })} />
            {wears.includes('specs') && <><circle r={r + 3.5} fill="none" stroke={role === 'bus' ? '#ff8fb8' : '#e0962a'} strokeWidth="3.4" />{e < 0 && <path d={`M${r + 3.5} -1 h${2 * (gap - r - 3.5) > 0 ? 2 * (gap - r - 3.5) : 1}`} stroke={role === 'bus' ? '#ff8fb8' : '#e0962a'} strokeWidth="3.4" />}</>}
          </g>
        )
      })}

      {/* Brows: Cast's have weight; the other styles show them only when a feeling needs them. */}
      {(brow > 0 || Math.abs(f.tilt) > 12) && eyes.map(e => (
        <g key={e} style={glide({ transform: `translate(${e * gap}px, ${Math.max(-31, f.brow + s.eyeY + (small ? 7 : r === 13 ? 4 : 13 - r))}px) rotate(${f.tilt * (e <= 0 ? 1 : -1)}deg)` })}>
          <path d={`M${small ? -8 : -10} 0 Q0 -3 ${small ? 8 : 10} 0`} fill="none" stroke={role === 'taxi' && who ? '#6b3b1a' : INK} strokeWidth={brow || (small ? 4 : 5.5)} strokeLinecap="round" />
        </g>
      ))}
      {wears.includes('plaster') && <g transform="translate(27 -21) rotate(28)"><rect x="-10" y="-4.5" width="20" height="9" rx="4.5" fill="#ffd9a0" stroke="#d6a060" strokeWidth="1.5" /><rect x="-3" y="-4.5" width="6" height="9" fill="#f6c27c" /></g>}
      {wears.includes('cap') && <g><path d="M-27 -21 C-26 -42 26 -42 27 -21 Z" fill="#ff6b6b" stroke={INK} strokeWidth="2.5" /><path d="M-31 -20 Q0 -29 31 -20 L31 -16 Q0 -23 -31 -16 Z" fill="#d64545" stroke={INK} strokeWidth="2" strokeLinejoin="round" /></g>}

      {/* Your car's shades: they drop over its eyes as it goes. */}
      {role === 'you' && (mood === 'cool' || mood === 'wow') && (
        <g style={glide({ transform: mood === 'cool' ? `translateY(${s.eyeY}px) scale(${style === 'Movie' || style === 'Googly' ? 1.2 : 1})` : 'translateY(-33px) scale(.72)', opacity: mood === 'cool' ? 1 : 0 })}>
          <path d="M-33 -9 H33 L30 5 C28 14 9 14 6 4 L4 -1 H-4 L-6 4 C-9 14 -28 14 -30 5 Z" fill="#1b1438" stroke="#1b1438" strokeWidth="3" strokeLinejoin="round" />
          <path d="M-25 -4 l7 0 l-6 9 z M11 -4 l7 0 l-6 9 z" fill="#8f86c9" />
        </g>
      )}
    </g>
  )
}

/** Movie: the colour of a vehicle's eyes. */
const iris = (role: Role) => ({ you: '#4aa3ff', taxi: '#8a5a2b', beetle: '#3f7d1c', camper: '#b06a2c', mini: '#7b61ff', sweetheart: '#2a9fd6', pickup: '#4a7a3a', sports: '#d65a8a', icecream: '#22a884', bus: '#8a5a2b', lorry: '#4a6fd6' })[role]

/** The loops a face runs. Add once to the page. */
export const FACE_CSS = `
@keyframes tf-blink { 0%, 93%, 100% { transform: none } 96.5% { transform: scaleY(.06) } }
.tf-blink { transform-box: fill-box; transform-origin: center; animation: tf-blink 4.6s infinite }
@keyframes tf-pop { 0% { transform: scale(0); opacity: 0 } 25% { transform: scale(1.25); opacity: 1 } 45%, 75% { transform: scale(1); opacity: 1 } 100% { transform: translateY(-8px) scale(.9); opacity: 0 } }
@keyframes tf-float { 0% { transform: translate(0, 2px) scale(.4); opacity: 0 } 25% { opacity: 1 } 100% { transform: translate(var(--tx), -20px) scale(1.05); opacity: 0 } }
@keyframes tf-drip { 0% { transform: translateY(-3px) scale(.4); opacity: 0 } 30% { transform: none; opacity: 1 } 100% { transform: translateY(13px); opacity: 0 } }
@keyframes tf-spin { from { transform: rotate(0) translateX(17px) } to { transform: rotate(360deg) translateX(17px) } }
@media (prefers-reduced-motion: reduce) { .tf-blink, .tf-any { animation: none !important; opacity: 1 !important } }
`

const SHAPE = {
  star: { d: STAR, fill: '#ffc83d' },
  heart: { d: 'M0 11 C-19 -3 -10 -16 0 -6 C10 -16 19 -3 0 11 Z', fill: '#ff5d8f' },
  drop: { d: 'M0 -12 C7 -2 9 2 9 5 A9 8 0 0 1 -9 5 C-9 2 -7 -2 0 -12 Z', fill: '#4ab8f5' },
  puff: { d: 'M-9 5 A6 6 0 0 1 -6 -5 A7 7 0 0 1 6 -5 A6 6 0 0 1 9 5 Z', fill: '#c9c2e6' },
  cross: { d: 'M-10 -4 H-4 V-10 M4 -10 V-4 H10 M10 4 H4 V10 M-4 10 V4 H-10', fill: 'none' },
} as const
function Bit({ kind, size, style }: { kind: keyof typeof SHAPE; size: number; style: CSSProperties }) {
  const s = SHAPE[kind]
  return <svg viewBox="-15 -15 30 30" width={size} height={size} className="tf-any absolute block" style={{ left: -size / 2, top: -size / 2, ...style }}><path d={s.d} fill={s.fill} stroke={kind === 'cross' ? '#e8344e' : INK} strokeWidth={kind === 'cross' ? 4.5 : 2} strokeLinecap="round" strokeLinejoin="round" /></svg>
}
function Word({ text, size, color, style }: { text: string; size: number; color: string; style: CSSProperties }) {
  return <span className="tf-any absolute block font-display font-bold leading-none" style={{ left: -size / 3, top: -size / 2, fontSize: size, color, WebkitTextStroke: '3px #ffffff', paintOrder: 'stroke fill', ...style }}>{text}</span>
}

/** What pops out above a car for a big feeling: stars round a bumped head, steam, sweat, a heart, a "!" or Zs. It stands at the car's face. */
export function Emote({ mood, k = 1 }: { mood: Mood; k?: number }) {
  const at = (css: string, more: CSSProperties = {}): CSSProperties => ({ animation: css, ...more })
  const drift = (v: number) => ({ ['--tx' as string]: `${v}px` })
  switch (mood) {
    case 'wow': return <Word text="!" size={26 * k} color="#ff6b6b" style={at('tf-pop .9s both', { marginTop: -10 * k })} />
    case 'ouch': return <>{[0, 1, 2].map(j => <Bit key={j} kind="star" size={12 * k} style={at(`tf-spin .8s ${-j * 0.267}s linear infinite`)} />)}</>
    case 'stuck': return <><Bit kind="cross" size={16 * k} style={at('tf-pop .8s both', { marginLeft: 14 * k })} />{[-1, 1].map(j => <Bit key={j} kind="puff" size={13 * k} style={at(`tf-float .6s ${j > 0 ? 0.15 : 0}s infinite`, { marginLeft: j * 17 * k, marginTop: 8, ...drift(j * 14) })} />)}</>
    case 'brace': case 'worried': return <Bit kind="drop" size={12 * k} style={at('tf-drip .7s infinite', { marginLeft: 20 * k, marginTop: 6 })} />
    case 'cheer': return <>{[0, 1].map(j => <Bit key={j} kind={j ? 'star' : 'heart'} size={13 * k} style={at(`tf-float .8s ${j * 0.3}s infinite both`, { marginLeft: (j * 2 - 1) * 9, ...drift(j ? 10 : -10) })} />)}</>
    case 'wink': return <Bit kind="star" size={13 * k} style={at('tf-pop .8s both', { marginLeft: 18 * k })} />
    case 'held': return <Bit kind="heart" size={12 * k} style={at('tf-float .9s infinite both', { marginLeft: 12 * k, ...drift(9) })} />
    case 'sleepy': case 'doze': return <>{[0, 1].map(j => <Word key={j} text="z" size={(j ? 13 : 17) * k} color="#7b61ff" style={at(`tf-float 1.8s ${j * 0.9}s infinite both`, { marginLeft: 14 * k, ...drift(12) })} />)}</>
    default: return null
  }
}
