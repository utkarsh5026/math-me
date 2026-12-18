import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { Btn, Card, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import Mascot, { usePi } from '../components/Mascot'
import { blast } from '../components/Celebrate'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'

/**
 * Pi cheats, prototype. Pi hides one word from the table and says how many
 * letters of your guess sit in the right spot. After every answer Pi may swap
 * its word for any other that fits every answer so far, so it never lies but
 * always dodges. You win by cornering it: one word left, and you guess it.
 *
 * Three looks, one fake board. The tiny engine below is throwaway (exact
 * minimax over this one board); the real one goes in src/lib/picheats.ts when
 * the mode is built.
 */

// ---------- throwaway engine (one fixed board) ----------

const BOARD = ['cake', 'cane', 'cape', 'lake', 'lane', 'make', 'take', 'tape']
const N = BOARD[0].length

const score = (a: string, b: string) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] === b[i]) n++; return n }

/** The words still in play, grouped by what Pi would answer to `g`, smallest answer first. */
function split(g: string, left: string[]): [number, string[]][] {
  const m = new Map<number, string[]>()
  for (const w of left) { const f = score(g, w); const b = m.get(f); if (b) b.push(w); else m.set(f, [w]) }
  return [...m.entries()].sort((a, b) => a[0] - b[0])
}

const memo = new Map<string, number>()
/** Exact fewest guesses that force a win from `left`, whatever Pi answers. Any board word may be guessed, even one already out. */
function cost(left: string[]): number {
  if (left.length === 1) return 1
  const key = left.join(',')
  const hit = memo.get(key)
  if (hit !== undefined) return hit
  let best = Infinity
  for (const g of BOARD) {
    const s = split(g, left)
    if (s.length === 1 && s[0][0] !== N) continue
    best = Math.min(best, 1 + Math.max(...s.map(([f, ws]) => (f === N ? 0 : cost(ws)))))
  }
  memo.set(key, best)
  return best
}
const PAR = cost(BOARD)

interface Turn { g: string; f: number; groups: [number, string[]][]; kept: string[]; switched: boolean }

/** Pi's answer: the group that keeps you guessing longest, then the biggest, then any. */
function answer(g: string, left: string[]) {
  const groups = split(g, left)
  const val = ([f, ws]: [number, string[]]) => (f === N ? 0 : cost(ws))
  const top = Math.max(...groups.map(val))
  const best = groups.filter(x => val(x) === top)
  const big = Math.max(...best.map(x => x[1].length))
  const pick = best.filter(x => x[1].length === big)
  const [f, kept] = pick[Math.floor(Math.random() * pick.length)]
  return { f, kept, groups }
}

const any = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)]

function useGame() {
  const [left, setLeft] = useState(BOARD)
  const [turns, setTurns] = useState<Turn[]>([])
  const [secret, setSecret] = useState(() => any(BOARD))
  const caught = turns.at(-1)?.f === N
  const guess = (g: string): Turn | null => {
    if (caught) return null
    const { f, kept, groups } = answer(g, left)
    const switched = !kept.includes(secret)
    if (switched) setSecret(any(kept))
    const t = { g, f, groups, kept, switched }
    setLeft(kept)
    setTurns(ts => [...ts, t])
    return t
  }
  const reset = () => { setLeft(BOARD); setTurns([]); setSecret(any(BOARD)) }
  const switches = turns.filter(t => t.switched).length
  const stars = turns.length <= PAR ? 3 : turns.length === PAR + 1 ? 2 : 1
  return { left, turns, caught, guess, reset, switches, stars, secret }
}
type Game = ReturnType<typeof useGame>

// ---------- proposed sounds (move into sfx when built) ----------

let ctx: AudioContext | null = null
const ac = () => (ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)())
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.18, to?: number) {
  const c = ac(), o = c.createOscillator(), g = c.createGain()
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
const on = () => { try { return getData().sound } catch { return false } }
const snd = {
  /** Pi says its number: that many soft ticks rising a major third each, or one low bonk for zero. */
  count(n: number) { if (!on()) return; if (n === 0) tone(220, 0, 0.16, 'triangle', 0.12, 150); else for (let i = 0; i < n; i++) tone(660 * Math.pow(2, (i * 4) / 12), i * 0.07, 0.07, 'triangle', 0.09) },
  /** Pi swaps its word: a quick sine swish up, then a triangle flick down. */
  dodge() { if (!on()) return; tone(700, 0, 0.07, 'sine', 0.1, 1300); tone(1300, 0.07, 0.11, 'triangle', 0.08, 600) },
  /** A word drops out: a soft falling pip. */
  out() { if (!on()) return; tone(540, 0, 0.1, 'sine', 0.06, 330) },
  /** Pi is cornered: a sliding sawtooth "uh-oh" before the usual win. */
  caught() { if (!on()) return; tone(880, 0, 0.3, 'sawtooth', 0.05, 260); window.setTimeout(() => sfx.win(), 330) },
  /** Jars: a word lands in its jar, pitch by the jar's number. */
  drop(f: number) { if (!on()) return; tone(392 * Math.pow(2, (f * 3) / 12), 0, 0.08, 'sine', 0.1, 520 * Math.pow(2, (f * 3) / 12)) },
  /** Jars: Pi grabs a jar, a low square click and a bright pop. */
  grab() { if (!on()) return; tone(300, 0, 0.08, 'square', 0.05, 480); tone(980, 0.08, 0.12, 'triangle', 0.1) },
}

// ---------- shared pieces ----------

const NUM = ['zero', 'one', 'two', 'three', 'four']
const LINES: Record<number, string[]> = {
  0: ['Zero. Not one letter.', 'Nothing! Totally nothing.'],
  1: ['Just one. Hee hee.', 'One letter. Only one.'],
  2: ['Two. Honest two.', 'Two letters. Promise.'],
  3: ['Three! So close. Or are you?', 'Three. Ooh, warm.'],
}
const lineFor = (t: Turn) => any(LINES[t.f]) + (t.switched ? ' (I may have swapped.)' : '')

function Bubble({ children }: { children: ReactNode }) {
  return (
    <motion.div key={String(children)} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 24 }}
      className="relative max-w-[15rem] rounded-2xl bg-card px-3.5 py-2 text-sm font-bold text-ink shadow-[0_3px_0_var(--color-side)]">
      {children}
      <span className="absolute -left-1.5 top-4 h-3 w-3 rotate-45 bg-card" />
    </motion.div>
  )
}

function Letters({ w, hot, size = 'md' }: { w: string; hot?: boolean[]; size?: 'sm' | 'md' }) {
  const box = size === 'sm' ? 'h-6 w-6 text-sm rounded-md' : 'h-8 w-8 text-lg rounded-lg'
  return (
    <span className="inline-flex gap-1">
      {w.split('').map((c, i) => (
        <span key={i} className={`grid ${box} place-items-center font-display font-bold uppercase ${hot?.[i] ? 'bg-sun text-deep' : 'bg-soft text-ink'}`}>{c}</span>
      ))}
    </span>
  )
}

function NumChip({ f, big }: { f: number; big?: boolean }) {
  const [face, side] = f === N ? PALETTE.mint : PALETTE.sun
  return (
    <motion.span initial={{ scale: 0.3, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 16 }}
      className={`num grid shrink-0 place-items-center rounded-full font-display font-bold text-deep ${big ? 'h-14 w-14 text-3xl' : 'h-8 w-8 text-lg'}`}
      style={{ background: face, boxShadow: `0 ${big ? 4 : 3}px 0 ${side}` }}>{f}</motion.span>
  )
}

function Score({ game }: { game: Game }) {
  const n = game.turns.length
  return (
    <div className="flex items-center gap-2 text-sm font-extrabold">
      <span className="num rounded-full bg-card px-3 py-1 shadow-[0_3px_0_var(--color-side)]">Guesses {n}</span>
      <span className={`num rounded-full px-3 py-1 ${n > PAR ? 'bg-coral-l text-bad' : 'bg-[light-dark(#fff3d1,#3a2d0d)] text-[light-dark(#8a5a00,#ffd36b)]'}`}>Par {PAR}</span>
      <span className="num rounded-full bg-card px-3 py-1 text-muted shadow-[0_3px_0_var(--color-side)]">{game.left.length} left</span>
    </div>
  )
}

function Caught({ game }: { game: Game }) {
  return (
    <motion.div initial={{ y: 30, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 22 }}>
      <Card tone="mint" className="mt-4 text-center">
        <div className="font-display text-2xl font-bold">Caught Pi!</div>
        <div className="mt-1 text-3xl tracking-widest">{'★'.repeat(game.stars)}<span className="opacity-30">{'★'.repeat(3 - game.stars)}</span></div>
        <p className="mt-1 font-bold">
          {game.turns.length} guesses, par {PAR}. Pi swapped its word {game.switches} {game.switches === 1 ? 'time' : 'times'}.
        </p>
        <Btn tone="white" className="mt-3" onClick={game.reset}>Play again</Btn>
      </Card>
    </motion.div>
  )
}

/** Shared reactions to a turn: sound, Pi, buzz, confetti. */
function useTurnFx() {
  const [pi, react] = usePi('smug')
  const [say, setSay] = useState('I picked a word from these. Try to catch me!')
  const after = (t: Turn | null, game: Game) => {
    if (!t) return
    if (t.f === N) { snd.caught(); react('deflated'); setSay('Hey! You cornered me!'); buzz(80); window.setTimeout(() => blast(game.turns.length + 1 <= PAR ? 1.2 : 0.7), 300); return }
    snd.count(t.f)
    if (t.switched) window.setTimeout(() => snd.dodge(), 420)
    if (t.kept.length < t.groups.reduce((n, g) => n + g[1].length, 0)) window.setTimeout(() => snd.out(), 700)
    react(t.switched ? 'giggle' : 'shrug')
    setSay(lineFor(t))
  }
  return { pi, say, setSay, after }
}

// ---------- A: Cards ----------

function Cards({ game }: { game: Game }) {
  const { pi, say, after } = useTurnFx()
  const [swap, setSwap] = useState(0)
  const said = new Map(game.turns.map(t => [t.g, t.f]))
  const onGuess = (w: string) => { const t = game.guess(w); after(t, game); if (t?.switched) window.setTimeout(() => setSwap(s => s + 1), 420) }

  return (
    <div>
      <div className="flex items-center gap-2">
        <div className="relative">
          <Mascot {...pi} size={92} />
          <motion.div key={swap} initial={swap ? { rotateY: 90, x: -14, rotate: -20 } : false} animate={{ rotateY: 0, x: 0, rotate: 12 }}
            transition={{ type: 'spring', stiffness: 420, damping: 18 }}
            className="absolute -right-3 bottom-2 grid h-12 w-9 place-items-center rounded-lg font-display text-xl font-bold text-white"
            style={{ background: 'repeating-linear-gradient(45deg,#ff8fb8 0 6px,#d65a8a 6px 12px)', boxShadow: '0 3px 0 #a83b66' }}>
            {game.caught ? <span className="text-[11px] uppercase">{game.secret}</span> : '?'}
          </motion.div>
        </div>
        <div className="ml-3"><Bubble>{say}</Bubble></div>
      </div>
      <div className="my-3"><Score game={game} /></div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {BOARD.map(w => {
          const live = game.left.includes(w)
          return (
            <AnimatePresence key={w} mode="wait" initial={false}>
              <motion.button key={live ? 'up' : 'down'} type="button" onClick={() => onGuess(w)} disabled={game.caught}
                initial={{ rotateY: 90 }} animate={{ rotateY: 0 }} exit={{ rotateY: -90 }} transition={{ duration: 0.16 }}
                whileTap={{ y: 3 }}
                className="relative flex h-20 flex-col items-center justify-center rounded-2xl"
                style={live
                  ? { background: 'var(--color-card)', boxShadow: '0 5px 0 var(--color-side)', border: '2px solid var(--color-line)' }
                  : { background: 'repeating-linear-gradient(45deg,var(--color-soft) 0 8px,var(--color-line) 8px 16px)', boxShadow: '0 3px 0 var(--color-side)' }}>
                <span className={live ? '' : 'opacity-40'}><Letters w={w} size="sm" /></span>
                {!live && <span className="mt-1 text-[10px] font-extrabold uppercase tracking-wider text-muted">out · still a probe</span>}
                {said.has(w) && <span className="absolute -right-2 -top-2"><NumChip f={said.get(w)!} /></span>}
              </motion.button>
            </AnimatePresence>
          )
        })}
      </div>

      <Log game={game} />
      {game.caught && <Caught game={game} />}
    </div>
  )
}

function Log({ game }: { game: Game }) {
  if (!game.turns.length) return null
  return (
    <div className="mt-4 grid gap-2">
      {game.turns.map((t, i) => (
        <motion.div key={i} initial={{ x: -20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} className="flex items-center gap-3 rounded-2xl bg-card px-3 py-2 shadow-[0_3px_0_var(--color-side)]">
          <span className="num w-5 text-sm font-extrabold text-muted">{i + 1}</span>
          <Letters w={t.g} size="sm" />
          <NumChip f={t.f} />
          <span className="text-xs font-bold text-muted">{t.f === N ? 'caught!' : `${t.kept.length} still fit`}{t.switched ? ' · Pi swapped' : ''}</span>
        </motion.div>
      ))}
    </div>
  )
}

// ---------- B: Line-up ----------

const SUSPECT_TONES: Tone[] = ['pink', 'sky', 'sun', 'lime', 'orange', 'lilac', 'mint', 'coral']

function Suspect({ w, tone, live, last, onTap, off }: { w: string; tone: Tone; live: boolean; last?: Turn; onTap: () => void; off: boolean }) {
  const [face, side] = PALETTE[tone]
  const hot = last ? w.split('').map((c, i) => c === last.g[i]) : undefined
  const fits = last ? score(w, last.g) : null
  return (
    <motion.button type="button" onClick={onTap} disabled={off} whileTap={{ scale: 0.94 }} className="relative flex flex-col items-center">
      <motion.div animate={live ? { scaleY: 1, y: 0, opacity: 1 } : { scaleY: 0.72, y: 10, opacity: 0.5 }} transition={{ type: 'spring', stiffness: 420, damping: 16 }}
        className="relative h-14 w-14 origin-bottom rounded-t-[1.75rem] rounded-b-xl" style={{ background: live ? face : 'var(--color-line)', boxShadow: `0 4px 0 ${live ? side : 'var(--color-side)'}` }}>
        <span className="absolute left-3 top-4 grid h-3.5 w-3.5 place-items-center rounded-full bg-white"><span className="h-2 w-2 rounded-full bg-[#2a1f5c]" /></span>
        <span className="absolute right-3 top-4 grid h-3.5 w-3.5 place-items-center rounded-full bg-white"><span className="h-2 w-2 rounded-full bg-[#2a1f5c]" /></span>
        {!live && <span className="absolute inset-x-3.5 top-[1.15rem] h-1 rounded bg-[#2a1f5c]" />}
      </motion.div>
      <div className="relative z-10 -mt-1 rounded-xl bg-card px-1.5 py-1 shadow-[0_3px_0_var(--color-side)]"><Letters w={w} size="sm" hot={live ? hot : undefined} /></div>
      {last && live && fits !== null && (
        <span className="mt-1 flex gap-0.5">{Array.from({ length: N }, (_, i) => <span key={i} className={`h-1.5 w-1.5 rounded-full ${i < fits ? 'bg-sun' : 'bg-line'}`} />)}</span>
      )}
      <AnimatePresence>
        {!live && (
          <motion.span initial={{ scale: 2.2, opacity: 0, rotate: -30 }} animate={{ scale: 1, opacity: 1, rotate: -14 }} transition={{ type: 'spring', stiffness: 500, damping: 14 }}
            className="absolute top-3 rounded-md border-2 border-coral bg-card px-1.5 font-display text-xs font-bold uppercase text-bad">nope</motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  )
}

function Lineup({ game }: { game: Game }) {
  const { pi, say, after } = useTurnFx()
  const last = game.turns.at(-1)
  return (
    <div>
      <div className="flex items-center gap-2">
        <Mascot {...pi} size={92} />
        <div className="ml-1"><Bubble>{say}</Bubble></div>
      </div>
      <div className="my-3"><Score game={game} /></div>
      <AnimatePresence mode="wait">
        {last && !game.caught && (
          <motion.div key={game.turns.length} initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}
            className="mb-4 flex items-center justify-center gap-3 rounded-2xl bg-soft px-3 py-2.5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-muted">You asked</span>
            <Letters w={last.g} />
            <span className="text-xs font-extrabold uppercase tracking-wider text-muted">Pi says</span>
            <NumChip f={last.f} big />
          </motion.div>
        )}
      </AnimatePresence>
      <div className="grid grid-cols-4 gap-x-2 gap-y-5 rounded-3xl bg-card px-2 pb-4 pt-5 shadow-[0_5px_0_var(--color-side)]">
        {BOARD.map((w, i) => (
          <Suspect key={w} w={w} tone={SUSPECT_TONES[i]} live={game.left.includes(w)} last={last} off={game.caught} onTap={() => after(game.guess(w), game)} />
        ))}
      </div>
      <p className="mt-2 text-center text-xs font-bold text-muted">Yellow letters match your last guess in place. The dots count them.</p>
      {game.caught && <Caught game={game} />}
    </div>
  )
}

// ---------- C: Jars ----------

type Phase = { kind: 'pick' } | { kind: 'sort' | 'keep'; t: Turn }

function Chip({ w, out, small }: { w: string; out?: boolean; small?: boolean }) {
  return (
    <motion.span layoutId={`jar-${w}`} transition={{ type: 'spring', stiffness: 380, damping: 26 }}
      className={`relative inline-flex rounded-xl px-1.5 py-1 ${out ? 'bg-soft opacity-50' : 'bg-card shadow-[0_3px_0_var(--color-side)]'}`}>
      <Letters w={w} size="sm" />
      {out && !small && <span className="absolute inset-x-1 top-1/2 h-0.5 -rotate-6 rounded bg-bad" />}
    </motion.span>
  )
}

function Jars({ game }: { game: Game }) {
  const { pi, say, setSay, after } = useTurnFx()
  const [phase, setPhase] = useState<Phase>({ kind: 'pick' })
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms))

  const onGuess = (w: string) => {
    if (phase.kind !== 'pick') return
    const t = game.guess(w)
    if (!t) return
    if (t.f === N) { after(t, game); return }
    setPhase({ kind: 'sort', t })
    setSay('Let me sort these by my answer...')
    t.groups.forEach(([f], i) => later(120 + i * 110, () => snd.drop(f)))
    later(1150, () => { setPhase({ kind: 'keep', t }); snd.grab(); after(t, game) })
    later(2300, () => setPhase({ kind: 'pick' }))
  }

  const sorting = phase.kind !== 'pick' ? phase.t : null
  const inJars = new Set(sorting ? sorting.groups.flatMap(g => g[1]) : [])
  const shelf = BOARD.filter(w => !inJars.has(w))

  return (
    <div>
      <div className="flex items-center gap-2">
        <Mascot {...pi} size={92} />
        <div className="ml-1"><Bubble>{say}</Bubble></div>
      </div>
      <div className="my-3"><Score game={game} /></div>
      <LayoutGroup>
        <div className="rounded-3xl bg-card p-3 shadow-[0_5px_0_var(--color-side)]">
          <div className="mb-2 text-xs font-extrabold uppercase tracking-wider text-muted">{sorting ? 'Not in play' : 'Tap a word to guess it'}</div>
          <div className="flex min-h-9 flex-wrap gap-2">
            {shelf.map(w => (
              <button key={w} type="button" onClick={() => onGuess(w)} disabled={game.caught || !!sorting} className="disabled:cursor-default">
                <Chip w={w} out={!game.left.includes(w) && !inJars.has(w)} />
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 flex min-h-40 items-end justify-center gap-2">
          {sorting && sorting.groups.map(([f, ws]) => {
            const kept = phase.kind === 'keep' && f === sorting.f
            const dumped = phase.kind === 'keep' && !kept
            return (
              <motion.div key={f} initial={{ y: 30, opacity: 0 }} animate={{ y: kept ? -8 : 0, opacity: dumped ? 0.4 : 1, scale: kept ? 1.06 : 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 20 }} className="flex w-24 flex-col items-center">
                {kept && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="mb-1 rounded-full bg-pink px-2 py-0.5 text-[11px] font-extrabold text-deep">Pi keeps these</motion.span>}
                <div className="num -mb-1 rounded-t-xl bg-sun px-4 py-0.5 font-display text-lg font-bold text-deep shadow-[0_2px_0_#d99a00]">{f}</div>
                <div className="flex min-h-24 w-full flex-col items-center justify-end gap-1 rounded-b-3xl rounded-t-lg border-4 border-line bg-soft p-1.5"
                  style={kept ? { borderColor: '#ff8fb8' } : undefined}>
                  {ws.map(w => <Chip key={w} w={w} small />)}
                </div>
                <div className="mt-1 text-[11px] font-extrabold text-muted">{ws.length} {ws.length === 1 ? 'word' : 'words'}</div>
              </motion.div>
            )
          })}
          {!sorting && !game.caught && (
            <p className="max-w-xs text-center text-sm font-bold text-muted">
              Your guess sorts the words into jars by Pi's answer. Pi always keeps the jar that helps you least, so aim for even jars.
            </p>
          )}
        </div>
      </LayoutGroup>
      <Log game={game} />
      {game.caught && <Caught game={game} />}
    </div>
  )
}

// ---------- page ----------

const LOOKS = { cards: 'Cards', lineup: 'Line-up', jars: 'Jars' } as const
type Look = keyof typeof LOOKS

export default function PiCheatsProto() {
  const [look, setLook] = useState<Look>('jars')
  const game = useGame()
  const pick = (l: Look) => { setLook(l); game.reset() }
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Pi cheats" sub="Pi hides a word and dodges your guesses. It never lies. Corner it." back="/lab" />
      <div className="mb-4"><Segmented value={look} onChange={pick} options={(Object.keys(LOOKS) as Look[]).map(v => ({ v, label: LOOKS[v] }))} /></div>
      <p className="mb-4 text-sm font-semibold text-muted">
        Pi says how many letters of your guess sit in the right spot ({NUM[2]} for CAKE vs LANE). After each answer Pi may swap to any word that still fits. Out words stay tappable: a good probe can split better.
      </p>
      {look === 'cards' && <Cards key="cards" game={game} />}
      {look === 'lineup' && <Lineup key="lineup" game={game} />}
      {look === 'jars' && <Jars key="jars" game={game} />}

      <Card className="mt-8">
        <div className="mb-2 font-display text-lg font-bold">Proposed sounds</div>
        <div className="flex flex-wrap gap-2">
          <Btn tone="sun" depth={4} className="!px-3 !py-2 !text-sm" onClick={() => snd.count(0)}>Pi says 0</Btn>
          <Btn tone="sun" depth={4} className="!px-3 !py-2 !text-sm" onClick={() => snd.count(3)}>Pi says 3</Btn>
          <Btn tone="pink" depth={4} className="!px-3 !py-2 !text-sm" onClick={() => snd.dodge()}>Pi swaps</Btn>
          <Btn tone="lilac" depth={4} className="!px-3 !py-2 !text-sm" onClick={() => snd.out()}>Word out</Btn>
          <Btn tone="mint" depth={4} className="!px-3 !py-2 !text-sm" onClick={() => snd.caught()}>Caught</Btn>
          <Btn tone="sky" depth={4} className="!px-3 !py-2 !text-sm" onClick={() => [0, 1, 2].forEach((f, i) => window.setTimeout(() => snd.drop(f), i * 110))}>Jar drops</Btn>
          <Btn tone="orange" depth={4} className="!px-3 !py-2 !text-sm" onClick={() => snd.grab()}>Pi grabs</Btn>
        </div>
        <p className="mt-2 text-xs font-bold text-muted">All synthesized like sound.ts, and they follow the sound toggle.</p>
      </Card>
    </div>
  )
}
