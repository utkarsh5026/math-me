import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type RefObject } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { picksFor } from '../lib/home'
import { useImmersive } from '../lib/immersive'
import { palOf, type Pal as Looks } from '../lib/pals'
import { CATALOG, searchGames, words, type Entry, type Found, type Hit } from '../lib/search'
import { sfx } from '../lib/sound'
import { getData } from '../lib/storage'
import { preloadPage } from '../routes'
import { Icon } from './icons'
import type { Mood } from './Mascot'
import { BuddyFace } from './buddies/Buddy'
import { feelOf } from './buddies/faces'
import MiniArt from './MiniArt'
import { Pal, type PalMood } from './Pal'
import { Chip, PALETTE } from './ui'

/**
 * Find a game: a toy box holding every game as a little character with a face
 * of its own (Pal.tsx). Type a name, or what a game is about, and the ones that
 * don't match drop out of the box while the matches cheer and hop up into a
 * list, best first. What matches lives in src/lib/search.ts.
 *
 * SearchDoor is the way in, for Home: a pill in the page, a round button by the
 * thumb once the pill has scrolled away, and the "/" key.
 */

/** Words to tap instead of typing, and the examples that roll by on the pill. */
const IDEAS = ['cars', 'words', 'music', 'coins', 'memory', 'easy', 'two player']
const SPRING = { type: 'spring', stiffness: 420, damping: 30 } as const

/** The part of the screen the keyboard leaves free. A phone's keyboard covers the page without resizing it, so the box has to follow this. */
function useFree() {
  const read = () => {
    const v = window.visualViewport
    return { top: Math.round(v?.offsetTop ?? 0), h: Math.round(v?.height ?? window.innerHeight) }
  }
  const [free, set] = useState(read)
  useEffect(() => {
    const go = () => set(read())
    const v = window.visualViewport
    v?.addEventListener('resize', go)
    v?.addEventListener('scroll', go)
    window.addEventListener('resize', go)
    return () => { v?.removeEventListener('resize', go); v?.removeEventListener('scroll', go); window.removeEventListener('resize', go) }
  }, [])
  return free
}

const status = (f: Found, q: string) => {
  const n = f.hits.length
  if (!n) return `No game for “${q.trim()}” yet`
  if (f.near) return `Closest to “${q.trim()}”`
  return n === 1 ? '1 game' : `${n} games`
}
const moodFor = (asked: boolean, f: Found): Mood => !asked ? 'idle' : !f.hits.length ? 'shrug' : f.hits.length <= 3 && !f.near ? 'cheer' : 'think'

/** The search field: a chunky white pill with a magnifier and a clear button. The keyboard's Go key submits it. */
function Field({ q, setQ, input, onKeyDown, onGo }: { q: string; setQ: (s: string) => void; input: RefObject<HTMLInputElement | null>; onKeyDown: (e: KeyboardEvent) => void; onGo: (e: FormEvent) => void }) {
  return (
    <form role="search" onSubmit={onGo} className="flex h-13 min-w-0 flex-1 items-center gap-2 rounded-2xl bg-card pr-1.5 pl-3.5 shadow-[0_4px_0_var(--color-side)] focus-within:ring-3 focus-within:ring-violet">
      <Icon name="search" size={22} className="shrink-0 text-violet-d" />
      <input ref={input} value={q} onChange={e => setQ(e.target.value)} onKeyDown={onKeyDown} type="text" inputMode="search" enterKeyHint="go"
        autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} aria-label="Find a game" aria-describedby="find-status" placeholder="Name, or what it’s about"
        className="min-w-0 flex-1 bg-transparent font-display text-lg font-semibold text-ink outline-none placeholder:font-medium placeholder:text-muted" />
      {q !== '' && (
        <button type="button" onClick={() => { sfx.tap(); setQ(''); input.current?.focus() }} aria-label="Clear" className="grid size-10 shrink-0 place-items-center rounded-xl text-muted hover:text-ink">
          <Icon name="x" size={18} weight={3} />
        </button>
      )}
    </form>
  )
}

/** A game's name with the part that was typed underlined. */
function Name({ title, q }: { title: string; q: string }) {
  const low = title.toLowerCase()
  const hit = [q.trim().toLowerCase(), ...words(q)].find(w => w.length > 0 && low.includes(w))
  if (!hit) return <>{title}</>
  const i = low.indexOf(hit)
  return <>{title.slice(0, i)}<span className="underline decoration-current/50 decoration-3 underline-offset-3">{title.slice(i, i + hit.length)}</span>{title.slice(i + hit.length)}</>
}

/** What matched, for the tag beside the name. Left out when the row already says it. */
const reason = (h: Hit) => h.why && !words(`${h.game.title} ${h.game.sub}`).join(' ').includes(words(h.why).join(' ')) ? h.why : null

/** One result, with room on the left for its character to land. The best match wears its game's colour so the eye goes there first. */
function Row({ h, q, best }: { h: Hit; q: string; best: boolean }) {
  const [face, side, text] = PALETTE[h.game.tone]
  const skin: CSSProperties = best ? { background: face, color: text, boxShadow: `0 4px 0 ${side}` } : { background: 'var(--color-card)', boxShadow: '0 4px 0 var(--color-side)' }
  return (
    <Link to={h.game.to} replace data-hit onClick={() => sfx.tap()} onPointerDown={() => preloadPage(h.game.to)} onFocus={() => preloadPage(h.game.to)}
      style={skin} className="relative flex h-[64px] items-center gap-3 rounded-2xl pr-3 pl-[70px]">
      {best && <span aria-hidden className="absolute top-1/2 left-1.5 size-[56px] -translate-y-1/2 rounded-2xl bg-white/45" />}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-2">
          <span className="shrink-0 font-display text-lg font-bold leading-tight"><Name title={h.game.title} q={q} /></span>
          {reason(h) && <span className={`min-w-0 truncate rounded-full px-2 py-0.5 text-[11px] font-extrabold ${best ? 'bg-white/45' : 'bg-soft text-violet-d'}`}>{reason(h)}</span>}
        </span>
        <span className={`truncate text-sm font-bold ${best ? 'opacity-80' : 'text-muted'}`}>{h.game.sub}</span>
      </span>
      {best ? <span aria-hidden className="shrink-0 scale-[.8]"><MiniArt to={h.game.to} /></span> : <Icon name="back" size={18} className="shrink-0 rotate-180 text-lilac-d" />}
    </Link>
  )
}

/** Each character's own little celebration when the search finds it. */
const CHEER: Record<Looks['cheer'], Record<string, number[]>> = {
  hop: { y: [0, -13, 0, -6, 0] },
  spin: { rotate: [0, 360] },
  wiggle: { rotate: [0, -16, 16, -10, 0] },
  squash: { scaleY: [1, 0.72, 1.14, 1], scaleX: [1, 1.18, 0.92, 1] },
  nod: { y: [0, 4, -4, 4, 0], rotate: [0, 6, 0, 6, 0] },
}

const ROW = 76, CELL = 84, PAL = 58
type Act = { i: number; does: 'blink' | 'look' | 'cheer' }

/** One character: where it sits, and what it's up to. */
function Token({ e, mood, act, found }: { e: Entry; mood: PalMood; act: boolean; found: boolean }) {
  const p = palOf(e.to)
  return (
    <motion.span className="block" style={{ transformOrigin: '50% 90%' }} animate={act || found ? CHEER[p.cheer] : { y: 0, rotate: 0, scaleX: 1, scaleY: 1 }} transition={{ duration: found || act ? 0.6 : 0, delay: found ? 0.22 : 0 }}>
      <Pal to={e.to} tone={e.tone} icon={e.icon} mood={mood} size={PAL} />
    </motion.span>
  )
}

export default function GameSearch({ close }: { close: () => void }) {
  const [q, setQ] = useState('')
  const found = useMemo(() => searchGames(q), [q])
  const asked = q.trim() !== ''
  const free = useFree()
  const still = useReducedMotion()
  const nav = useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)

  // Straight to typing: this runs inside the tap that opened the box, so a phone brings its keyboard up too.
  useLayoutEffect(() => { input.current?.focus({ preventScroll: true }) }, [])
  const [w, setW] = useState(358)
  useLayoutEffect(() => {
    const el = list.current
    if (!el) return
    const go = () => setW(el.clientWidth || 358)
    go()
    const ro = new ResizeObserver(go)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const [settled, setSettled] = useState(false)
  useEffect(() => { const t = setTimeout(() => setSettled(true), 900); return () => clearTimeout(t) }, [])
  useEffect(() => { box.current?.scrollTo(0, 0) }, [q])

  // A thud when the others drop out, a plink when the best match changes, a falling note when there is none.
  const best = found.hits[0]?.game.to ?? null
  const heard = useRef<string | null>(null)
  useEffect(() => { if (asked) sfx.fall() }, [asked])
  useEffect(() => {
    if (asked && best !== heard.current) { if (best) sfx.plink(4); else sfx.retract() }
    heard.current = best
  }, [best, asked])

  // Signs of life, one character at a time so it stays cheap: a blink, a glance, now and then its little dance.
  const [act, setAct] = useState<Act | null>(null)
  useEffect(() => {
    if (still || asked) return
    let off = 0
    const t = setInterval(() => {
      const r = Math.random(), does = r < 0.5 ? 'blink' : r < 0.8 ? 'look' : 'cheer'
      setAct({ i: Math.floor(Math.random() * CATALOG.length), does })
      off = window.setTimeout(() => setAct(null), does === 'blink' ? 170 : 640)
    }, 750)
    return () => { clearInterval(t); clearTimeout(off) }
  }, [still, asked])

  // Nothing found: three games Pi would play instead, dealt once per visit.
  const [seed] = useState(() => Math.floor(Math.random() * 1e9))
  const instead = useMemo<Hit[]>(() => picksFor('surprise', new Set<string>(getData().sessions.map(s => s.mode)), seed)
    .flatMap(m => CATALOG.filter(e => e.to === `/${m}`)).map(game => ({ game, score: 0, why: null })), [seed])
  const none = asked && !found.hits.length
  const shown = none ? instead : found.hits
  /** Pi's line sits above its picks, so they start a little lower. */
  const drop = none ? 34 : 0

  const links = () => [...(list.current?.querySelectorAll<HTMLAnchorElement>('a[data-hit]') ?? [])]
  const escape = () => { if (asked) { setQ(''); input.current?.focus() } else close() }
  const onGo = (e: FormEvent) => { e.preventDefault(); if (best) { sfx.tap(); nav(best, { replace: true }) } }
  const onField = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' && links().length) { e.preventDefault(); links()[0].focus() }
    else if (e.key === 'Escape') { e.preventDefault(); escape() }
  }
  const onList = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); escape(); return }
    const all = links(), i = all.indexOf(document.activeElement as HTMLAnchorElement)
    if (i < 0) return
    // On the shelf, up and down move a whole row and left and right one along; in the results it is one list.
    const steps: Record<string, number | undefined> = asked ? { ArrowDown: 1, ArrowUp: -1 } : { ArrowDown: cols, ArrowUp: -cols, ArrowRight: 1, ArrowLeft: -1 }
    const step = steps[e.key]
    if (step === undefined) return
    e.preventDefault()
    if (i + step < 0) input.current?.focus()
    else all[Math.min(i + step, all.length - 1)].focus()
  }

  const cols = Math.max(4, Math.floor(w / 70))
  const cell = w / cols
  const place = useMemo(() => new Map(shown.map((h, i) => [h.game.to, i])), [shown])
  // Never shorter than the box itself while searching, so there is room to watch the others fall.
  const height = asked ? Math.max(shown.length * ROW + drop, free.h - 150) : Math.ceil(CATALOG.length / cols) * CELL

  return (
    <motion.div role="dialog" aria-modal="true" aria-label="Find a game" className="fixed inset-x-0 z-40 flex flex-col bg-bg" style={{ top: free.top, height: free.h }}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
      <div className="mx-auto w-full max-w-2xl px-4 pt-3">
        <div className="flex items-center gap-2">
          <BuddyFace who="pi" feel={feelOf(moodFor(asked, found))} size={64} />
          <Field q={q} setQ={setQ} input={input} onKeyDown={onField} onGo={onGo} />
          <button type="button" onClick={() => { sfx.tap(); close() }} className="h-11 shrink-0 rounded-xl px-1.5 font-display font-bold text-muted hover:text-ink">Close</button>
        </div>
        <p id="find-status" aria-live="polite" className="mt-2.5 mb-1.5 ml-1 text-sm font-extrabold text-muted">{asked ? status(found, q) : 'Type, or tap an idea:'}</p>
        {!asked && (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2" role="group" aria-label="Ideas to search for">
            {IDEAS.map(x => <span key={x} className="shrink-0 whitespace-nowrap"><Chip on={false} onClick={() => setQ(x)}>{x}</Chip></span>)}
          </div>
        )}
      </div>
      <div ref={box} className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain" onKeyDown={onList}>
        <div className="mx-auto max-w-2xl px-4 pb-8">
          {/* `clip`, so a character falling out of the box doesn't make it longer. */}
          <div ref={list} className="relative" style={{ height: height + 14, overflow: 'clip', overflowClipMargin: 14 }}>
            {none && <p className="absolute top-2 left-1 font-bold text-muted">Pi would play one of these instead:</p>}
            {asked && shown.map((h, i) => (
              <motion.div key={h.game.to} className="absolute inset-x-0 top-3.5" initial={{ opacity: 0, y: i * ROW + drop + 12 }} animate={{ opacity: 1, y: i * ROW + drop }} transition={{ ...SPRING, delay: Math.min(i, 6) * 0.025 }}>
                <Row h={h} q={q} best={!none && i === 0} />
              </motion.div>
            ))}
            {CATALOG.map((e, i) => {
              const at = place.get(e.to)
              const lost = asked && at === undefined
              const home = { x: (i % cols) * cell + (cell - PAL) / 2, y: Math.floor(i / cols) * CELL }
              const to = !asked ? { ...home, opacity: 1, rotate: 0 }
                : lost ? { x: home.x, y: home.y + free.h, opacity: 0, rotate: i % 2 ? 200 : -200 }
                : { x: 6, y: at! * ROW + drop + 1, opacity: 1, rotate: 0 }
              const mine = !asked && act?.i === i ? act.does : null
              const mood: PalMood = lost ? 'fall' : asked ? (none ? 'awake' : 'found') : mine === 'cheer' ? 'found' : mine ?? 'awake'
              const token = <Token e={e} mood={mood} act={mine === 'cheer'} found={mood === 'found' && asked} />
              return (
                <motion.div key={e.to} className={`absolute top-3.5 left-0 ${asked ? 'pointer-events-none' : ''}`} aria-hidden={asked || undefined}
                  initial={{ ...home, y: home.y - 220, opacity: 0, rotate: 0 }} animate={to}
                  transition={lost ? { duration: 0.42, ease: [0.5, 0, 0.9, 0.5], delay: (i % 7) * 0.012 }
                    : { type: 'spring', stiffness: 330, damping: asked ? 21 : 19, delay: settled ? Math.min(at ?? 0, 8) * 0.02 : (i % cols) * 0.03 + Math.min(Math.floor(i / cols), 8) * 0.045 }}>
                  {asked ? token : (
                    <Link to={e.to} replace data-hit onClick={() => sfx.tap()} onPointerDown={() => preloadPage(e.to)} onFocus={() => preloadPage(e.to)}
                      className="flex flex-col items-center rounded-2xl" style={{ width: PAL }}>
                      {token}
                      <span className="mt-0.5 w-[72px] truncate text-center text-[11px] font-extrabold leading-tight text-muted">{e.title}</span>
                    </Link>
                  )}
                </motion.div>
              )
            })}
          </div>
        </div>
      </div>
    </motion.div>
  )
}

const inUrl = () => new URLSearchParams(window.location.search).has('find')

/**
 * Opens and closes the search. Opening adds a step to the history, so a
 * phone's Back button closes the box instead of leaving Home.
 */
export function useGameSearch() {
  const [open, setOpen] = useState(inUrl)
  const nav = useNavigate()
  const opener = useRef<HTMLElement | null>(null)
  const pushed = useRef(false)
  const show = useCallback(() => {
    opener.current = document.activeElement as HTMLElement | null
    pushed.current = true
    setOpen(true)
    nav({ search: '?find' })
  }, [nav])
  const close = useCallback(() => {
    if (pushed.current) { nav(-1); return }
    // Opened from an address with ?find in it: there is no step to go back to.
    setOpen(false)
    nav({ search: '' }, { replace: true })
  }, [nav])
  useEffect(() => {
    const onPop = () => { const o = inUrl(); if (!o) pushed.current = false; setOpen(o) }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  // While it is open the tab bar hides and the page behind stays put; focus goes back where it was afterwards.
  useImmersive(open)
  useEffect(() => {
    if (!open) return
    const root = document.documentElement, was = root.style.overflow
    root.style.overflow = 'hidden'
    return () => { root.style.overflow = was; opener.current?.focus({ preventScroll: true }) }
  }, [open])
  return { open, show, close }
}

/** The way in, for Home. `quiet` while something else (What's new) is on top, so "/" doesn't open the box underneath it. */
export function SearchDoor({ show, quiet, className = '' }: { show: () => void; quiet: boolean; className?: string }) {
  const pill = useRef<HTMLButtonElement>(null)
  const [gone, setGone] = useState(false)
  const [say, setSay] = useState(0)
  useEffect(() => {
    if (!pill.current) return
    // Only once it has scrolled off the top: further down the page it is still to come.
    const io = new IntersectionObserver(([e]) => setGone(!e.isIntersecting && e.boundingClientRect.top < 0))
    io.observe(pill.current)
    return () => io.disconnect()
  }, [])
  useEffect(() => { const t = setInterval(() => setSay(s => (s + 1) % IDEAS.length), 2600); return () => clearInterval(t) }, [])
  useEffect(() => {
    if (quiet) return
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement | null)?.closest?.('input, textarea')) return
      e.preventDefault()
      show()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [quiet, show])
  const go = () => { sfx.pick(); show() }
  return (
    <>
      <motion.button ref={pill} type="button" onClick={go} whileTap={{ y: 3 }} aria-label="Find a game" aria-keyshortcuts="/"
        className={`flex h-14 w-full items-center gap-3 rounded-2xl bg-card px-4 text-left shadow-[0_4px_0_var(--color-side)] ${className}`}>
        <Icon name="search" size={24} className="text-violet-d" />
        <span className="font-display text-lg font-bold">Find a game</span>
        <span className="relative ml-auto h-6 w-28 overflow-hidden text-right font-bold text-muted" aria-hidden>
          <AnimatePresence initial={false}>
            <motion.span key={say} className="absolute inset-0" initial={{ y: 22, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -22, opacity: 0 }} transition={SPRING}>“{IDEAS[say]}”</motion.span>
          </AnimatePresence>
        </span>
      </motion.button>
      <AnimatePresence>
        {gone && !quiet && (
          <motion.button key="fab" type="button" onClick={go} aria-label="Find a game" whileTap={{ y: 4 }}
            initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 20 }}
            className="fixed right-4 bottom-[calc(88px+env(safe-area-inset-bottom))] z-20 grid size-15 place-items-center rounded-full bg-violet text-white shadow-[0_5px_0_#4a2fc4]">
            <Icon name="search" size={28} weight={3} />
          </motion.button>
        )}
      </AnimatePresence>
    </>
  )
}
