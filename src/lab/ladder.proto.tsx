import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, Segmented, PALETTE } from '../components/ui'
import Mascot, { usePi } from '../components/Mascot'
import { Burst, PopTile, blast } from '../components/Celebrate'
import { HoldBtn } from '../components/PuzzleKit'
import { sfx, buzz } from '../lib/sound'
import { getData } from '../lib/storage'

/**
 * PROTOTYPE: Ladder (word ladder). Fake data only: a tiny hand-made word list,
 * hard-coded boards and par. Nothing here writes to storage or awards anything.
 * Three directions behind a switch, each playable with both input styles:
 *   A Climb      — a real ladder: start at the bottom, goal at the top, Pi climbs.
 *   B Flip board — one big split-flap word in the middle, the trail above.
 *   C Two ends   — build from the start and from the goal until they meet.
 */

// ---------- fake word list and boards ----------

const WORDS3 = 'cat cot cog dog dot hot hat bat bag bog dig dug cut cap cop mop map hog hug bug big bit sit sat cab cob job'.split(' ')
const WORDS4 = ('cold cord card ward warm word worm wore core care ware wart warn worn corn horn born barn bard hard herd hold bold gold ' +
  'told fold colt coat cost wold calm call wall walk wild mild mold sold form farm harm hare here bore bare cart dart darn dorm').split(' ')
const DICT = new Set([...WORDS3, ...WORDS4])

type Board = { len: 3 | 4; start: string; goal: string; par: number }
const BOARDS: Record<'3' | '4', Board> = {
  '3': { len: 3, start: 'cat', goal: 'dog', par: 3 },
  '4': { len: 4, start: 'cold', goal: 'warm', par: 4 },
}

const diff = (a: string, b: string) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n }
const neighbours = (w: string) => [...DICT].filter(x => x.length === w.length && diff(x, w) === 1)
/** Breadth-first distances from `from` over the fake list (the real mode does this in src/lib/words.ts). */
function bfs(from: string) {
  const d = new Map([[from, 0]]), q = [from]
  while (q.length) { const w = q.shift()!; for (const n of neighbours(w)) if (!d.has(n)) { d.set(n, d.get(w)! + 1); q.push(n) } }
  return d
}

// ---------- proposed new sound (moves into sfx when built) ----------

let ctx: AudioContext | null = null
function note(freq: number, start: number, dur: number, type: OscillatorType, vol: number, to?: number) {
  ctx ??= new AudioContext()
  const c = ctx, o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.005)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.02)
}
const soundOn = () => { try { return getData().sound } catch { return false } }
const proto = {
  /** NEW `flap`: a split-flap letter turning over. Two tiny square clicks and a soft card thud, pitched a little lower per tile. */
  flap(i = 0) { if (!soundOn()) return; note(1900 - i * 80, 0, 0.018, 'square', 0.03); note(1300 - i * 60, 0.024, 0.018, 'square', 0.025); note(260, 0.012, 0.05, 'sine', 0.08, 160) },
}

// ---------- the ladder engine (one end, or two ends that meet) ----------

type Flash = { kind: 'word' | 'two' | 'same'; n: number; row: 'top' | 'bot' } | null
const FLASH_MSG = { word: 'Not in the word list', two: 'Change exactly one letter', same: 'Change a letter first' }

function useLadder(board: Board, twoEnds: boolean) {
  const [top, setTop] = useState([board.start])
  const [bot, setBot] = useState([board.goal])
  const [end, setEnd] = useState<'top' | 'bot'>('top')
  const [flash, setFlash] = useState<Flash>(null)
  const [t0, setT0] = useState(() => Date.now())
  const [pi, react] = usePi('think')
  const n = useRef(0)

  useEffect(() => { setTop([board.start]); setBot([board.goal]); setEnd('top'); setFlash(null); setT0(Date.now()) }, [board, twoEnds])

  const front = end === 'top' ? top.at(-1)! : bot.at(-1)!
  const aim = end === 'top' ? (twoEnds ? bot.at(-1)! : board.goal) : top.at(-1)!
  const steps = top.length - 1 + (twoEnds ? bot.length - 1 : 0)
  const solved = twoEnds ? top.at(-1) === bot.at(-1) : top.at(-1) === board.goal
  const path = twoEnds ? [...top, ...bot.slice(0, -1).reverse()] : top

  const fail = (kind: 'word' | 'two' | 'same') => {
    setFlash({ kind, n: ++n.current, row: end })
    if (kind === 'same') return
    sfx.bump(); buzz(40); react('oops')
  }
  const tryWord = (next: string) => {
    if (solved) return false
    if (next === front) { fail('same'); return false }
    if (diff(next, front) !== 1) { fail('two'); return false }
    if (!DICT.has(next)) { fail('word'); return false }
    const i = [...next].findIndex((c, k) => c !== front[k])
    proto.flap(i)
    setFlash(null)
    if (end === 'top') setTop(t => [...t, next]); else setBot(b => [...b, next])
    const won = twoEnds ? next === aim : next === board.goal
    if (won) react('party')
    else { sfx.plink(steps + 1); react('correct'); if (next[i] === aim[i]) setTimeout(() => sfx.brim(), 90) }
    return true
  }
  const undo = () => {
    if (solved) return
    if (end === 'top' && top.length > 1) { setTop(t => t.slice(0, -1)); sfx.retract() }
    else if (end === 'bot' && bot.length > 1) { setBot(b => b.slice(0, -1)); sfx.retract() }
  }
  const reset = () => { setTop([board.start]); setBot([board.goal]); setEnd('top'); setFlash(null); setT0(Date.now()) }
  return { board, twoEnds, top, bot, end, setEnd, front, aim, steps, solved, path, flash, setFlash, tryWord, undo, reset, pi, react, t0 }
}
type Ladder = ReturnType<typeof useLadder>

/** Shortest next word from the front toward the aim, for "Good step" and the hint ladder. */
function bestNext(l: Ladder) {
  const d = bfs(l.aim), now = d.get(l.front)
  return neighbours(l.front).find(w => now !== undefined && d.get(w) === now - 1)
}

// ---------- input: tap a tile, or type the whole word ----------

type Style = 'tap' | 'type'

function useInput(l: Ladder, style: Style) {
  const [sel, setSel] = useState<number | null>(null)
  const [draft, setDraft] = useState('')
  useEffect(() => { setSel(null); setDraft('') }, [style, l.board, l.twoEnds, l.end])
  const len = l.board.len

  const press = useCallback((ch: string) => {
    if (l.solved) return
    if (style === 'tap') {
      if (sel === null) { l.setFlash({ kind: 'same', n: Date.now(), row: l.end }); return }
      const next = l.front.slice(0, sel) + ch + l.front.slice(sel + 1)
      if (l.tryWord(next)) setSel(null)
    } else {
      const d = (draft + ch).slice(0, len)
      setDraft(d)
      if (d.length === len) {
        if (l.tryWord(d)) setDraft('')
        else setTimeout(() => setDraft(''), 380)
      }
    }
  }, [l, style, sel, draft, len])
  const back = () => { if (style === 'type') setDraft(d => d.slice(0, -1)); else setSel(null) }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) { if (e.key === 'z') l.undo(); return }
      const k = e.key.toLowerCase()
      if (/^[a-z]$/.test(k)) { press(k); return }
      if (k === 'backspace') back()
      else if (k === 'escape') { setSel(null); setDraft('') }
      else if (style === 'tap' && (k === 'arrowleft' || k === 'arrowright')) setSel(s => ((s ?? (k === 'arrowleft' ? 0 : -1)) + (k === 'arrowleft' ? -1 + len : 1)) % len)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  return { style, sel, setSel, draft, press, back }
}
type Input = ReturnType<typeof useInput>

// ---------- pieces ----------

type TileState = 'plain' | 'match' | 'sel' | 'ghost' | 'draft' | 'changed' | 'bad' | 'lit'
const TILE: Record<TileState, [string, string, string]> = {
  plain: ['var(--color-card)', 'var(--color-side)', 'var(--color-ink)'],
  match: [PALETTE.mint[0], PALETTE.mint[1], PALETTE.mint[2]],
  sel: [PALETTE.violet[0], PALETTE.violet[1], PALETTE.violet[2]],
  ghost: ['transparent', 'transparent', 'var(--color-lilac-d)'],
  draft: ['var(--color-soft)', 'var(--color-side)', 'var(--color-ink)'],
  changed: [PALETTE.sun[0], PALETTE.sun[1], PALETTE.sun[2]],
  bad: [PALETTE.coral[0], PALETTE.coral[1], PALETTE.coral[2]],
  lit: [PALETTE.sun[0], PALETTE.sun[1], PALETTE.sun[2]],
}

/** One letter tile. A new letter turns over like a split-flap board (rotateX), well under 0.2 s. */
function LetterTile({ ch, size, state, onClick, label }: { ch: string; size: number; state: TileState; onClick?: () => void; label?: string }) {
  const [face, side, text] = TILE[state]
  const lifted = state === 'sel'
  const Comp = onClick ? motion.button : motion.div
  return (
    <Comp type={onClick ? 'button' : undefined} onClick={onClick} aria-label={label}
      animate={{ y: lifted ? -5 : 0, scale: state === 'match' ? [1.12, 1] : 1 }}
      transition={{ type: 'spring', stiffness: 700, damping: 30 }}
      className="relative grid shrink-0 place-items-center rounded-2xl font-display font-bold uppercase [perspective:300px]"
      style={{
        width: size, height: size * 1.1, fontSize: size * 0.52, background: face, color: text,
        boxShadow: state === 'ghost' ? 'none' : `0 ${lifted ? 9 : 4}px 0 ${side}`,
        border: state === 'ghost' ? '3px dashed var(--color-lilac-d)' : state === 'plain' || state === 'draft' ? '2px solid var(--color-line)' : undefined,
      }}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={ch} initial={{ rotateX: -90, opacity: 0.4 }} animate={{ rotateX: 0, opacity: 1 }} exit={{ rotateX: 90, opacity: 0 }}
          transition={{ duration: 0.08, ease: 'easeOut' }} className="block">{ch || ' '}</motion.span>
      </AnimatePresence>
    </Comp>
  )
}

/** A word as a row of tiles. Letters already matching the aim are mint. */
function WordRow({ word, aim, size, state, sel, onTile, shake, changedAt }: {
  word: string; aim?: string; size: number; state?: TileState; sel?: number | null; onTile?: (i: number) => void; shake?: number; changedAt?: number
}) {
  return (
    <motion.div key={shake} animate={shake ? { x: [0, -10, 10, -6, 6, 0] } : undefined} transition={{ duration: 0.32 }} className="flex justify-center gap-1.5">
      {[...word.padEnd(aim?.length ?? word.length, ' ')].map((c, i) => {
        const ch = c.trim()
        const s: TileState = state ?? (sel === i ? 'sel' : aim && ch === aim[i] ? 'match' : changedAt === i ? 'changed' : 'plain')
        return <LetterTile key={i} ch={ch} size={size} state={s} onClick={onTile ? () => onTile(i) : undefined} label={onTile ? `Letter ${i + 1}, ${ch}` : undefined} />
      })}
    </motion.div>
  )
}

const changedIndex = (a: string | undefined, b: string) => a ? [...b].findIndex((c, i) => c !== a[i]) : -1

/** The on-screen keyboard: QWERTY rows of chunky keys. In tap mode it only works once a tile is picked. */
function Keys({ input, disabled }: { input: Input; disabled?: boolean }) {
  const rows = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']
  const dim = disabled || (input.style === 'tap' && input.sel === null)
  return (
    <div className={`mt-4 grid gap-1.5 transition-opacity ${dim ? 'opacity-45' : ''}`} aria-label="Letters">
      {rows.map((r, ri) => (
        <div key={r} className="flex justify-center gap-1">
          {[...r].map(k => (
            <motion.button key={k} type="button" disabled={disabled} onClick={() => { sfx.tap(); input.press(k) }}
              whileTap={{ y: 3, boxShadow: '0 1px 0 var(--color-side)' }} transition={{ type: 'spring', stiffness: 700, damping: 30 }}
              className="h-11 w-[8.6%] min-w-0 rounded-xl bg-card font-display text-lg font-bold uppercase text-ink shadow-[0_4px_0_var(--color-side)]">{k}</motion.button>
          ))}
          {ri === 2 && input.style === 'type' && (
            <motion.button type="button" onClick={() => { sfx.tap(); input.back() }} whileTap={{ y: 3 }}
              className="h-11 w-[15%] rounded-xl bg-lilac font-display font-bold text-deep shadow-[0_4px_0_#9a85e6]" aria-label="Delete">⌫</motion.button>
          )}
        </div>
      ))}
    </div>
  )
}

/** Steps against par: one pip per par step. Pips fill sun; a step past par adds a lilac pip, so par slipping away is calm, not alarming. */
function ParPips({ steps, par }: { steps: number; par: number }) {
  const n = Math.max(par, steps)
  return (
    <div className="flex items-center gap-2">
      <span className="num text-sm font-bold text-muted">Steps <span className="text-ink">{steps}</span> · par {par}</span>
      <div className="flex gap-1">
        {Array.from({ length: n }, (_, i) => (
          <motion.span key={i} initial={false} animate={{ scale: i === steps - 1 ? [1.5, 1] : 1, backgroundColor: i < steps ? (i < par ? '#ffc83d' : '#c9b8ff') : 'rgba(0,0,0,0)' }}
            className="size-3 rounded-full border-2" style={{ borderColor: i < par ? '#d99a00' : '#9a85e6' }} />
        ))}
      </div>
    </div>
  )
}

function Clock({ t0, stop }: { t0: number; stop: boolean }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { if (stop) return; const id = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(id) }, [stop])
  const s = Math.max(0, Math.floor((now - t0) / 1000))
  return <span className="num text-sm font-bold text-muted">{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</span>
}

function FlashLine({ l }: { l: Ladder }) {
  return (
    <div className="h-6 text-center text-sm font-extrabold text-bad">
      <AnimatePresence mode="wait">
        {l.flash && <motion.p key={l.flash.n} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{FLASH_MSG[l.flash.kind]}</motion.p>}
      </AnimatePresence>
    </div>
  )
}

/** The ladder icon proposed for icons.tsx, drawn in the same 24-box stroke style. */
function LadderIcon({ size = 30 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M7 3v18M17 3v18M7 7.5h10M7 12h10M7 16.5h10" /></svg>
}

// ---------- Direction A: Climb ----------

function Climb({ l, input }: { l: Ladder; input: Input }) {
  const size = l.board.len === 3 ? 58 : 52
  const rows = l.top
  return (
    <div className="relative mx-auto max-w-sm">
      {/* rails */}
      <div className="pointer-events-none absolute inset-y-0 left-[13%] w-2.5 rounded-full bg-side" />
      <div className="pointer-events-none absolute inset-y-0 right-[13%] w-2.5 rounded-full bg-side" />
      <div className="relative flex flex-col gap-3 py-2">
        {/* goal rung */}
        <div className="flex items-center justify-center gap-2">
          <WordRow word={l.board.goal} size={size} state={l.solved ? 'lit' : 'ghost'} />
        </div>
        <p className="-mt-1 text-center text-xs font-extrabold uppercase tracking-wider text-lilac-d">Goal</p>
        {/* typing row sits between the goal and your word */}
        {input.style === 'type' && !l.solved && (
          <WordRow word={input.draft} aim={l.board.goal} size={size} state="draft" shake={l.flash?.kind === 'word' || l.flash?.kind === 'two' ? l.flash.n : undefined} />
        )}
        <AnimatePresence initial={false}>
          {[...rows].reverse().map((w, ri) => {
            const i = rows.length - 1 - ri
            const isFront = i === rows.length - 1
            return (
              <motion.div key={`${i}-${w}`} layout initial={{ opacity: 0, y: -24, scale: 0.9 }} animate={{ opacity: isFront || l.solved ? 1 : 0.8, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -20 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }} className="relative flex items-center justify-center">
                {isFront && (
                  <motion.div layoutId="pi-climb" className="absolute -left-2 bottom-0" transition={{ type: 'spring', stiffness: 400, damping: 22 }}>
                    <Mascot {...l.pi} size={54} />
                  </motion.div>
                )}
                {l.solved
                  ? <motion.div initial={{ scale: 1 }} animate={{ scale: [1, 1.08, 1] }} transition={{ delay: i * 0.08, duration: 0.25 }}><WordRow word={w} aim={l.board.goal} size={size - 8} /></motion.div>
                  : <WordRow word={w} aim={l.board.goal} size={isFront ? size : size - 12} sel={isFront && input.style === 'tap' ? input.sel : null}
                      onTile={isFront && input.style === 'tap' ? i2 => input.setSel(s => s === i2 ? null : i2) : undefined}
                      changedAt={isFront ? changedIndex(rows[i - 1], w) : undefined}
                      shake={isFront && input.style === 'tap' && l.flash && l.flash.kind !== 'same' ? l.flash.n : undefined} />}
              </motion.div>
            )
          })}
        </AnimatePresence>
        <p className="-mt-1 text-center text-xs font-extrabold uppercase tracking-wider text-muted">Start</p>
      </div>
    </div>
  )
}

// ---------- Direction B: Flip board ----------

function FlipBoard({ l, input }: { l: Ladder; input: Input }) {
  const size = l.board.len === 3 ? 76 : 64
  const prev = l.top.at(-2)
  const [burst, setBurst] = useState(0)
  const last = useRef(l.top.length)
  useEffect(() => { if (l.top.length > last.current) setBurst(b => b + 1); last.current = l.top.length }, [l.top.length])
  return (
    <div className="mx-auto max-w-sm">
      {/* trail */}
      <div className="mb-4 flex min-h-9 flex-wrap items-center justify-center gap-1">
        {l.top.slice(0, -1).map((w, i) => (
          <motion.span key={`${i}-${w}`} layout initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex items-center gap-1">
            <span className="rounded-xl bg-card px-2.5 py-1 font-display text-sm font-bold uppercase tracking-widest text-muted shadow-[0_3px_0_var(--color-side)]">{w}</span>
            <span className="font-bold text-lilac-d">›</span>
          </motion.span>
        ))}
      </div>
      <div className="flex items-center justify-center gap-3">
        <div className="relative">
          {burst > 0 && <div key={burst} className="pointer-events-none absolute inset-0"><Burst color={PALETTE.sun[0]} r={90} n={10} /></div>}
          {input.style === 'type' && !l.solved
            ? <WordRow word={input.draft || ''} aim={l.board.goal} size={size} state="draft" shake={l.flash && l.flash.kind !== 'same' ? l.flash.n : undefined} />
            : <WordRow word={l.front} aim={l.board.goal} size={size} sel={input.style === 'tap' ? input.sel : null}
                onTile={input.style === 'tap' && !l.solved ? i => input.setSel(s => s === i ? null : i) : undefined}
                changedAt={changedIndex(prev, l.front)} shake={l.flash && l.flash.kind !== 'same' ? l.flash.n : undefined} />}
        </div>
      </div>
      {input.style === 'type' && !l.solved && <p className="mt-2 text-center font-display font-bold uppercase tracking-[0.3em] text-muted">from {l.front}</p>}
      <div className="mt-5 flex items-center justify-center gap-3">
        <Mascot {...l.pi} size={58} />
        <div className="text-center">
          <p className="text-xs font-extrabold uppercase tracking-wider text-lilac-d">Goal</p>
          <WordRow word={l.board.goal} size={34} state={l.solved ? 'lit' : 'ghost'} />
        </div>
      </div>
    </div>
  )
}

// ---------- Direction C: Two ends ----------

function TwoEnds({ l, input }: { l: Ladder; input: Input }) {
  const size = l.board.len === 3 ? 50 : 46
  const endRow = (which: 'top' | 'bot') => {
    const list = which === 'top' ? l.top : l.bot
    const active = l.end === which && !l.solved
    const other = which === 'top' ? l.bot.at(-1)! : l.top.at(-1)!
    const words = which === 'top' ? list : [...list].reverse()
    return (
      <div className={`rounded-3xl p-2 transition-colors ${active ? 'bg-soft' : ''}`}>
        <button type="button" onClick={() => { sfx.tap(); l.setEnd(which) }} disabled={l.solved}
          className={`mb-1 block w-full text-center text-xs font-extrabold uppercase tracking-wider ${active ? 'text-violet-d' : 'text-muted'}`}>
          {which === 'top' ? 'From the start' : 'From the goal'}{active ? ' · building here' : ' · tap to build here'}
        </button>
        <div className={`flex gap-2 ${which === 'top' ? 'flex-col' : 'flex-col'}`}>
          {words.map((w, k) => {
            const i = which === 'top' ? k : list.length - 1 - k
            const isFront = i === list.length - 1
            return (
              <motion.div key={`${which}-${i}-${w}`} layout initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }}>
                {isFront && active && input.style === 'type'
                  ? <div className="grid gap-2">
                      {which === 'bot' && <WordRow word={input.draft} aim={other} size={size} state="draft" shake={l.flash && l.flash.kind !== 'same' ? l.flash.n : undefined} />}
                      <WordRow word={w} aim={other} size={size} />
                      {which === 'top' && <WordRow word={input.draft} aim={other} size={size} state="draft" shake={l.flash && l.flash.kind !== 'same' ? l.flash.n : undefined} />}
                    </div>
                  : <WordRow word={w} aim={isFront ? other : undefined} size={isFront ? size : size - 14}
                      sel={isFront && active && input.style === 'tap' ? input.sel : null}
                      onTile={isFront && active && input.style === 'tap' ? x => input.setSel(s => s === x ? null : x) : undefined}
                      shake={isFront && active && input.style === 'tap' && l.flash && l.flash.kind !== 'same' ? l.flash.n : undefined} />}
              </motion.div>
            )
          })}
        </div>
      </div>
    )
  }
  return (
    <div className="mx-auto max-w-sm">
      {endRow('top')}
      <div className="relative my-1 flex h-12 items-center justify-center">
        <motion.div className="h-2 rounded-full" initial={false} animate={{ width: l.solved ? '70%' : '18%', backgroundColor: l.solved ? '#22c493' : '#c9b8ff' }}
          transition={{ type: 'spring', stiffness: 260, damping: 18 }} />
        <div className="absolute right-0"><Mascot {...l.pi} size={50} /></div>
        {!l.solved && <span className="absolute top-8 text-[10px] font-extrabold uppercase tracking-wider text-muted">meet in the middle</span>}
      </div>
      {endRow('bot')}
    </div>
  )
}

// ---------- after the solve: the word network ----------

/**
 * The structure reveal: every word on some shortest path (mint), laid out by
 * distance from the start, plus the player's own path (violet) drawn over it.
 */
function Network({ board, path }: { board: Board; path: string[] }) {
  const { nodes, edges, W, H } = useMemo(() => {
    const ds = bfs(board.start), dg = bfs(board.goal)
    const onPar = [...ds.keys()].filter(w => ds.get(w)! + (dg.get(w) ?? 99) === board.par)
    const all = [...new Set([...onPar, ...path])]
    const layers = new Map<number, string[]>()
    for (const w of all) { const d = ds.get(w)!; layers.set(d, [...(layers.get(d) ?? []), w]) }
    const maxD = Math.max(...layers.keys())
    const W = 340, H = 70 + maxD * 62
    const pos = new Map<string, { x: number; y: number }>()
    for (const [d, ws] of layers) ws.forEach((w, i) => pos.set(w, { x: (W * (i + 1)) / (ws.length + 1), y: H - 30 - d * 62 }))
    const edges: { a: string; b: string; kind: 'par' | 'you' }[] = []
    for (const a of onPar) for (const b of onPar) if (a < b && diff(a, b) === 1 && Math.abs(ds.get(a)! - ds.get(b)!) === 1) edges.push({ a, b, kind: 'par' })
    for (let i = 1; i < path.length; i++) edges.push({ a: path[i - 1], b: path[i], kind: 'you' })
    return { nodes: all.map(w => ({ w, ...pos.get(w)!, par: onPar.includes(w), you: path.includes(w) })), edges: edges.map(e => ({ ...e, p: pos.get(e.a)!, q: pos.get(e.b)! })), W, H }
  }, [board, path])
  return (
    <svg viewBox={`0 0 ${340} ${H}`} width="100%" style={{ maxWidth: W }} className="mx-auto block" role="img" aria-label="The word network: shortest paths and yours">
      {edges.map((e, i) => (
        <motion.line key={i} x1={e.p.x} y1={e.p.y} x2={e.q.x} y2={e.q.y} stroke={e.kind === 'par' ? '#22c493' : '#7b61ff'} strokeWidth={e.kind === 'par' ? 4 : 6}
          strokeLinecap="round" strokeOpacity={e.kind === 'par' ? 0.55 : 1}
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: e.kind === 'par' ? 0.1 : 0.5 + i * 0.12, duration: 0.3 }} />
      ))}
      {nodes.map((n, i) => (
        <motion.g key={n.w} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.04 }} style={{ transformOrigin: `${n.x}px ${n.y}px` }}>
          <rect x={n.x - 30} y={n.y - 14} width={60} height={28} rx={10} fill={n.you ? '#7b61ff' : n.par ? '#22c493' : 'var(--color-card)'} />
          <text x={n.x} y={n.y + 6} textAnchor="middle" className="font-display" fontWeight={700} fontSize={15} fill={n.you ? '#fff' : '#0b3d2e'} style={{ textTransform: 'uppercase', letterSpacing: 2 }}>{n.w}</text>
        </motion.g>
      ))}
    </svg>
  )
}

/** The "Can't be done" proof, if we keep impossible boards: the start's island has no bridge to the goal's. */
function Islands() {
  const left = [{ w: 'idea', x: 85, y: 90 }]
  const right = [{ w: 'warm', x: 255, y: 55 }, { w: 'ward', x: 215, y: 110 }, { w: 'worm', x: 295, y: 110 }, { w: 'word', x: 255, y: 160 }]
  return (
    <svg viewBox="0 0 340 200" width="100%" className="mx-auto block max-w-[340px]" role="img" aria-label="Two islands with no bridge">
      <motion.ellipse cx={85} cy={95} rx={62} ry={58} fill="#c9b8ff" fillOpacity={0.35} initial={{ x: 30 }} animate={{ x: 0 }} transition={{ type: 'spring', stiffness: 120, damping: 14 }} />
      <motion.ellipse cx={255} cy={108} rx={78} ry={82} fill="#6fd3ff" fillOpacity={0.3} initial={{ x: -30 }} animate={{ x: 0 }} transition={{ type: 'spring', stiffness: 120, damping: 14 }} />
      {[[255, 55, 215, 110], [255, 55, 295, 110], [215, 110, 255, 160], [295, 110, 255, 160]].map(([a, b, c, d], i) => <line key={i} x1={a} y1={b} x2={c} y2={d} stroke="#2a9fd6" strokeWidth={4} strokeLinecap="round" />)}
      <motion.path d="M150 95 L190 105" stroke="#ff6b6b" strokeWidth={5} strokeDasharray="6 7" strokeLinecap="round" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }} />
      {[...left, ...right].map(n => (
        <g key={n.w}><rect x={n.x - 30} y={n.y - 14} width={60} height={28} rx={10} fill="var(--color-card)" stroke="var(--color-line)" strokeWidth={2} />
          <text x={n.x} y={n.y + 6} textAnchor="middle" fontWeight={700} fontSize={15} fill="var(--color-ink)" style={{ textTransform: 'uppercase', letterSpacing: 2 }}>{n.w}</text></g>
      ))}
    </svg>
  )
}

// ---------- results ----------

function Results({ l, onAgain }: { l: Ladder; onAgain: () => void }) {
  const [net, setNet] = useState(false)
  const stars = l.steps <= l.board.par ? 3 : l.steps <= l.board.par + 2 ? 2 : 1
  const secs = Math.round((Date.now() - l.t0) / 1000)
  useEffect(() => { sfx.win(); blast(stars === 3 ? 1 : 0.6) }, [stars])
  return (
    <div className="mx-auto max-w-md text-center">
      <Mascot mood={stars === 3 ? 'party' : 'proud'} size={96} className="mx-auto" />
      <p className="mt-2 text-sm font-extrabold uppercase tracking-wider text-muted">{stars === 3 ? 'At par!' : 'Solved'}</p>
      <h2 className="font-display text-3xl font-bold uppercase tracking-widest">{l.board.start} → {l.board.goal}</h2>
      <div className="my-3 flex justify-center gap-1 text-4xl">{[0, 1, 2].map(i => (
        <motion.span key={i} initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: 0.2 + i * 0.15, type: 'spring', stiffness: 400, damping: 14 }}
          style={{ color: i < stars ? '#ffc83d' : 'var(--color-line)' }}>★</motion.span>
      ))}</div>
      <motion.div initial="h" animate="s" transition={{ staggerChildren: 0.08 }} className="grid grid-cols-3 gap-3">
        <PopTile label="STEPS" tone="sun">{l.steps}</PopTile>
        <PopTile label="PAR" tone="mint">{l.board.par}</PopTile>
        <PopTile label="TIME" tone="sky">{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</PopTile>
      </motion.div>
      <Card className="mt-4 text-left">
        <p className="mb-1 font-display text-lg font-bold">Your ladder</p>
        <p className="font-display font-bold uppercase tracking-widest text-violet-d">{l.path.join(' › ')}</p>
        {!net
          ? <Btn tone="white" className="mt-3 w-full" onClick={() => setNet(true)}>See the word network</Btn>
          : <div className="mt-3">
              <Network board={l.board} path={l.path} />
              <p className="mt-2 text-sm font-semibold text-body"><b className="text-mint-d">Mint</b>: every shortest ladder. <b className="text-violet-d">Violet</b>: yours. Each rung is one letter, and {diff(l.board.start, l.board.goal)} letters differ, so you can't beat {diff(l.board.start, l.board.goal)}.</p>
            </div>}
      </Card>
      <Btn className="mt-4 w-full" onClick={onAgain}>Next ladder</Btn>
    </div>
  )
}

// ---------- the page ----------

type Dir = 'climb' | 'flip' | 'two'
type Screen = 'play' | 'results' | 'home'

export default function LadderProto() {
  const [dir, setDir] = useState<Dir>('climb')
  const [style, setStyle] = useState<Style>('tap')
  const [lvl, setLvl] = useState<'3' | '4' | '5' | '6'>('4')
  const [screen, setScreen] = useState<Screen>('play')
  const [panel, setPanel] = useState<'none' | 'islands'>('none')
  const [hint, setHint] = useState(0)
  const board = BOARDS[lvl === '3' ? '3' : '4']
  const l = useLadder(board, dir === 'two')
  const input = useInput(l, style)

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setHint(0); l.reset() }, [board, dir])
  useEffect(() => {
    if (!l.solved) return
    l.top.forEach((_, i) => setTimeout(() => sfx.plink(i), 120 + i * 80))
    const t = setTimeout(() => setScreen('results'), 400 + l.path.length * 80)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [l.solved])

  const again = () => { l.reset(); setScreen('play'); setHint(0) }
  const good = () => { const n = bestNext(l); if (n) l.tryWord(n) }
  const waste = () => { const d = bfs(l.aim), now = d.get(l.front) ?? 0; const n = neighbours(l.front).find(w => (d.get(w) ?? 99) >= now); if (n) l.tryWord(n) }
  const hintText = () => {
    const d = bfs(l.aim).get(l.front), n = bestNext(l), at = n ? changedIndex(l.front, n) : -1
    return [
      `You are ${d} step${d === 1 ? '' : 's'} from the goal. Watch this number as you climb.`,
      at >= 0 ? `Look at letter ${at + 1}: change that one next.` : '',
      n ? `Pi would go to ${n.toUpperCase()}.` : '',
    ].slice(0, hint).filter(Boolean)
  }

  const Board = dir === 'climb' ? Climb : dir === 'flip' ? FlipBoard : TwoEnds

  return (
    <div className="mx-auto max-w-2xl pb-10">
      <PageTitle title="Ladder" sub="Prototype: change one letter at a time" back="/lab" />

      <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
        <Segmented value={dir} onChange={v => { setDir(v); setScreen('play') }} options={[{ v: 'climb', label: 'A Climb' }, { v: 'flip', label: 'B Flip' }, { v: 'two', label: 'C Two ends' }]} />
        <Segmented value={style} onChange={setStyle} options={[{ v: 'tap', label: 'Tap a tile' }, { v: 'type', label: 'Type word' }]} />
      </div>
      <div className="mb-4 flex flex-wrap justify-center gap-2">
        <Chip on={screen === 'play'} onClick={() => setScreen('play')}>Play</Chip>
        <Chip on={screen === 'results'} tone="mint" onClick={() => setScreen('results')}>Results</Chip>
        <Chip on={screen === 'home'} tone="pink" onClick={() => setScreen('home')}>Home card</Chip>
      </div>

      {screen === 'home' && (
        <div className="mx-auto grid max-w-sm gap-3">
          <p className="text-center text-sm font-bold text-muted">Proposed: a new "Words" row on Home, opened by a wide pink banner.</p>
          <motion.div whileTap={{ y: 4 }} className="rounded-3xl p-5 text-deep" style={{ background: PALETTE.pink[0], boxShadow: `0 6px 0 ${PALETTE.pink[1]}`, color: PALETTE.pink[2] }}>
            <div className="flex items-center gap-4">
              <LadderIcon size={40} />
              <div className="flex-1">
                <p className="font-display text-2xl font-bold">Ladder</p>
                <p className="font-semibold">Change one letter at a time</p>
              </div>
              <div className="flex flex-col gap-1">{['warm', 'ward', 'card', 'cold'].map((w, i) => (
                <span key={w} className="rounded-lg bg-white/70 px-1.5 text-center font-display text-xs font-bold uppercase tracking-widest" style={{ opacity: 1 - i * 0.15 }}>{w}</span>
              ))}</div>
            </div>
          </motion.div>
        </div>
      )}

      {screen === 'results' && (l.solved ? <Results l={l} onAgain={again} /> : (
        <Card className="mx-auto max-w-md text-center"><p className="font-semibold text-muted">Solve the board first, or press "Solve" in the moments panel.</p></Card>
      ))}

      {screen === 'play' && <>
        <div className="mb-2 flex justify-center">
          <Segmented value={lvl} onChange={setLvl} options={[{ v: '3', label: '3' }, { v: '4', label: '4' }, { v: '5', label: '5' }, { v: '6', label: '6' }]} />
        </div>
        <p className="mb-3 text-center text-sm font-bold text-muted">
          {board.len}-letter words · par {board.par}{(lvl === '5' || lvl === '6') && ' · (prototype only has 3 and 4-letter boards)'}
        </p>

        <div className="mx-auto mb-3 flex max-w-sm items-center justify-between rounded-2xl bg-card px-3 py-2 shadow-[0_4px_0_var(--color-side)]">
          <ParPips steps={l.steps} par={board.par} />
          <Clock t0={l.t0} stop={l.solved} />
        </div>

        <Board l={l} input={input} />
        <FlashLine l={l} />
        {style === 'tap' && !l.solved && <p className="text-center text-xs font-bold text-muted">{input.sel === null ? 'Tap a letter to change it' : `Pick a new letter ${input.sel + 1}`}</p>}
        <Keys input={input} disabled={l.solved} />

        <div className="mx-auto mt-4 flex max-w-sm gap-2">
          <Btn tone="white" depth={5} className="flex-1 text-base" onClick={l.undo}>Undo</Btn>
          <HoldBtn onDone={() => { setHint(h => Math.min(3, h + 1)); l.react('encourage') }} disabled={l.steps === 0 || hint >= 3}>
            {hint === 0 ? 'Hold for a hint' : hint < 3 ? 'Next hint' : 'No more hints'}
          </HoldBtn>
        </div>
        <AnimatePresence>
          {hint > 0 && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mx-auto mt-3 max-w-sm">
              <Card tone="sun" className="text-sm font-bold">{hintText().map((t, i) => <p key={i}>{i + 1}. {t}</p>)}</Card>
            </motion.div>
          )}
        </AnimatePresence>
      </>}

      {/* moments panel */}
      <Card className="mx-auto mt-8 max-w-md">
        <p className="mb-2 font-display text-lg font-bold">Moments (prototype controls)</p>
        <div className="flex flex-wrap gap-2">
          <Chip on={false} tone="mint" onClick={() => { setScreen('play'); good() }}>Good step</Chip>
          <Chip on={false} tone="coral" onClick={() => { setScreen('play'); l.tryWord(l.front.slice(0, -1) + (l.front.endsWith('q') ? 'x' : 'q')) }}>Not a word</Chip>
          <Chip on={false} tone="orange" onClick={() => { setScreen('play'); l.tryWord([...l.front].map((c, i) => i < 2 ? (c === 'z' ? 'y' : 'z') : c).join('')) }}>Two letters</Chip>
          <Chip on={false} tone="lilac" onClick={() => { setScreen('play'); waste() }}>Waste a step</Chip>
          <Chip on={false} tone="sun" onClick={() => { setScreen('play'); const run = () => { const n = bestNext(l); if (n) l.tryWord(n) }; run() }}>Solve (one at a time)</Chip>
          <Chip on={false} tone="sky" onClick={() => setPanel(p => p === 'islands' ? 'none' : 'islands')}>Can't be done reveal</Chip>
          <Chip on={false} tone="violet" onClick={() => proto.flap(0)}>Play "flap"</Chip>
          <Chip on={false} onClick={again}>Start over</Chip>
        </div>
        {panel === 'islands' && (
          <div className="mt-3">
            <Islands />
            <p className="mt-1 text-sm font-semibold text-body">Proposed proof for a "Can't be done" board: IDEA has no word one letter away, so it's an island, and no ladder can leave it. The islands slide apart and the broken bridge flashes coral, with <code>sfx.proved</code>.</p>
            <Btn tone="white" className="mt-2 w-full text-base" onClick={() => sfx.proved()}>Play proved</Btn>
          </div>
        )}
      </Card>
    </div>
  )
}
