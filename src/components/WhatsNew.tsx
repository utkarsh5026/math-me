import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { BuddyFace } from './buddies/Buddy'
import MiniArt from './MiniArt'
import { Btn, PALETTE, type Tone } from './ui'
import { Icon, type IconName } from './icons'
import { ALL_PUZZLES, TRAINING } from './games'
import type { NewsItem } from '../lib/news'
import { sfx } from '../lib/sound'

/**
 * What's new: one bright card per change since the player last looked, each
 * in its game's own colour with a big copy of the game's Home picture, a tag
 * that says whether it's a new game or something new in an old one, one
 * sentence, and a button that goes straight there. Pi throws a little party
 * on top. Swipe, use the arrow keys or the buttons to move between cards.
 * The list and who sees it live in src/lib/news.ts.
 */

const GAMES = [...ALL_PUZZLES, ...TRAINING]
const gameOf = (to: string): { title: string; tone: Tone; icon: IconName } =>
  GAMES.find(g => g.to === to) ?? { title: 'MathMe', tone: 'violet', icon: 'spark' }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const shortDate = (key: string) => { const [, m, d] = key.split('-').map(Number); return `${d} ${MONTHS[m - 1]}` }

/** Little stars drifting up behind the picture: a gift being opened. */
const SPARKS = [
  { x: '12%', y: '70%', s: 14, d: 0 }, { x: '84%', y: '62%', s: 18, d: 0.6 }, { x: '24%', y: '22%', s: 10, d: 1.2 },
  { x: '74%', y: '18%', s: 12, d: 0.3 }, { x: '50%', y: '84%', s: 9, d: 0.9 },
]

/** The game's Home picture, blown up to fill the hero without running into its tags (pictures differ in shape). */
function BigArt({ to }: { to: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(2)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !el.offsetWidth || !el.offsetHeight) return
    setScale(Math.min(2.2, 104 / el.offsetHeight, 240 / el.offsetWidth))
  }, [to])
  return <div ref={ref} style={{ transform: `scale(${scale})` }}><MiniArt to={to} /></div>
}

function Hero({ n, still }: { n: NewsItem; still: boolean }) {
  const g = gameOf(n.to)
  const [face, side, text] = PALETTE[g.tone]
  const tag = n.open ? 'NEW EVERY DAY' : n.kind === 'game' ? 'NEW GAME' : `NEW IN ${g.title.toUpperCase()}`
  return (
    <div className="relative h-44 overflow-hidden rounded-3xl" style={{ background: face, color: text, boxShadow: `inset 0 -6px 0 ${side}` }}>
      {/* soft rays so the picture looks like it's being unwrapped */}
      <motion.div aria-hidden className="absolute top-1/2 left-1/2 size-[420px] -translate-x-1/2 -translate-y-1/2 opacity-25"
        style={{ background: 'repeating-conic-gradient(from 0deg, #fff 0deg 10deg, transparent 10deg 30deg)', maskImage: 'radial-gradient(circle, #000 20%, transparent 60%)' }}
        animate={still ? undefined : { rotate: 360 }} transition={{ duration: 40, repeat: Infinity, ease: 'linear' }} />
      {!still && SPARKS.map((p, i) => (
        <motion.span key={i} aria-hidden className="absolute" style={{ left: p.x, top: p.y }}
          initial={{ opacity: 0, y: 0, scale: 0.4 }} animate={{ opacity: [0, 1, 0], y: -28, scale: [0.4, 1, 0.6], rotate: 90 }}
          transition={{ duration: 2.4, delay: p.d, repeat: Infinity, repeatDelay: 0.6, ease: 'easeOut' }}>
          <Icon name="star" size={p.s} />
        </motion.span>
      ))}
      <span className="absolute top-3 left-3 flex items-center gap-1.5 rounded-full bg-white/45 py-1 pr-2.5 pl-1.5 text-[11px] font-extrabold tracking-wider">
        <Icon name={g.icon} size={16} />{tag}
      </span>
      <span className="absolute top-3 right-3 rounded-full bg-white/30 px-2 py-1 text-[11px] font-extrabold">{shortDate(n.date)}</span>
      <motion.div className="absolute inset-0 grid place-items-center pt-4"
        initial={still ? false : { scale: 0.3, rotate: -12, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 14, delay: 0.08 }}>
        <motion.div animate={still ? undefined : { y: [0, -5, 0], rotate: [-2, 2, -2] }} transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
          className="origin-center">
          <BigArt to={n.to} />
        </motion.div>
      </motion.div>
    </div>
  )
}

/** The What's new sheet. `onClose` runs on every way out, including the Play button. */
export default function WhatsNew({ items, onClose }: { items: readonly NewsItem[]; onClose: () => void }) {
  const still = !!useReducedMotion()
  const navigate = useNavigate()
  const [[i, dir], setI] = useState<[number, number]>([0, 1])
  const n = items[i]
  const last = i === items.length - 1
  const go = (d: number) => {
    const k = i + d
    if (k < 0) return
    if (k >= items.length) { onClose(); return }
    sfx.swish(d > 0)
    setI([k, d])
  }
  const play = () => { onClose(); navigate(n.open ?? n.to) }

  useEffect(() => { sfx.chest() }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
      else if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const tone = gameOf(n.to).tone

  return (
    <motion.div className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center" role="dialog" aria-modal aria-label="What's new"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ background: 'rgb(20 12 50 / .45)' }} onClick={onClose}>
      <motion.div className="relative w-full max-w-md" onClick={e => e.stopPropagation()}
        initial={{ y: 80, scale: 0.94 }} animate={{ y: 0, scale: 1 }} exit={{ y: 80, opacity: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 28 }}>
        {/* Pi peeks over the top of the card */}
        <div className="pointer-events-none absolute -top-[88px] left-1/2 z-10 -translate-x-1/2">
          <BuddyFace who="pi" feel="party" size={104} />
        </div>
        <div className="overflow-hidden rounded-3xl bg-card p-5 pt-8 shadow-[0_6px_0_var(--color-side)]">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm font-extrabold tracking-wide text-muted">WHAT'S NEW{items.length > 1 ? ` · ${i + 1}/${items.length}` : ''}</span>
            <button type="button" aria-label="Close" onClick={onClose} className="grid size-11 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="x" size={20} /></button>
          </div>

          <AnimatePresence mode="popLayout" initial={false} custom={dir}>
            <motion.div key={n.id} custom={dir}
              variants={{
                in: (d: number) => ({ x: d * 260, rotate: d * 6, opacity: 0 }),
                at: { x: 0, rotate: 0, opacity: 1 },
                out: (d: number) => ({ x: d * -260, rotate: d * -6, opacity: 0 }),
              }}
              initial="in" animate="at" exit="out" transition={{ type: 'spring', stiffness: 360, damping: 32 }}
              drag={items.length > 1 ? 'x' : false} dragConstraints={{ left: 0, right: 0 }} dragElastic={0.5}
              onDragEnd={(_, info) => { if (info.offset.x < -60) go(1); else if (info.offset.x > 60) go(-1) }}
              className="touch-pan-y">
              <Hero n={n} still={still} />
              <h2 className="mt-4 font-display text-2xl font-bold leading-tight">{n.title}</h2>
              <p className="mt-1 min-h-[3lh] font-semibold text-muted" aria-live="polite">{n.text}</p>
            </motion.div>
          </AnimatePresence>

          {items.length > 1 && (
            <div className="mt-3 flex justify-center gap-2" role="tablist" aria-label="Cards">
              {items.map((it, k) => (
                <button key={it.id} type="button" role="tab" aria-selected={k === i} aria-label={`${k + 1}: ${it.title}`}
                  onClick={() => k !== i && (sfx.tap(), setI([k, k > i ? 1 : -1]))} className="grid h-6 place-items-center px-0.5">
                  <motion.span className="block h-2.5 rounded-full" animate={{ width: k === i ? 24 : 10 }}
                    style={{ background: k === i ? PALETTE[tone][0] : 'var(--color-line)' }} transition={{ type: 'spring', stiffness: 500, damping: 30 }} />
                </button>
              ))}
            </div>
          )}

          <div className="mt-4 flex gap-3">
            <Btn tone={tone} className="flex-1" onClick={play}>Play it</Btn>
            <Btn tone="white" className="flex-1" onClick={() => go(1)} silent>{last ? 'Done' : 'Next'}</Btn>
          </div>
        </div>
      </motion.div>
    </motion.div>
  )
}
