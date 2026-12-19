import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { Btn, Card, PageTitle, PALETTE, Segmented } from '../components/ui'
import Mascot, { usePi } from '../components/Mascot'
import { Bubble } from '../components/PiCheatsPieces'
import { blast } from '../components/Celebrate'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'

/**
 * Cipher prototypes (Phase 8, word games): crack a short saying where every
 * letter was swapped for another. Tap a scrambled letter, then type the real
 * letter it stands for; every copy of it fills at once.
 *
 * Three looks over the same fake board, switched at the top:
 * - Note: a secret note on paper, real letters inked above the code letters.
 * - Bench: a decoder's worksheet; the key table under the saying is where you play.
 * - Tiles: chunky candy tiles that flip over when you name their letter.
 *
 * Helpers for players who don't know the sayings: everyday words only, a topic
 * clue (Easy, Medium), letters given (3 on Easy, 1 on Medium) and the meaning
 * after a solve.
 *
 * Fake data only: nine fixed sayings and one fixed key. Nothing is saved.
 */

type Level = 'easy' | 'medium' | 'hard'
interface Saying { text: string; topic: string; meaning: string }
/**
 * Every word is an everyday word (on the app's common list, or a short word like
 * A, IS, OF), so nobody gets stuck on a word they've never seen. Easy sayings
 * always have an A, I or THE to start from.
 */
const SAYINGS: Record<Level, Saying[]> = {
  easy: [
    { text: 'A FRIEND IN NEED IS A FRIEND INDEED', topic: 'friends', meaning: 'A real friend is the one who helps when you\u2019re in trouble.' },
    { text: 'WHERE THERE IS A WILL THERE IS A WAY', topic: 'trying hard', meaning: 'If you really want something, you\u2019ll find a way to do it.' },
    { text: 'SLOW AND STEADY WINS THE RACE', topic: 'patience', meaning: 'Calm, steady work beats rushing.' },
  ],
  medium: [
    { text: 'TWO HEADS ARE BETTER THAN ONE', topic: 'teamwork', meaning: 'Two people thinking together can solve more than one alone.' },
    { text: 'BETTER LATE THAN NEVER', topic: 'time', meaning: 'Doing something late is better than not doing it at all.' },
    { text: 'DO NOT JUDGE A BOOK BY ITS COVER', topic: 'people', meaning: 'Don\u2019t decide what something is like just from how it looks.' },
  ],
  hard: [
    { text: 'EVERY CLOUD HAS A SILVER LINING', topic: 'hope', meaning: 'Even a bad time has something good in it.' },
    { text: 'LOOK BEFORE YOU LEAP', topic: 'care', meaning: 'Think before you act.' },
    { text: 'TIME FLIES WHEN YOU ARE HAVING FUN', topic: 'time', meaning: 'Time seems to go fast when you\u2019re enjoying yourself.' },
  ],
}
/** Letters filled in from the start, and whether the topic clue shows. */
const HELP: Record<Level, { given: number; topic: boolean }> = { easy: { given: 3, topic: true }, medium: { given: 1, topic: true }, hard: { given: 0, topic: false } }
/** The fixed key for the prototype: A→Q, B→W... No letter maps to itself. */
const KEY = 'QWERTYUIOPASDFGHJKLZXCVBNM'
const enc = (c: string) => (/[A-Z]/.test(c) ? KEY[c.charCodeAt(0) - 65] : c)
const ENGLISH = 'ETAOINSHRDLU'
const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM']

type Look = 'note' | 'bench' | 'tiles'
type State = 'play' | 'wrong' | 'solved'

// ---------- Proposed new sounds (move into sfx when built) ----------
let ctx: AudioContext | null = null
const ac = () => (ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)())
function note(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.15, to?: number) {
  const c = ac()
  const o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start)
  o.stop(c.currentTime + start + dur + 0.02)
}
const soundOn = () => { try { return getData().sound } catch { return false } }
const sound = {
  /** A letter is written in: a tiny square tick, then a soft triangle note sliding down, like a rubber stamp. */
  stamp() { if (!soundOn()) return; note(1200, 0, 0.03, 'square', 0.04); note(700, 0.02, 0.09, 'triangle', 0.11, 520) },
  /** Tiles look: each tile flipping over, a quick sine glide up. Pitch climbs a little per copy. */
  flip(k = 0) { if (!soundOn()) return; const f = 500 * Math.pow(2, Math.min(k, 8) / 12); note(f, 0, 0.07, 'sine', 0.07, f * 1.8) },
  /** The saying is cracked: two low clicks like a lock, then four bright notes up C major. */
  unlock() {
    if (!soundOn()) return
    note(220, 0, 0.06, 'square', 0.06); note(330, 0.07, 0.06, 'square', 0.06)
    ;[523, 659, 784, 1046].forEach((f, i) => note(f, 0.16 + i * 0.07, 0.22, 'triangle', 0.13))
  },
}

// ---------- The shared board state ----------
function useCipher(saying: Saying, level: Level) {
  const plain = saying.text
  const code = useMemo(() => plain.split('').map(enc).join(''), [plain])
  const truth = useMemo(() => {
    const m: Record<string, string> = {}
    plain.split('').forEach((p, i) => { if (/[A-Z]/.test(p)) m[code[i]] = p })
    return m
  }, [plain, code])
  /** Code letters in reading order, each once. */
  const order = useMemo(() => [...new Set(code.replace(/ /g, '').split(''))], [code])
  const counts = useMemo(() => {
    const m: Record<string, number> = {}
    for (const c of code) if (c !== ' ') m[c] = (m[c] ?? 0) + 1
    return m
  }, [code])

  /** Easy and Medium start with the most used letters filled in and locked. */
  const given = useMemo(() => [...order].sort((a, b) => counts[b] - counts[a] || a.localeCompare(b)).slice(0, HELP[level].given), [order, counts, level])
  const start = () => Object.fromEntries(given.map(c => [c, truth[c]])) as Record<string, string>
  const [guess, setGuess] = useState<Record<string, string>>(start)
  const [locked, setLocked] = useState<string[]>(given)
  const [sel, setSel] = useState<string | null>(() => order.find(c => !given.includes(c)) ?? order[0])
  const [hint, setHint] = useState(0)
  const [state, setState] = useState<State>('play')
  /** Bumps each time a letter is written, so the page can animate its copies. */
  const [stamp, setStamp] = useState({ c: '', n: 0 })
  const [pi, react] = usePi('think')

  const firstOpen = order.find(c => !given.includes(c)) ?? order[0]
  useEffect(() => { setGuess(start()); setLocked(given); setSel(firstOpen); setHint(0); setState('play') }, [order, given])

  const full = order.every(c => guess[c])
  const check = (g: Record<string, string>) => {
    if (!order.every(c => g[c])) return
    if (order.every(c => g[c] === truth[c])) { setState('solved'); sound.unlock(); buzz(); blast(0.9); react('party'); setSel(null) }
    else { setState('wrong'); sfx.wrong(); buzz(); react('oops'); setTimeout(() => setState('play'), 500) }
  }
  const nextOpen = (g: Record<string, string>, from: string) => {
    const i = order.indexOf(from)
    for (let k = 1; k <= order.length; k++) { const c = order[(i + k) % order.length]; if (!g[c]) return c }
    return from
  }
  const place = (p: string) => {
    if (!sel || state === 'solved' || locked.includes(sel)) return
    const g = { ...guess }
    for (const c of Object.keys(g)) if (g[c] === p && !locked.includes(c)) delete g[c]
    g[sel] = p
    setGuess(g); setStamp(s => ({ c: sel, n: s.n + 1 })); sound.stamp()
    setSel(nextOpen(g, sel))
    check(g)
  }
  const clear = () => {
    if (!sel || locked.includes(sel)) return
    const g = { ...guess }; delete g[sel]; setGuess(g); sfx.tap()
  }
  const pick = (c: string) => { if (state === 'solved') return; setSel(c); sfx.tap() }
  const nextHint = () => {
    const h = Math.min(hint + 1, 3)
    setHint(h); react('aha')
    if (h === 3) {
      // One letter, the most common one not yet right, locked in.
      const c = [...order].sort((a, b) => counts[b] - counts[a]).find(x => guess[x] !== truth[x] && !locked.includes(x))
      if (c) {
        const g = { ...guess }
        for (const k of Object.keys(g)) if (g[k] === truth[c]) delete g[k]
        g[c] = truth[c]
        setGuess(g); setLocked(l => [...l, c]); setStamp(s => ({ c, n: s.n + 1 })); sound.stamp(); check(g)
      }
    }
  }
  // Fake triggers for the lab.
  const fillOne = () => { if (sel) { const p = truth[sel]; place(p) } }
  const fillWrong = () => { const g: Record<string, string> = {}; order.forEach((c, i) => { g[c] = i === 0 ? truth[order[1]] : i === 1 ? truth[order[0]] : truth[c] }); setGuess(g); check(g) }
  const solve = () => { const g = { ...truth }; setGuess(g); setStamp(s => ({ c: '*', n: s.n + 1 })); check(g) }
  const reset = () => { setGuess(start()); setLocked(given); setSel(firstOpen); setHint(0); setState('play') }

  /** The word to look at for hint 2: a one-letter word, else the most repeated word. */
  const lookWord = useMemo(() => {
    const words = code.split(' ')
    const one = words.findIndex(w => w.length === 1)
    if (one >= 0) return one
    let best = 0, bestN = 0
    words.forEach((w, i) => { const n = words.filter(x => x === w).length; if (n > bestN) { bestN = n; best = i } })
    return best
  }, [code])

  const line = state === 'solved' ? 'You cracked it!'
    : state === 'wrong' ? 'Every letter is in, but it doesn\u2019t read right yet.'
    : hint === 1 ? 'Count the letters. E, T and A are the most common in English.'
    : hint === 2 ? 'Look at the glowing word first.'
    : hint === 3 ? 'Here\u2019s one letter for free.'
    : full ? 'Hmm, check your letters.'
    : level === 'easy' ? 'I filled in three letters. Start with the short words!'
    : 'Every letter is swapped for another. What does it say?'

  return { saying, level, given, plain, code, truth, order, counts, guess, locked, sel, hint, state, stamp, pi, line, full, lookWord, place, clear, pick, nextHint, fillOne, fillWrong, solve, reset }
}
type Game = ReturnType<typeof useCipher>

/** Words of the saying with each letter's place in the whole line (for staggered waves). */
function words(code: string) {
  let at = 0
  return code.split(' ').map((w, wi) => { const out = { wi, cells: w.split('').map(c => ({ c, i: at++ })) }; at++; return out })
}

/** Physical keyboard: letters write, Backspace clears, arrows move between code letters. */
function useKeys(g: Game) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const k = e.key.toUpperCase()
      if (/^[A-Z]$/.test(k)) { g.place(k); e.preventDefault() }
      else if (e.key === 'Backspace' || e.key === 'Delete') { g.clear(); e.preventDefault() }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const i = g.sel ? g.order.indexOf(g.sel) : -1
        const d = e.key === 'ArrowRight' ? 1 : -1
        g.pick(g.order[(i + d + g.order.length) % g.order.length]); e.preventDefault()
      }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [g])
}

// ---------- Shared pieces ----------
function Keyboard({ g, tone = 'white' }: { g: Game; tone?: 'white' | 'lilac' }) {
  const usedBy: Record<string, string> = {}
  for (const [c, p] of Object.entries(g.guess)) usedBy[p] = c
  return (
    <div className="grid gap-1.5">
      {ROWS.map((r, ri) => (
        <div key={r} className="flex justify-center gap-1">
          {r.split('').map(p => {
            const used = usedBy[p]
            return (
              <motion.button key={p} type="button" whileTap={{ y: 3 }} onClick={() => g.place(p)} disabled={g.state === 'solved'}
                aria-label={used ? `${p}, used for ${used}` : p}
                className={`relative grid h-11 w-[9%] max-w-10 place-items-center rounded-xl font-display text-lg font-bold ${used ? 'opacity-45' : ''}`}
                style={tone === 'lilac'
                  ? { background: PALETTE.lilac[0], color: PALETTE.lilac[2], boxShadow: `0 3px 0 ${PALETTE.lilac[1]}` }
                  : { background: 'var(--color-card)', color: 'var(--color-ink)', boxShadow: '0 3px 0 var(--color-side)' }}>
                {p}
                {used && <span className="absolute right-0.5 top-0 text-[9px] font-extrabold text-muted">{used}</span>}
              </motion.button>
            )
          })}
          {ri === 2 && (
            <motion.button type="button" whileTap={{ y: 3 }} onClick={g.clear} aria-label="Clear letter"
              className="grid h-11 w-[14%] max-w-16 place-items-center rounded-xl bg-card font-display text-sm font-bold text-muted shadow-[0_3px_0_var(--color-side)]">⌫</motion.button>
          )}
        </div>
      ))}
    </div>
  )
}

/** Hint 1: how often each code letter appears, tallest first, beside English's usual order. */
function FreqChart({ g, compact }: { g: Game; compact?: boolean }) {
  const sorted = [...g.order].sort((a, b) => g.counts[b] - g.counts[a] || a.localeCompare(b))
  const max = g.counts[sorted[0]]
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl bg-soft p-3">
      <div className="mb-2 text-xs font-extrabold tracking-wider text-muted">LETTER COUNTS</div>
      <div className="flex items-end gap-1 overflow-x-auto pb-1">
        {sorted.map((c, i) => (
          <button key={c} type="button" onClick={() => g.pick(c)} className="flex w-6 shrink-0 flex-col items-center gap-0.5">
            <span className="num text-[10px] font-extrabold text-muted">{g.counts[c]}</span>
            <motion.span initial={{ height: 0 }} animate={{ height: (compact ? 36 : 48) * g.counts[c] / max }} transition={{ type: 'spring', stiffness: 260, damping: 22, delay: i * 0.03 }}
              className={`w-4 rounded-t-md ${g.sel === c ? 'bg-sun' : 'bg-violet'}`} />
            <span className="font-display text-sm font-bold text-ink">{c}</span>
          </button>
        ))}
      </div>
      <div className="mt-1 text-xs font-bold text-muted">Most common in English: <span className="font-display tracking-[0.2em] text-ink">{ENGLISH}</span></div>
    </motion.div>
  )
}

function Header({ g, children }: { g: Game; children?: ReactNode }) {
  return (
    <div className="mb-4">
      <div className="flex items-center gap-3">
        <Mascot {...g.pi} size={72} />
        <Bubble>{g.line}</Bubble>
        {children}
      </div>
      {HELP[g.level].topic && (
        <motion.div key={g.plain} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 20, delay: 0.15 }}
          className="mt-2 flex justify-center">
          <span className="rounded-full px-3 py-1 text-sm font-extrabold text-deep" style={{ background: PALETTE.sky[0], boxShadow: `0 3px 0 ${PALETTE.sky[1]}` }}>
            A saying about {g.saying.topic}
          </span>
        </motion.div>
      )}
    </div>
  )
}

/** A wrong full board shakes; a solved one gets a gentle bounce. */
const boardAnim = (s: State) => (s === 'wrong' ? { x: [0, -10, 10, -6, 6, 0] } : { x: 0 })

// ---------- Look A: Note ----------
function Note({ g }: { g: Game }) {
  return (
    <div>
      <Header g={g} />
      <motion.div animate={boardAnim(g.state)} transition={{ duration: 0.4 }}
        className="relative mb-4 -rotate-1 rounded-3xl bg-card px-4 pb-5 pt-6 shadow-[0_5px_0_var(--color-side)]">
        <span aria-hidden className="absolute -top-2 left-1/2 h-5 w-20 -translate-x-1/2 rotate-2 rounded-sm bg-sun/70" />
        <div className="flex flex-wrap justify-center gap-x-4 gap-y-4">
          {words(g.code).map(({ wi, cells }) => (
            <div key={wi} className={`flex gap-0.5 rounded-xl px-1 ${g.hint >= 2 && wi === g.lookWord ? 'ring-4 ring-pink' : ''}`}>
              {cells.map(({ c, i }) => {
                const p = g.guess[c], on = g.sel === c, lock = g.locked.includes(c)
                return (
                  <button key={i} type="button" onClick={() => g.pick(c)} className={`flex w-6 flex-col items-center rounded-md ${on ? 'bg-sun/40' : ''}`}>
                    <span className="grid h-8 place-items-end border-b-2 border-line">
                      <AnimatePresence mode="popLayout">
                        {p && (
                          <motion.span key={p + g.stamp.n * (g.stamp.c === c || g.stamp.c === '*' ? 1 : 0)}
                            initial={{ y: -12, opacity: 0, scale: 1.4 }} animate={{ y: 0, opacity: 1, scale: 1 }}
                            transition={{ type: 'spring', stiffness: 600, damping: 22, delay: g.state === 'solved' ? i * 0.02 : 0 }}
                            className={`font-display text-2xl font-bold leading-none ${g.state === 'solved' || lock ? 'text-mint' : 'text-violet'}`}>{p}</motion.span>
                        )}
                      </AnimatePresence>
                    </span>
                    <span className="mt-0.5 text-xs font-extrabold text-muted">{c}</span>
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </motion.div>
      {g.hint >= 1 && <div className="mb-4"><FreqChart g={g} /></div>}
      <Keyboard g={g} />
    </div>
  )
}

// ---------- Look B: Bench ----------
function Bench({ g }: { g: Game }) {
  const cols = g.hint >= 1 ? [...g.order].sort((a, b) => g.counts[b] - g.counts[a] || a.localeCompare(b)) : [...g.order].sort()
  const max = Math.max(...Object.values(g.counts))
  return (
    <div>
      <Header g={g} />
      <motion.div animate={boardAnim(g.state)} transition={{ duration: 0.4 }} className="mb-4 rounded-3xl bg-soft p-3">
        <div className="flex flex-wrap justify-center gap-x-3 gap-y-2">
          {words(g.code).map(({ wi, cells }) => (
            <div key={wi} className={`flex rounded-lg ${g.hint >= 2 && wi === g.lookWord ? 'ring-4 ring-pink' : ''}`}>
              {cells.map(({ c, i }) => {
                const p = g.guess[c]
                return (
                  <button key={i} type="button" onClick={() => g.pick(c)} className={`flex w-5 flex-col items-center ${g.sel === c ? 'rounded bg-sun/40' : ''}`}>
                    <span className="text-[10px] font-extrabold text-muted">{c}</span>
                    <motion.span key={p ?? '_'} initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 700, damping: 20, delay: g.state === 'solved' ? i * 0.02 : 0 }}
                      className={`font-display text-lg font-bold leading-tight ${p ? (g.state === 'solved' ? 'text-mint' : 'text-ink') : 'text-line'}`}>{p ?? '·'}</motion.span>
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </motion.div>

      <div className="mb-1 flex items-center justify-between">
        <div className="text-xs font-extrabold tracking-wider text-muted">YOUR KEY{g.hint >= 1 ? ', MOST USED FIRST' : ''}</div>
        <div className="text-xs font-bold text-muted">{Object.keys(g.guess).length}/{g.order.length}</div>
      </div>
      <LayoutGroup>
        <div className="mb-4 flex flex-wrap justify-center gap-1.5">
          {cols.map(c => {
            const p = g.guess[c], on = g.sel === c, lock = g.locked.includes(c)
            return (
              <motion.button layout key={c} type="button" onClick={() => g.pick(c)} transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                animate={{ y: on ? -4 : 0 }} className="flex w-9 flex-col items-center">
                {g.hint >= 1 && (
                  <motion.span initial={{ height: 0 }} animate={{ height: 4 + 22 * g.counts[c] / max }} className="mb-0.5 w-2 rounded-full bg-violet/60" />
                )}
                <span className="grid h-8 w-full place-items-center rounded-t-xl font-display text-base font-bold text-deep"
                  style={{ background: on ? PALETTE.sun[0] : PALETTE.lilac[0] }}>{c}</span>
                <span className="grid h-9 w-full place-items-center rounded-b-xl border-2 border-t-0 font-display text-xl font-bold"
                  style={{ background: 'var(--color-card)', borderColor: on ? PALETTE.sun[0] : 'var(--color-line)', boxShadow: '0 3px 0 var(--color-side)', color: lock || g.state === 'solved' ? PALETTE.mint[1] : 'var(--color-ink)' }}>
                  <AnimatePresence mode="popLayout">
                    {p && <motion.span key={p} initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 10, opacity: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 24 }}>{p}</motion.span>}
                  </AnimatePresence>
                </span>
                {g.hint >= 1 && <span className="num text-[10px] font-extrabold text-muted">{g.counts[c]}</span>}
              </motion.button>
            )
          })}
        </div>
      </LayoutGroup>
      <Keyboard g={g} />
    </div>
  )
}

// ---------- Look C: Tiles ----------
function FlipTile({ g, c, i }: { g: Game; c: string; i: number }) {
  const p = g.guess[c], on = g.sel === c, lock = g.locked.includes(c), solved = g.state === 'solved'
  const [face, side] = solved ? PALETTE.mint : on ? PALETTE.sun : PALETTE.lilac
  return (
    <motion.button type="button" onClick={() => g.pick(c)} className="relative size-8 sm:size-9" style={{ perspective: 400 }}
      animate={{ y: on ? -4 : solved ? [0, -8, 0] : 0 }}
      transition={solved ? { duration: 0.35, delay: i * 0.03 } : { type: 'spring', stiffness: 600, damping: 24 }}>
      <motion.span className="absolute inset-0" style={{ transformStyle: 'preserve-3d' }}
        animate={{ rotateY: p ? 180 : 0 }} transition={{ type: 'spring', stiffness: 380, damping: 24, delay: p && g.stamp.c === c ? (i % 6) * 0.04 : 0 }}>
        <span className="absolute inset-0 grid place-items-center rounded-lg font-display text-lg font-bold text-deep"
          style={{ background: face, boxShadow: `0 3px 0 ${side}`, backfaceVisibility: 'hidden' }}>{c}</span>
        <span className="absolute inset-0 grid place-items-center rounded-lg font-display text-xl font-bold"
          style={{ background: solved ? PALETTE.mint[0] : 'var(--color-card)', boxShadow: `0 3px 0 ${solved ? PALETTE.mint[1] : on ? PALETTE.sun[0] : 'var(--color-side)'}`,
            border: on && !solved ? `2px solid ${PALETTE.sun[0]}` : undefined, color: solved ? PALETTE.mint[2] : lock ? PALETTE.mint[1] : 'var(--color-ink)',
            transform: 'rotateY(180deg)', backfaceVisibility: 'hidden' }}>
          {p}
          <span className="absolute bottom-0 right-0.5 text-[8px] font-extrabold text-muted">{c}</span>
        </span>
      </motion.span>
    </motion.button>
  )
}

function Tiles({ g }: { g: Game }) {
  // Each tile of the letter just written plays the flip sound, a step higher each copy.
  useEffect(() => {
    if (!g.stamp.c || g.stamp.c === '*') return
    const n = g.code.split('').filter(x => x === g.stamp.c).length
    const ts = Array.from({ length: Math.min(n, 6) }, (_, k) => window.setTimeout(() => sound.flip(k), 60 + k * 45))
    return () => ts.forEach(clearTimeout)
  }, [g.stamp, g.code])
  return (
    <div>
      <Header g={g} />
      <motion.div animate={boardAnim(g.state)} transition={{ duration: 0.4 }} className="mb-4 rounded-3xl bg-card p-3 shadow-[0_5px_0_var(--color-side)]">
        <div className="flex flex-wrap justify-center gap-x-3 gap-y-3">
          {words(g.code).map(({ wi, cells }) => (
            <motion.div key={wi} animate={g.hint >= 2 && wi === g.lookWord ? { rotate: [0, -3, 3, 0] } : {}} transition={{ duration: 0.5, repeat: g.hint === 2 ? 2 : 0 }}
              className={`flex gap-1 rounded-xl p-0.5 ${g.hint >= 2 && wi === g.lookWord ? 'ring-4 ring-pink' : ''}`}>
              {cells.map(({ c, i }) => <FlipTile key={i} g={g} c={c} i={i} />)}
            </motion.div>
          ))}
        </div>
      </motion.div>
      {g.hint >= 1 && <div className="mb-4"><FreqChart g={g} compact /></div>}
      <Keyboard g={g} tone="lilac" />
    </div>
  )
}

// ---------- The page ----------
function Solved({ g, onNext }: { g: Game; onNext: () => void }) {
  const stars = g.hint === 0 ? 3 : g.hint < 3 ? 2 : 1
  return (
    <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 22 }}>
      <Card tone="mint" className="mt-4 text-center">
        <div className="text-xs font-extrabold tracking-wider">SOLVED</div>
        <div className="my-2 font-display text-xl font-bold">“{g.plain.charAt(0) + g.plain.slice(1).toLowerCase()}”</div>
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}
          className="mx-auto mb-3 max-w-xs rounded-2xl bg-white/50 px-3 py-2 text-sm font-bold">
          <span className="font-extrabold">What it means: </span>{g.saying.meaning}
        </motion.div>
        <div className="mb-3 text-2xl">{'★'.repeat(stars)}<span className="opacity-30">{'★'.repeat(3 - stars)}</span></div>
        <div className="mb-3 text-sm font-bold">{g.hint === 0 ? 'No hints' : `${g.hint} hint${g.hint > 1 ? 's' : ''}`} · 2:14 · +40 XP (fake)</div>
        <Btn tone="violet" onClick={onNext}>Next saying</Btn>
      </Card>
    </motion.div>
  )
}

export default function CipherProto() {
  const [look, setLook] = useState<Look>('tiles')
  const [n, setN] = useState(0)
  const [level, setLevel] = useState<Level>('easy')
  const list = SAYINGS[level]
  const g = useCipher(list[n % list.length], level)
  useKeys(g)
  const next = () => setN(x => x + 1)
  const Body = look === 'note' ? Note : look === 'bench' ? Bench : Tiles
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Cipher" sub="Prototype: crack a saying where every letter was swapped." back="/lab" />
      <div className="mb-4 flex justify-center">
        <Segmented value={look} onChange={setLook} options={[{ v: 'note', label: 'A · Note' }, { v: 'bench', label: 'B · Bench' }, { v: 'tiles', label: 'C · Tiles' }]} />
      </div>
      <div className="mb-4 flex justify-center">
        <Segmented value={level} onChange={v => { setLevel(v); setN(0) }} options={[{ v: 'easy', label: 'Easy' }, { v: 'medium', label: 'Medium' }, { v: 'hard', label: 'Hard' }]} />
      </div>
      <p className="mb-4 text-center text-xs font-bold text-muted">
        {level === 'easy' ? 'Easy: 3 letters given, a topic clue, and always an A, I or THE.' : level === 'medium' ? 'Medium: 1 letter given and a topic clue.' : 'Hard: no letters given and no topic.'} Every word is an everyday word.
      </p>
      <Body g={g} />
      {g.state === 'solved' && <Solved g={g} onNext={next} />}

      <div className="mt-8 rounded-3xl border-2 border-dashed border-line p-4">
        <div className="mb-2 text-xs font-extrabold tracking-wider text-muted">TRY EVERY MOMENT</div>
        <div className="flex flex-wrap gap-2">
          <Btn tone="sun" depth={4} className="!px-3 !py-2 !text-sm" onClick={g.nextHint} disabled={g.hint >= 3}>Hint {Math.min(g.hint + 1, 3)}</Btn>
          <Btn tone="white" depth={4} className="!px-3 !py-2 !text-sm" onClick={g.fillOne}>Right letter</Btn>
          <Btn tone="white" depth={4} className="!px-3 !py-2 !text-sm" onClick={g.fillWrong}>Full but wrong</Btn>
          <Btn tone="mint" depth={4} className="!px-3 !py-2 !text-sm" onClick={g.solve}>Solve</Btn>
          <Btn tone="white" depth={4} className="!px-3 !py-2 !text-sm" onClick={g.reset}>Reset</Btn>
          <Btn tone="white" depth={4} className="!px-3 !py-2 !text-sm" onClick={next}>New saying</Btn>
        </div>
        <div className="mt-3 mb-2 text-xs font-extrabold tracking-wider text-muted">PROPOSED SOUNDS</div>
        <div className="flex flex-wrap gap-2">
          <Btn tone="lilac" depth={4} className="!px-3 !py-2 !text-sm" silent onClick={() => sound.stamp()}>Stamp</Btn>
          <Btn tone="lilac" depth={4} className="!px-3 !py-2 !text-sm" silent onClick={() => [0, 1, 2, 3].forEach(k => setTimeout(() => sound.flip(k), k * 45))}>Flip ×4</Btn>
          <Btn tone="lilac" depth={4} className="!px-3 !py-2 !text-sm" silent onClick={() => sound.unlock()}>Unlock</Btn>
        </div>
        <p className="mt-3 text-xs font-semibold text-muted">Tap a scrambled letter, then type or tap the real one. Arrows move between letters, Backspace clears.</p>
      </div>
    </div>
  )
}
