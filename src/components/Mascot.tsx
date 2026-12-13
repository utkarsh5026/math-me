import { motion } from 'motion/react'

export type Mood = 'happy' | 'wow' | 'sad' | 'think' | 'cheer' | 'sleep' | 'beaten'

/**
 * Pi, the mascot: a little pink brain. Mood changes the face; the body bobs,
 * jumps or droops to match. Pure SVG, so it is crisp at any size.
 */
export default function Mascot({ mood = 'happy', size = 104, className = '' }: { mood?: Mood; size?: number; className?: string }) {
  const body = {
    happy: { y: [0, -6, 0], rotate: [-3, 3, -3], transition: { duration: 2.6, repeat: Infinity, ease: 'easeInOut' as const } },
    cheer: { y: [0, -22, 0], transition: { duration: 0.9, repeat: Infinity, ease: 'easeInOut' as const } },
    wow: { scale: [1, 1.12, 1], transition: { duration: 0.5 } },
    sad: { y: 4, rotate: -6, transition: { duration: 0.3 } },
    think: { rotate: [0, -6, 0, 6, 0], transition: { duration: 3, repeat: Infinity } },
    sleep: { y: [0, 3, 0], transition: { duration: 3.5, repeat: Infinity } },
    // Knocked about after losing a duel: a dizzy wobble that settles, then again.
    beaten: { rotate: [0, -12, 7, -4, 0], y: [0, 5, 2, 4, 3], transition: { duration: 1.3, repeat: Infinity, repeatDelay: 1.4, ease: 'easeInOut' as const } },
  }[mood]

  return (
    <motion.svg width={size} height={size} viewBox="0 0 104 104" className={className} animate={body} role="img" aria-label={`Pi the mascot, looking ${mood}`}>
      <ellipse cx="52" cy="99" rx="28" ry="4" className="fill-side" />
      {mood === 'cheer' && <path d="M16 42L6 22M88 42l10-20" stroke="#ff8fb8" strokeWidth="7" strokeLinecap="round" />}
      <path d="M20 54c-8-22 10-42 32-42s40 20 32 42c-4 14-16 24-32 24S24 68 20 54z" fill="#ff8fb8" />
      <path d="M38 22c4 6 2 12-2 16M58 16c-2 8 2 14 8 16M30 44c6-2 10 2 12 6M66 40c-6 0-8 4-8 8" fill="none" stroke="#e8628f" strokeWidth="3" strokeLinecap="round" />
      {(mood === 'cheer') && <><path d="M33 56q7-8 14 0M57 56q7-8 14 0" fill="none" stroke="#2a1f5c" strokeWidth="5" strokeLinecap="round" /><path d="M38 64q14 18 28 0z" fill="#2a1f5c" /><path d="M45 69q7 6 14 0" fill="#ff6b8b" /></>}
      {(mood === 'happy' || mood === 'think') && <>
        <circle cx="40" cy="56" r="9" fill="#fff" /><circle cx="64" cy="56" r="9" fill="#fff" />
        <motion.g animate={mood === 'think' ? { x: [0, 3, 3, 0], y: [0, -3, -3, 0] } : { scaleY: [1, 1, 0.1, 1] }} transition={{ duration: mood === 'think' ? 3 : 4, repeat: Infinity, times: mood === 'think' ? undefined : [0, 0.92, 0.95, 1] }} style={{ originY: '57px' }}>
          <circle cx="42" cy="57" r="4.5" fill="#2a1f5c" /><circle cx="66" cy="57" r="4.5" fill="#2a1f5c" />
        </motion.g>
        {mood === 'happy' ? <path d="M44 68q8 7 16 0" fill="none" stroke="#2a1f5c" strokeWidth="3.5" strokeLinecap="round" /> : <path d="M46 70h12" stroke="#2a1f5c" strokeWidth="3.5" strokeLinecap="round" />}
      </>}
      {mood === 'wow' && <><circle cx="40" cy="55" r="10" fill="#fff" /><circle cx="64" cy="55" r="10" fill="#fff" /><circle cx="40" cy="55" r="5" fill="#2a1f5c" /><circle cx="64" cy="55" r="5" fill="#2a1f5c" /><ellipse cx="52" cy="71" rx="5" ry="6" fill="#2a1f5c" /></>}
      {mood === 'sad' && <><circle cx="40" cy="58" r="8" fill="#fff" /><circle cx="64" cy="58" r="8" fill="#fff" /><circle cx="40" cy="60" r="4" fill="#2a1f5c" /><circle cx="64" cy="60" r="4" fill="#2a1f5c" /><path d="M32 50l12-5M72 50l-12-5" stroke="#2a1f5c" strokeWidth="3" strokeLinecap="round" /><path d="M70 66q-3 6 0 8q3-2 0-8z" fill="#6fd3ff" /><path d="M44 73q8-6 16 0" fill="none" stroke="#2a1f5c" strokeWidth="3.5" strokeLinecap="round" /></>}
      {mood === 'sleep' && <><path d="M34 57q6 4 12 0M58 57q6 4 12 0" fill="none" stroke="#2a1f5c" strokeWidth="3.5" strokeLinecap="round" /><path d="M48 70h8" stroke="#2a1f5c" strokeWidth="3.5" strokeLinecap="round" /><text x="78" y="26" fontFamily="Fredoka" fontWeight="700" fontSize="14" fill="#9a85e6">z</text></>}
      {mood === 'beaten' && <>
        {/* Dizzy: spiral eyes that spin, a wobbly mouth, stars circling and a little white flag. */}
        {[40, 64].map(cx => <g key={cx} transform={`translate(${cx} 57)`}>
          <circle r="9" fill="#fff" />
          <motion.path d="M0 0a1 1 0 0 1 2 0a2 2 0 0 1-4 0a3 3 0 0 1 6 0a4 4 0 0 1-8 0" fill="none" stroke="#2a1f5c" strokeWidth="2" strokeLinecap="round"
            animate={{ rotate: 360 }} transition={{ duration: 1.6, repeat: Infinity, ease: 'linear' }} />
        </g>)}
        <path d="M41 71q2.75-4 5.5 0t5.5 0t5.5 0t5.5 0" fill="none" stroke="#2a1f5c" strokeWidth="3" strokeLinecap="round" />
        <motion.g animate={{ rotate: 360 }} transition={{ duration: 2.4, repeat: Infinity, ease: 'linear' }}>
          <path d="M34 12l1.5 3 3 .5-2.2 2 .6 3-2.9-1.5-2.9 1.5.6-3-2.2-2 3-.5z" fill="#ffc83d" />
          <path d="M70 12l1.5 3 3 .5-2.2 2 .6 3-2.9-1.5-2.9 1.5.6-3-2.2-2 3-.5z" fill="#ffc83d" />
        </motion.g>
        <path d="M84 70L92 34" stroke="#9a85e6" strokeWidth="3" strokeLinecap="round" />
        <motion.path d="M92 34q6-3 11 1q-4 5-12 6z" fill="#fff" stroke="#c9b8ff" strokeWidth="1.5" strokeLinejoin="round"
          animate={{ skewY: [0, 8, 0, -6, 0] }} transition={{ duration: 1, repeat: Infinity }} style={{ originX: 0, originY: 0.5 }} />
      </>}
      {mood !== 'sad' && mood !== 'sleep' && <><circle cx="29" cy="67" r="4" fill="#ff6b8b" opacity=".55" /><circle cx="75" cy="67" r="4" fill="#ff6b8b" opacity=".55" /></>}
    </motion.svg>
  )
}
