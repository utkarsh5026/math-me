import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '../components/icons'
import Mascot, { type Mood } from '../components/Mascot'
import MiniArt from '../components/MiniArt'
import { Chip, PALETTE, PageTitle, Segmented } from '../components/ui'
import { picksFor } from '../lib/home'
import { useImmersive } from '../lib/immersive'
import { sfx } from '../lib/sound'
import { useData } from '../lib/storage'
import { preloadPage } from '../routes'
import { CATALOG, searchGames, words, type Entry, type Found, type Hit } from './gameSearch'

/**
 * Prototype: find a game. Three ways to search the same real list of games
 * with the same matching (gameSearch.ts), so only the feel differs.
 *
 * - Toy box: every game is a little ball with a face. Type, and the ones that
 *   don't match drop out of the box while the matches hop up into a list.
 * - Bar: a search bar at the top of Home that filters the list right there.
 * - Thumb: a sheet from the bottom, typed right above the keyboard, best match
 *   closest to the thumb.
 *
 * It reads what has been played but never writes to storage.
 */

type Way = 'box' | 'bar' | 'thumb'
const IDEAS = ['cars', 'words', 'music', 'coins', 'memory', 'easy', 'two player']
const SPRING = { type: 'spring', stiffness: 420, damping: 30 } as const

// ---------- shared pieces ----------

/** A magnifier, drawn like the icons in icons.tsx (it joins them when the search is built). */
function Lens({ size = 22, weight = 2.6, className = '' }: { size?: number; weight?: number; className?: string }) {
  return <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 1 0 0-13zM15.5 15.5L20 20" /></svg>
}

/** The part of the screen the keyboard leaves free. A phone's keyboard covers the page without resizing it, so a sheet has to follow this. */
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

/** What was typed and what it finds, with a small sound when the best match changes. */
function useSearch() {
  const [q, setQ] = useState('')
  const found = useMemo(() => searchGames(q), [q])
  const asked = q.trim() !== ''
  const top = found.hits[0]?.game.to ?? null
  const last = useRef<string | null>(null)
  useEffect(() => {
    if (top !== last.current && asked) { if (top) sfx.plink(4); else sfx.retract() }
    last.current = top
  }, [top, asked])
  return { q, setQ, found, asked }
}

const status = (f: Found, q: string) => {
  const n = f.hits.length
  if (!n) return `No game for “${q.trim()}” yet`
  if (f.near) return `Closest to “${q.trim()}”`
  return n === 1 ? '1 game' : `${n} games`
}
const moodFor = (asked: boolean, f: Found): Mood => !asked ? 'idle' : !f.hits.length ? 'shrug' : f.hits.length <= 3 && !f.near ? 'cheer' : 'think'

/** Moves between the field and the results with the arrow keys. `up` is for a list stacked upwards from the field. */
function useArrows(found: Found, clear: () => void, close: (() => void) | null, asked: boolean, up = false) {
  const nav = useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const links = () => [...(list.current?.querySelectorAll<HTMLAnchorElement>('a[data-hit]') ?? [])]
  const [next, prev] = up ? ['ArrowUp', 'ArrowDown'] : ['ArrowDown', 'ArrowUp']
  const escape = () => { if (asked) { clear(); input.current?.focus() } else close?.() }
  /** The keyboard's Go key opens the best match. */
  const onGo = (e: FormEvent) => { e.preventDefault(); if (asked && found.hits[0]) { sfx.tap(); nav(found.hits[0].game.to, { replace: close !== null }) } }
  const onField = (e: KeyboardEvent) => {
    if (e.key === next && links().length) { e.preventDefault(); links()[0].focus() }
    else if (e.key === 'Escape') { e.preventDefault(); escape() }
  }
  const onList = (e: KeyboardEvent) => {
    const all = links(), i = all.indexOf(document.activeElement as HTMLAnchorElement)
    if (e.key === 'Escape') { e.preventDefault(); escape() }
    if (i < 0) return
    if (e.key === next) { e.preventDefault(); all[Math.min(i + 1, all.length - 1)].focus() }
    else if (e.key === prev) { e.preventDefault(); if (i === 0) input.current?.focus(); else all[i - 1].focus() }
  }
  return { input, list, onField, onGo, onList }
}

/** The search field: a chunky white pill with a magnifier and a clear button. */
function Field({ q, setQ, k }: { q: string; setQ: (s: string) => void; k: { input: RefObject<HTMLInputElement | null>; onField: (e: KeyboardEvent) => void; onGo: (e: FormEvent) => void } }) {
  const { input } = k
  return (
    <form role="search" onSubmit={k.onGo} className="flex h-13 min-w-0 flex-1 items-center gap-2 rounded-2xl bg-card pr-1.5 pl-3.5 shadow-[0_4px_0_var(--color-side)] focus-within:ring-3 focus-within:ring-violet">
      <Lens className="shrink-0 text-violet-d" />
      <input ref={input} value={q} onChange={e => setQ(e.target.value)} onKeyDown={k.onField} type="text" inputMode="search" enterKeyHint="go"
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

/** The part of a name that was typed, underlined in the game's own colour. */
function Name({ title, q }: { title: string; q: string }) {
  const low = title.toLowerCase()
  const hit = [q.trim().toLowerCase(), ...words(q)].find(w => w.length > 0 && low.includes(w))
  if (!hit) return <>{title}</>
  const i = low.indexOf(hit)
  return <>{title.slice(0, i)}<span className="underline decoration-current/50 decoration-3 underline-offset-3">{title.slice(i, i + hit.length)}</span>{title.slice(i + hit.length)}</>
}

/** What matched, for the tag beside the name. Left out when the row already says it. */
const reason = (h: Hit) => h.why && !words(`${h.game.title} ${h.game.sub}`).join(' ').includes(words(h.why).join(' ')) ? h.why : null

/** One result. The best match wears its game's colour; the rest stay quiet so the eye lands on it. */
function Row({ h, q, best, pad, replace, tall = 'h-[60px]' }: { h: Hit; q: string; best: boolean; pad?: boolean; replace?: boolean; tall?: string }) {
  const [face, side, text] = PALETTE[h.game.tone]
  const skin: CSSProperties = best ? { background: face, color: text, boxShadow: `0 4px 0 ${side}` } : { background: 'var(--color-card)', boxShadow: '0 4px 0 var(--color-side)' }
  return (
    <Link to={h.game.to} replace={replace} data-hit onClick={() => sfx.tap()} onPointerDown={() => preloadPage(h.game.to)} onFocus={() => preloadPage(h.game.to)}
      style={skin} className={`flex items-center gap-3 rounded-2xl pr-3 ${pad ? 'pl-[62px]' : 'pl-3'} ${tall}`}>
      {!pad && <span className="grid size-10 shrink-0 place-items-center rounded-xl" style={best ? { background: 'rgb(255 255 255 / .4)' } : { background: face, color: text }}><Icon name={h.game.icon} size={24} /></span>}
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

/** Three games Pi would play, for when there is nothing to show. */
function useInstead(on: boolean): Hit[] {
  const d = useData()
  const [seed, setSeed] = useState(1)
  useEffect(() => { if (on) setSeed(s => s + 1) }, [on])
  return useMemo(() => picksFor('surprise', new Set<string>(d.sessions.map(s => s.mode)), seed)
    .flatMap(m => CATALOG.filter(e => e.to === `/${m}`)).map(game => ({ game, score: 0, why: null })), [d.sessions, seed])
}

function Nothing({ replace }: { replace?: boolean }) {
  const picks = useInstead(true)
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={SPRING}>
      <p className="mb-2 ml-1 font-bold text-muted">Pi would play one of these instead:</p>
      <div className="grid gap-2.5">{picks.map(h => <Row key={h.game.to} h={h} q="" best={false} replace={replace} />)}</div>
    </motion.div>
  )
}

/** Words to tap instead of typing. */
function Ideas({ onPick }: { onPick: (s: string) => void }) {
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2" role="group" aria-label="Ideas to search for">
      {IDEAS.map(w => <span key={w} className="shrink-0 whitespace-nowrap"><Chip on={false} onClick={() => onPick(w)}>{w}</Chip></span>)}
    </div>
  )
}

// ---------- A: the toy box ----------

type Face = 'awake' | 'blink' | 'found' | 'fall'

/** A game as a little ball: its colour, its icon like a hat, and two eyes that say how it's doing. */
function Ball({ e, face, size = 46 }: { e: Entry; face: Face; size?: number }) {
  const [col, side, text] = PALETTE[e.tone]
  return (
    <span className="relative grid place-items-center rounded-full" style={{ width: size, height: size, background: col, color: text, boxShadow: `inset 0 -5px 0 ${side}, inset 3px 4px 0 rgb(255 255 255 / .35)` }}>
      <Icon name={e.icon} size={size * 0.46} style={{ marginBottom: size * 0.3 }} />
      <svg aria-hidden viewBox="0 0 40 16" className="absolute" style={{ left: size * 0.14, bottom: size * 0.13 }} width={size * 0.72} height={size * 0.29}>
        {face === 'found' || face === 'blink'
          ? <path d={face === 'found' ? 'M7 11q5-8 10 0M23 11q5-8 10 0' : 'M7 8h10M23 8h10'} fill="none" stroke="#2a1f5c" strokeWidth="3" strokeLinecap="round" />
          : [12, 28].map(x => <g key={x}>
              <circle cx={x} cy="8" r="7" fill="#fff" stroke={side} strokeWidth="1" />
              <circle cx={x} cy={face === 'fall' ? 5.5 : 6.5} r={face === 'fall' ? 2 : 3.4} fill="#2a1f5c" />
            </g>)}
      </svg>
    </span>
  )
}

const ROW = 70, CELL = 78, BALL = 46

function ToyBox({ close }: { close: () => void }) {
  const { q, setQ, found, asked } = useSearch()
  const free = useFree()
  const still = useReducedMotion()
  const k = useArrows(found, () => setQ(''), close, asked)
  const box = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(358)
  const [settled, setSettled] = useState(false)
  useLayoutEffect(() => { k.input.current?.focus({ preventScroll: true }) }, [k.input])
  useLayoutEffect(() => {
    const el = k.list.current
    if (!el) return
    const go = () => setW(el.clientWidth || 358)
    go()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(go)
    ro.observe(el)
    return () => ro.disconnect()
  }, [k.list])
  useEffect(() => { const t = setTimeout(() => setSettled(true), 900); return () => clearTimeout(t) }, [])
  useEffect(() => { box.current?.scrollTo?.(0, 0) }, [q])
  useEffect(() => { if (asked) sfx.fall() }, [asked])

  // One ball at a time blinks: alive, but cheap with this many on screen.
  const [blink, setBlink] = useState(-1)
  useEffect(() => {
    if (still || asked) return
    let off = 0
    const t = setInterval(() => { setBlink(Math.floor(Math.random() * CATALOG.length)); off = window.setTimeout(() => setBlink(-1), 160) }, 700)
    return () => { clearInterval(t); clearTimeout(off) }
  }, [still, asked])

  const cols = Math.max(4, Math.floor(w / 70))
  const cell = w / cols
  const place = useMemo(() => new Map(found.hits.map((h, i) => [h.game.to, i])), [found])
  // Never shorter than the box itself while searching, so there is room to watch the others fall.
  const height = asked ? Math.max(found.hits.length * ROW, free.h - 150, 300) : Math.ceil(CATALOG.length / cols) * CELL

  return (
    <motion.div role="dialog" aria-modal="true" aria-label="Find a game" className="fixed inset-x-0 z-40 flex flex-col bg-bg" style={{ top: free.top, height: free.h }}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
      <div className="mx-auto w-full max-w-2xl px-4 pt-3">
        <div className="flex items-center gap-2">
          <Mascot mood={moodFor(asked, found)} rest={asked ? 'think' : 'idle'} play={found.hits.length} size={52} className="shrink-0" />
          <Field q={q} setQ={setQ} k={k} />
          <button type="button" onClick={() => { sfx.tap(); close() }} className="h-11 shrink-0 rounded-xl px-1.5 font-display font-bold text-muted hover:text-ink">Close</button>
        </div>
        <p id="find-status" aria-live="polite" className="mt-2.5 mb-1.5 ml-1 text-sm font-extrabold text-muted">{asked ? status(found, q) : `${CATALOG.length} games. Type, or tap an idea:`}</p>
        {!asked && <Ideas onPick={setQ} />}
      </div>
      <div ref={box} className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain" onKeyDown={k.onList}>
        <div className="mx-auto max-w-2xl px-4 pt-3 pb-8">
          {/* `clip` so a ball falling out of the box doesn't make it longer. */}
          <div ref={k.list} className="relative -mt-3 pt-3" style={{ height: height + 12, overflow: 'clip', overflowClipMargin: 12 }}>
            {asked && !found.hits.length && <Nothing replace />}
            {asked && found.hits.map((h, i) => (
              <motion.div key={h.game.to} className="absolute inset-x-0" initial={{ opacity: 0, y: i * ROW + 12 }} animate={{ opacity: 1, y: i * ROW }} transition={{ ...SPRING, delay: Math.min(i, 6) * 0.025 }}>
                <Row h={h} q={q} best={i === 0} pad replace />
              </motion.div>
            ))}
            {CATALOG.map((e, i) => {
              const at = place.get(e.to)
              const lost = asked && at === undefined
              const home = { x: (i % cols) * cell + (cell - BALL) / 2, y: Math.floor(i / cols) * CELL }
              const to = !asked ? { ...home, opacity: 1, rotate: 0, scale: 1 }
                : lost ? { x: home.x, y: Math.max(home.y, 0) + free.h, opacity: 0, rotate: i % 2 ? 200 : -200, scale: 0.8 }
                : { x: 8, y: at! * ROW + 7, opacity: 1, rotate: 0, scale: 1 }
              const ball = <Ball e={e} face={!asked ? (blink === i ? 'blink' : 'awake') : lost ? 'fall' : 'found'} />
              return (
                <motion.div key={e.to} className={`absolute top-3 left-0 ${asked ? 'pointer-events-none' : ''}`} aria-hidden={asked || undefined}
                  initial={{ ...home, y: home.y - 220, opacity: 0, rotate: 0, scale: 1 }} animate={to}
                  transition={lost ? { duration: 0.42, ease: [0.5, 0, 0.9, 0.5], delay: (i % 7) * 0.012 }
                    : { type: 'spring', stiffness: 330, damping: asked ? 21 : 19, delay: settled ? Math.min(at ?? 0, 8) * 0.02 : (i % cols) * 0.03 + Math.floor(i / cols) * 0.045 }}>
                  {asked ? ball : (
                    <Link to={e.to} replace data-hit onClick={() => sfx.tap()} onPointerDown={() => preloadPage(e.to)} onFocus={() => preloadPage(e.to)}
                      className="flex flex-col items-center rounded-2xl" style={{ width: BALL }}>
                      {ball}
                      <span className="mt-1 w-[72px] truncate text-center text-[11px] font-extrabold leading-tight text-muted">{e.title}</span>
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

// ---------- C: the thumb sheet ----------

function Thumb({ close }: { close: () => void }) {
  const { q, setQ, found, asked } = useSearch()
  const free = useFree()
  const d = useData()
  const k = useArrows(found, () => setQ(''), close, asked, true)
  useLayoutEffect(() => { k.input.current?.focus({ preventScroll: true }) }, [k.input])
  // Nothing typed yet: the last few games played are one tap away.
  const lately = useMemo(() => {
    const seen = new Set<string>()
    for (const s of [...d.sessions].sort((a, b) => b.at.localeCompare(a.at))) seen.add(`/${s.mode}`)
    return [...seen].flatMap(to => CATALOG.filter(e => e.to === to)).slice(0, 3).map(game => ({ game, score: 0, why: null }))
  }, [d.sessions])
  const shown: Hit[] = asked ? found.hits : lately
  return (
    <div className="fixed inset-x-0 z-40 flex flex-col justify-end" style={{ top: free.top, height: free.h }}>
      <motion.button type="button" aria-label="Close" tabIndex={-1} onClick={close} className="absolute inset-0 bg-[#14102b]/55" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.div role="dialog" aria-modal="true" aria-label="Find a game" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={SPRING}
        className="relative mx-auto flex max-h-[calc(100%-56px)] w-full max-w-2xl flex-col rounded-t-[28px] bg-bg px-4 pt-4 pb-3">
        <span className="pointer-events-none absolute -top-[46px] left-5" aria-hidden><Mascot mood={moodFor(asked, found)} rest={asked ? 'think' : 'idle'} play={found.hits.length} size={58} /></span>
        <div ref={k.list} onKeyDown={k.onList} className="-mx-4 flex min-h-0 flex-col-reverse gap-2.5 overflow-y-auto overscroll-contain px-4 pb-1.5">
          {asked && !found.hits.length ? <Nothing replace /> : (
            <AnimatePresence initial={false} mode="popLayout">
              {shown.map((h, i) => (
                <motion.div key={h.game.to} layout="position" initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.92, transition: { duration: 0.12 } }} transition={{ ...SPRING, delay: Math.min(i, 5) * 0.02 }}>
                  <Row h={h} q={q} best={asked && i === 0} replace />
                </motion.div>
              ))}
            </AnimatePresence>
          )}
          {!asked && lately.length > 0 && <p className="ml-1 text-sm font-extrabold text-muted">Played lately</p>}
        </div>
        <p id="find-status" aria-live="polite" className="mt-2 mb-2 ml-1 text-sm font-extrabold text-muted">{asked ? status(found, q) : 'Type, or tap an idea:'}</p>
        {!asked && <Ideas onPick={setQ} />}
        <div className="flex pt-1"><Field q={q} setQ={setQ} k={k} /></div>
      </motion.div>
    </div>
  )
}

// ---------- the pretend Home ----------

function Hello({ children }: { children: ReactNode }) {
  return (
    <div className="mt-5 flex items-center gap-3">
      <Mascot mood="greet" size={92} tappable />
      <div className="relative flex-1 rounded-3xl bg-card px-4 py-3.5 shadow-[0_4px_0_var(--color-side)]">
        <span className="absolute top-1/2 -left-2 size-4 -translate-y-1/2 rotate-45 bg-card" aria-hidden="true" />
        <div className="relative font-display text-xl font-bold leading-tight">Puzzle time!</div>
        <div className="relative mt-0.5 font-semibold text-muted">{children}</div>
      </div>
    </div>
  )
}

/** The long list as Home has it, a little smaller. `only` keeps just the matches, in their order. */
function Shelf({ only, q }: { only: readonly Hit[] | null; q: string }) {
  const groups = useMemo(() => [...new Set(CATALOG.map(e => e.group))], [])
  const show: Hit[] = only ? [...only] : CATALOG.map(game => ({ game, score: 0, why: null }))
  if (only) return (
    <motion.div className="mt-3 grid gap-3" initial="h" animate="s" variants={{ s: { transition: { staggerChildren: 0.03 } } }}>
      <AnimatePresence initial={false} mode="popLayout">
        {show.map((h, i) => (
          <motion.div key={h.game.to} layout="position" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.12 } }} transition={SPRING}>
            <Row h={h} q={q} best={i === 0} tall="h-[68px]" />
          </motion.div>
        ))}
      </AnimatePresence>
    </motion.div>
  )
  return (
    <>
      {groups.map(g => (
        <section key={g} className="mt-6">
          <h3 className="font-display text-xl font-bold">{g}</h3>
          <div className="mt-3 grid gap-3">{show.filter(h => h.game.group === g).map(h => <Row key={h.game.to} h={h} q="" best tall="h-[68px]" />)}</div>
        </section>
      ))}
    </>
  )
}

/** Home with a door to the search: a pill near the top, and a round button by the thumb once the pill has scrolled away. */
function HomeWithDoor({ open }: { open: () => void }) {
  const pill = useRef<HTMLButtonElement>(null)
  const [gone, setGone] = useState(false)
  const [say, setSay] = useState(0)
  useEffect(() => {
    if (!pill.current || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setGone(!e.isIntersecting))
    io.observe(pill.current)
    return () => io.disconnect()
  }, [])
  useEffect(() => { const t = setInterval(() => setSay(s => (s + 1) % IDEAS.length), 2600); return () => clearInterval(t) }, [])
  return (
    <div>
      <Hello>Pick a puzzle, or find one you have in mind.</Hello>
      <motion.button ref={pill} type="button" onClick={() => { sfx.pick(); open() }} whileTap={{ y: 3 }} aria-label="Find a game" aria-keyshortcuts="/"
        className="mt-5 flex h-14 w-full items-center gap-3 rounded-2xl bg-card px-4 text-left shadow-[0_4px_0_var(--color-side)]">
        <Lens size={24} className="text-violet-d" />
        <span className="font-display text-lg font-bold">Find a game</span>
        <span className="relative ml-auto h-6 w-28 overflow-hidden text-right font-bold text-muted" aria-hidden>
          <AnimatePresence initial={false}>
            <motion.span key={say} className="absolute inset-0" initial={{ y: 22, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -22, opacity: 0 }} transition={SPRING}>“{IDEAS[say]}”</motion.span>
          </AnimatePresence>
        </span>
      </motion.button>
      <Shelf only={null} q="" />
      <AnimatePresence>
        {gone && (
          <motion.button key="fab" type="button" onClick={() => { sfx.pick(); open() }} aria-label="Find a game" whileTap={{ y: 4 }}
            initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 20 }}
            className="fixed right-4 bottom-[calc(88px+env(safe-area-inset-bottom))] z-20 grid size-15 place-items-center rounded-full bg-violet text-white shadow-[0_5px_0_#4a2fc4]">
            <Lens size={28} weight={3} />
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  )
}

// ---------- B: the bar on Home ----------

function HomeWithBar({ start }: { start: { q: string; n: number } }) {
  const { q, setQ, found, asked } = useSearch()
  const k = useArrows(found, () => setQ(''), null, asked)
  const bar = useRef<HTMLDivElement>(null)
  useEffect(() => { if (start.n) setQ(start.q) }, [start, setQ])
  // Typing from halfway down the page brings the bar, and the results under it, to the top.
  const up = useCallback(() => { const y = (bar.current?.getBoundingClientRect().top ?? 0) + window.scrollY; if (window.scrollY > y) window.scrollTo(0, y) }, [])
  useEffect(() => { if (asked) up() }, [q, asked, up])
  return (
    <div>
      {!asked && <Hello>Pick a puzzle, or type what you have in mind.</Hello>}
      <div ref={bar} />
      <div className="sticky top-0 z-10 -mx-4 mt-3 bg-bg/95 px-4 py-2 backdrop-blur">
        <div className="flex items-center gap-2">
          <Mascot mood={moodFor(asked, found)} rest={asked ? 'think' : 'idle'} play={found.hits.length} size={48} className="shrink-0" />
          <Field q={q} setQ={setQ} k={k} />
        </div>
        <p id="find-status" aria-live="polite" className={asked ? 'mt-2 ml-1 text-sm font-extrabold text-muted' : 'sr-only'}>{asked ? status(found, q) : ''}</p>
      </div>
      <div ref={k.list} onKeyDown={k.onList} className={asked ? 'min-h-dvh' : ''}>
        {!asked && <div className="mt-2"><Ideas onPick={setQ} /></div>}
        {asked && !found.hits.length ? <div className="mt-3"><Nothing /></div> : <Shelf only={asked ? found.hits : null} q={q} />}
      </div>
    </div>
  )
}

// ---------- the lab page ----------

const WAYS: { v: Way; label: string }[] = [{ v: 'box', label: 'Toy box' }, { v: 'bar', label: 'Bar' }, { v: 'thumb', label: 'Thumb' }]
const ABOUT: Record<Way, string> = {
  box: 'Every game is a little ball. Type, and the ones you don’t want drop out.',
  bar: 'A bar at the top of Home that filters the list right there.',
  thumb: 'A sheet from the bottom. The best match sits right above your thumb.',
}

export default function GameSearchProto() {
  const [way, setWay] = useState<Way>('box')
  const [open, setOpen] = useState(false)
  const nav = useNavigate()
  const opener = useRef<HTMLElement | null>(null)

  // Opening adds a step to the history, so the phone's Back button closes the search instead of leaving Home.
  const show = useCallback(() => {
    opener.current = document.activeElement as HTMLElement | null
    setOpen(true)
    nav({ search: '?find' })
  }, [nav])
  const close = useCallback(() => nav(-1), [nav])
  useEffect(() => {
    const back = () => { if (!window.location.search.includes('find')) setOpen(false) }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [])
  useImmersive(open)
  // The page behind stays put, and gets its focus back afterwards.
  useEffect(() => {
    if (!open) return
    const root = document.documentElement, was = root.style.overflow
    root.style.overflow = 'hidden'
    return () => { root.style.overflow = was; opener.current?.focus({ preventScroll: true }) }
  }, [open])
  // "/" is search on a keyboard, as on most sites.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== '/' || open || way === 'bar' || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest?.('input, textarea')) return
      e.preventDefault()
      show()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, way, show])

  const [start, setStart] = useState({ q: '', n: 0 })
  return (
    <>
    <div inert={open}>
      <PageTitle title="Find a game" sub={ABOUT[way]} back="/lab" />
      <Segmented value={way} onChange={setWay} options={WAYS} />
      <p className="mt-4 font-semibold text-muted">Real games, real matching. Things worth typing: <b>trafic</b>, <b>cars</b>, <b>rush hour</b>, <b>minesweeper</b>, <b>money</b>, <b>chess</b>.</p>
      {way === 'bar' && <div className="mt-2 flex flex-wrap gap-2">{['trafic', 'rush hour', 'chess'].map(w => <Chip key={w} on={false} onClick={() => setStart(s => ({ q: w, n: s.n + 1 }))}>Type “{w}”</Chip>)}</div>}
      <hr className="mt-5 border-t-2 border-dashed border-line" />
      {way === 'bar' ? <HomeWithBar start={start} /> : <HomeWithDoor open={show} />}
    </div>
      <AnimatePresence>
        {open && way === 'box' && <ToyBox key="box" close={close} />}
        {open && way === 'thumb' && <Thumb key="thumb" close={close} />}
      </AnimatePresence>
    </>
  )
}
