import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PALETTE, PageTitle, Segmented } from '../components/ui'
import Mascot, { type Mood } from '../components/Mascot'
import { getData } from '../lib/storage'

/**
 * Cut prototype (ROADMAP Phase 3 row 13, Hackenbush): a duel against Pi over a
 * drawing that stands on the ground. Your sticks are sun yellow, Pi's are violet,
 * and each of you may only cut your own. Whatever is no longer joined to the
 * ground falls off. Whoever can't cut on their turn loses.
 *
 * The idea to discover: every drawing is worth a number. A stalk of your sticks
 * is worth +1 per stick, one of Pi's −1, and a yours-then-Pi's stalk +½, so
 * separate pieces add like numbers, fractions included. "Show the numbers"
 * labels each piece and adds them up; that is the reveal after a duel.
 *
 * To keep it apart from Nim: the boards are pictures (a flower, a person, a
 * house), not heaps; while you aim, Pi's line says how many of yours and of
 * Pi's a cut would drop (cut under Pi's sticks to take them down with yours);
 * and who starts doesn't decide the duel. Every board is worth more than 0, so
 * you can win even when Pi starts, and Rematch swaps who goes first.
 *
 * Three looks share one engine: A Candy canes on a cake (cut pieces tumble off),
 * B Balloons on ribbons (cut pieces float away and pop), C Sketchbook (marker
 * strokes on a dotted page, with a number line under the drawing that slides
 * after every cut). Fake boards only: nothing here writes to storage or awards
 * XP. Sounds are a local Web Audio helper in the style of src/lib/sound.ts;
 * they move into `sfx` once the mode is built.
 */

// ---------- proposed sounds (local helper, same style as src/lib/sound.ts) ----------
let ctx: AudioContext | null = null
const ac = () => (ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)())
const on = () => { try { return getData().sound } catch { return false } }

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.18, to?: number) {
  const c = ac()
  const o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.005)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start)
  o.stop(c.currentTime + start + dur + 0.02)
}

const snd = {
  /** Your cut: two quick bright clicks, like scissor blades closing. */
  snip() { if (!on()) return; tone(2400, 0, 0.025, 'triangle', 0.09); tone(1700, 0.045, 0.04, 'triangle', 0.08, 1300) },
  /** Pi's cut: the same snip, a fifth lower, so you can hear whose turn it was. */
  piSnip() { if (!on()) return; tone(1600, 0, 0.025, 'triangle', 0.08); tone(1130, 0.045, 0.04, 'triangle', 0.07, 870) },
  /** Look A: the loose sticks clatter down, one knock per stick, each lower. */
  tumble(n: number) { if (!on()) return; for (let k = 0; k < Math.min(n, 6); k++) tone(520 - k * 55, 0.08 + k * 0.07, 0.09, 'triangle', 0.08, 260 - k * 20) },
  /** Look B: a soft rising whistle as the ribbons float away. */
  float() { if (!on()) return; tone(480, 0, 0.7, 'sine', 0.05, 1150) },
  /** Look B: a balloon pops at the top. */
  pop() { if (!on()) return; tone(900, 0, 0.05, 'square', 0.06, 120); tone(2600, 0, 0.02, 'triangle', 0.04) },
  /** Look C: a soft "fff" as the strokes rub out. */
  dust() { if (!on()) return; tone(320, 0, 0.16, 'sine', 0.06, 170); tone(3200, 0.02, 0.04, 'triangle', 0.02) },
  /** Look C: the number line marker settles on its new spot. */
  tick() { if (!on()) return; tone(1320, 0, 0.03, 'sine', 0.06) },
  /** You made the last cut: a short climb. */
  win() { if (!on()) return; [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.09, 0.22, 'triangle', 0.1)) },
  /** Pi made the last cut: three steps down. */
  lose() { if (!on()) return; [587.33, 493.88, 392].forEach((f, i) => tone(f, i * 0.14, 0.26, 'sine', 0.09, f * 0.97)) },
}
const buzz = (ms: number) => { try { navigator.vibrate?.(ms) } catch { /* not supported */ } }

// ---------- boards and the engine ----------
type Who = 'you' | 'pi'
type Pt = { x: number; y: number; ground?: boolean }
type Edge = { a: number; b: number; who: Who }
type Board = { nodes: Pt[]; edges: Edge[] }
const G = 250 // the ground line in the 360 × 290 drawing

const pt = (x: number, y: number, ground = false): Pt => (ground ? { x, y, ground } : { x, y })
const stick = (a: number, b: number, who: Who): Edge => ({ a, b, who })

/**
 * Pictures, not heaps, so it never looks like Nim. Every board is worth more
 * than 0, so you win whoever starts: unlike Nim, going first or second doesn't
 * decide it, the drawing's number does.
 */
const BOARDS: Record<'Flower' | 'Person' | 'House', Board> = {
  // A stem of yours with Pi's leaves on it: cut low and Pi's leaves fall too. Worth ⅜.
  Flower: {
    nodes: [pt(180, G, true), pt(180, 190), pt(180, 130), pt(180, 85), pt(125, 160), pt(235, 160), pt(145, 55), pt(215, 55)],
    edges: [stick(0, 1, 'you'), stick(1, 2, 'you'), stick(2, 3, 'pi'), stick(1, 4, 'pi'), stick(1, 5, 'pi'), stick(3, 6, 'pi'), stick(3, 7, 'you')],
  },
  // Two legs on the ground (cut one and it still stands) and a head that is a loop, arms up. Worth ½.
  Person: {
    nodes: [pt(140, G, true), pt(220, G, true), pt(180, 185), pt(180, 120), pt(125, 95), pt(235, 95), pt(160, 75), pt(200, 75)],
    edges: [stick(0, 2, 'you'), stick(1, 2, 'pi'), stick(2, 3, 'you'), stick(3, 4, 'pi'), stick(3, 5, 'you'), stick(3, 6, 'pi'), stick(3, 7, 'pi'), stick(6, 7, 'you')],
  },
  // A house with a roof (a loop) and a stalk beside it. Worth ½.
  House: {
    nodes: [pt(70, G, true), pt(170, G, true), pt(70, 170), pt(170, 170), pt(120, 110), pt(280, G, true), pt(280, 180), pt(280, 110), pt(280, 50)],
    edges: [stick(0, 2, 'you'), stick(1, 3, 'pi'), stick(2, 3, 'you'), stick(2, 4, 'pi'), stick(3, 4, 'pi'), stick(5, 6, 'you'), stick(6, 7, 'you'), stick(7, 8, 'pi')],
  },
}
type BoardName = keyof typeof BOARDS

const has = (mask: number, i: number) => (mask & (1 << i)) !== 0
const full = (b: Board) => (1 << b.edges.length) - 1

/** The sticks in `mask` still joined to the ground (through other sticks in `mask`). */
function standing(b: Board, mask: number): number {
  const adj: number[][] = b.nodes.map(() => [])
  b.edges.forEach((e, i) => { if (has(mask, i)) { adj[e.a].push(e.b); adj[e.b].push(e.a) } })
  const seen = b.nodes.map(n => !!n.ground)
  const todo = b.nodes.flatMap((n, i) => (n.ground ? [i] : []))
  while (todo.length) { const v = todo.pop()!; for (const w of adj[v]) if (!seen[w]) { seen[w] = true; todo.push(w) } }
  let out = 0
  b.edges.forEach((e, i) => { if (has(mask, i) && (seen[e.a] || seen[e.b])) out |= 1 << i })
  return out
}

/** The simplest number strictly between lo and hi (lo < hi; either may be infinite). */
function simplest(lo: number, hi: number): number {
  if (lo < 0 && hi > 0) return 0
  if (hi <= 0) return -simplest(-hi, -lo)
  const n = Math.floor(lo) + 1
  if (n < hi) return n
  for (let d = 2; ; d *= 2) { const k = Math.floor(lo * d) + 1; if (k / d < hi) return k / d }
}

/** The drawing's value: above 0 you win whoever starts, below 0 Pi does, at 0 whoever moves loses. */
function value(b: Board, mask: number, memo: Map<number, number>): number {
  const hit = memo.get(mask)
  if (hit !== undefined) return hit
  let lo = -Infinity, hi = Infinity
  b.edges.forEach((e, i) => {
    if (!has(mask, i)) return
    const v = value(b, standing(b, mask & ~(1 << i)), memo)
    if (e.who === 'you') lo = Math.max(lo, v); else hi = Math.min(hi, v)
  })
  const v = simplest(lo, hi)
  memo.set(mask, v)
  return v
}

/** Separate pieces: sticks joined through a point above the ground. */
function pieces(b: Board, mask: number): number[] {
  const out: number[] = []
  let left = mask
  while (left) {
    const first = Math.log2(left & -left)
    let piece = 1 << first, grew = true
    while (grew) {
      grew = false
      b.edges.forEach((e, i) => {
        if (!has(left, i) || has(piece, i)) return
        const touch = b.edges.some((f, j) => has(piece, j) && [f.a, f.b].some(n => !b.nodes[n].ground && (n === e.a || n === e.b)))
        if (touch) { piece |= 1 << i; grew = true }
      })
    }
    out.push(piece); left &= ~piece
  }
  return out
}

/** ½, −1, 1½, ¼, 3/8 … */
function fmt(v: number, sign = true): string {
  if (v === 0) return '0'
  const s = v < 0 ? '−' : sign ? '+' : ''
  const a = Math.abs(v), n = Math.floor(a), f = a - n
  const frac = f === 0 ? '' : f === 0.5 ? '½' : f === 0.25 ? '¼' : f === 0.75 ? '¾' : (() => { let d = 1; while ((f * d) % 1) d *= 2; return `${f * d}/${d}` })()
  return `${s}${n === 0 && frac ? '' : n}${frac && n && frac.includes('/') ? ' ' : ''}${frac}`
}

const canMove = (b: Board, mask: number, who: Who) => b.edges.some((e, i) => has(mask, i) && e.who === who)
const MEMOS = new Map<Board, Map<number, number>>()
const memoOf = (b: Board) => { let m = MEMOS.get(b); if (!m) MEMOS.set(b, (m = new Map())); return m }
const count = (b: Board, mask: number, who: Who) => b.edges.filter((e, i) => has(mask, i) && e.who === who).length

// ---------- looks ----------
type Look = 'A' | 'B' | 'C'
const LOOKS: { v: Look; label: string }[] = [{ v: 'A', label: 'A · Candy' }, { v: 'B', label: 'B · Balloons' }, { v: 'C', label: 'C · Sketch' }]
const [SUN, SUN_D] = PALETTE.sun, [VIO, VIO_D] = PALETTE.violet
const FACE: Record<Who, [string, string]> = { you: [SUN, SUN_D], pi: [VIO, VIO_D] }
const W = 360, H = 290

type Falling = { key: number; mask: number }

export default function CutProto() {
  const reduce = useReducedMotion()
  const [look, setLook] = useState<Look>('B')
  const [name, setName] = useState<BoardName>('Person')
  const board = BOARDS[name]
  const memo = memoOf(board)
  // Timers fire after a re-render, so they read the board from a ref, never a stale closure.
  const boardRef = useRef(board)
  boardRef.current = board
  const [starter, setStarter] = useState<Who>('you')
  const [mask, setMask] = useState(() => full(board))
  const [falling, setFalling] = useState<Falling[]>([])
  const [turn, setTurn] = useState<'you' | 'pi' | 'won' | 'lost'>('you')
  const [hover, setHover] = useState<number | null>(null)
  const [aim, setAim] = useState<number | null>(null)
  const [mood, setMood] = useState<Mood>('idle')
  const [said, setSaid] = useState('Your move. Cut one of your yellow sticks.')
  const [numbers, setNumbers] = useState(false)
  const [moves, setMoves] = useState(0)
  const timers = useRef<number[]>([])
  const fallKey = useRef(0)
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const restart = (b: Board = board, who: Who = starter) => {
    timers.current.forEach(clearTimeout); timers.current = []
    setMask(full(b)); setFalling([]); setHover(null); setAim(null); setNumbers(false); setMoves(0); setStarter(who)
    if (who === 'you') { setTurn('you'); setMood('idle'); setSaid('Your move. Cut one of your yellow sticks.') }
    else {
      // Pi going first doesn't save Pi: the drawing is worth more than 0, so you can still win.
      setTurn('pi'); setMood('smug'); setSaid('Pi goes first this time. Think it helps?')
      later(() => piTurn(full(b)), 1100)
    }
  }

  /** What a cut of stick i would bring down (i itself included). */
  const dropOf = (i: number, m = mask) => m & ~standing(board, m & ~(1 << i))

  function fall(gone: number, who: Who) {
    const b = boardRef.current
    const key = ++fallKey.current
    setFalling(f => [...f, { key, mask: gone }])
    later(() => setFalling(f => f.filter(x => x.key !== key)), 1700)
    const k = b.edges.filter((_, i) => has(gone, i)).length
    if (who === 'you') snd.snip(); else snd.piSnip()
    buzz(who === 'you' ? 12 : 25)
    if (look === 'A') later(() => snd.tumble(k), 60)
    if (look === 'B') { later(() => snd.float(), 80); later(() => snd.pop(), 1150) }
    if (look === 'C') { later(() => snd.dust(), 60); later(() => snd.tick(), 380) }
  }

  function cut(i: number, who: Who, cur: number) {
    const b = boardRef.current
    const after = standing(b, cur & ~(1 << i))
    const gone = cur & ~after
    const lostPi = count(b, gone, 'pi')
    fall(gone, who)
    setMask(after); setAim(null); setHover(null); setMoves(m => m + 1)
    if (who === 'you') {
      if (!canMove(b, after, 'pi')) {
        setTurn('won'); setMood('dizzy'); setSaid('Pi has no stick left to cut. You win!')
        later(() => { snd.win(); buzz(40) }, 350); later(() => setNumbers(true), 900)
        return
      }
      const v = value(b, after, memoOf(b))
      setTurn('pi')
      if (lostPi > 0) { setMood('oops'); setSaid(lostPi === 1 ? 'One of Pi\'s sticks came down with yours!' : `${lostPi} of Pi's sticks came down with yours!`) }
      else { setMood(v > 0 ? 'worried' : 'think'); setSaid(v > 0 ? 'Pi looks worried…' : 'Pi is thinking…') }
      later(() => piTurn(after), 900)
    } else {
      if (!canMove(b, after, 'you')) {
        setTurn('lost'); setMood('smug'); setSaid('You have no stick left to cut. Pi wins.')
        later(() => { snd.lose(); buzz(60) }, 350); later(() => setNumbers(true), 900)
        return
      }
      setTurn('you'); setMood('idle'); setSaid('Your move.')
    }
  }

  function piTurn(cur: number) {
    const b = boardRef.current, m = memoOf(b)
    // Pi cuts the violet stick that leaves the lowest value (the best cut for Pi).
    let best = -1, bestV = Infinity
    b.edges.forEach((e, i) => {
      if (!has(cur, i) || e.who !== 'pi') return
      const v = value(b, standing(b, cur & ~(1 << i)), m)
      if (v < bestV) { bestV = v; best = i }
    })
    if (best < 0) return
    setAim(best); setMood('think'); setSaid('Pi picks a stick…')
    later(() => cut(best, 'pi', cur), 560)
  }

  const tap = (i: number) => {
    if (turn !== 'you' || board.edges[i].who !== 'you' || !has(mask, i)) return
    cut(i, 'you', mask)
  }

  const lit = aim !== null ? dropOf(aim) : hover !== null && turn === 'you' ? dropOf(hover) : 0
  const litWho: Who = aim !== null ? 'pi' : 'you'
  const total = value(board, mask, memo)
  const parts = pieces(board, mask)
  /** While you aim, say what the cut would cost each side: the heart of the game. */
  const preview = hover !== null && turn === 'you' && board.edges[hover].who === 'you' ? (() => {
    const mine = count(board, lit, 'you'), theirs = count(board, lit, 'pi')
    const yours = mine === 1 ? '1 of yours' : `${mine} of yours`
    return theirs ? `This cut drops ${yours} and ${theirs} of Pi's.` : mine > 1 ? `This cut drops ${yours}. Costly!` : 'This cut drops just this stick.'
  })() : null

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Cut" back="/lab" sub="A duel against Pi. Cut one of your sticks; whatever is no longer joined to the ground falls. If you can't cut, you lose." />
      <div className="mb-3 flex flex-wrap justify-center gap-2">
        <Segmented value={look} onChange={l => { setLook(l); restart() }} options={LOOKS} />
        <Segmented value={name} onChange={n => { setName(n); restart(BOARDS[n]) }} options={(Object.keys(BOARDS) as BoardName[]).map(n => ({ v: n, label: n }))} />
        <Segmented value={starter} onChange={w => restart(board, w)} options={[{ v: 'you' as Who, label: 'You start' }, { v: 'pi' as Who, label: 'Pi starts' }]} />
      </div>

      <Card>
        <div className="flex items-center gap-3">
          <Mascot mood={mood} size={64} />
          <div className="flex-1 rounded-2xl bg-soft px-3 py-2 font-bold" aria-live="polite">{preview ?? said}</div>
        </div>
        <div className="mt-2 flex justify-center gap-4 text-sm font-extrabold text-muted">
          <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-6 rounded-full" style={{ background: SUN }} />Yours</span>
          <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-6 rounded-full" style={{ background: VIO }} />Pi's</span>
          <span>Left <b className="num font-display text-base text-ink">{count(board, mask, 'you')}</b> · <b className="num font-display text-base text-ink">{count(board, mask, 'pi')}</b></span>
          <span>Cuts <b className="num font-display text-base text-ink">{moves}</b></span>
        </div>

        <div className={`relative mt-3 overflow-hidden rounded-2xl ${look === 'C' ? 'bg-card' : look === 'B' ? 'bg-sky/25' : 'bg-soft'}`}>
          <svg viewBox={`0 0 ${W} ${H}`} className="block w-full touch-manipulation select-none" role="group" aria-label="The drawing">
            {look === 'C' && <SketchPaper />}
            {look === 'B' && <Sky />}
            <Ground look={look} />

            {/* Standing sticks. */}
            {board.edges.map((e, i) => has(mask, i) && (
              <StickG key={i} board={board} i={i} look={look} lit={has(lit, i) ? litWho : null} aimed={aim === i}
                mine={turn === 'you' && e.who === 'you'} onTap={() => tap(i)} onHover={h => setHover(h ? i : null)} />
            ))}
            {board.nodes.map((n, k) => !n.ground && board.edges.some((e, i) => has(mask, i) && (e.a === k || e.b === k)) && (
              <Joint key={k} p={n} look={look} lifted={board.edges.some((e, i) => has(lit, i) && (e.a === k || e.b === k)) && !board.edges.some((e, i) => has(mask & ~lit, i) && (e.a === k || e.b === k))} />
            ))}
            {look === 'B' && board.nodes.map((n, k) => {
              const tip = tipOf(board, mask, k)
              return tip && <Balloon key={`bal-${k}`} p={n} who={tip} lifted={has(lit, edgeTo(board, mask, k))} reduce={!!reduce} />
            })}

            {/* Sticks on their way out. */}
            <AnimatePresence>
              {falling.map(f => <FallingG key={f.key} board={board} mask={f.mask} look={look} reduce={!!reduce} />)}
            </AnimatePresence>

            {numbers && parts.map(p => <PieceLabel key={p} board={board} piece={p} v={value(board, p, memo)} />)}
          </svg>
        </div>

        {look === 'C' && <NumberLine v={total} />}

        <AnimatePresence>
          {numbers && (
            <motion.div initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} className="mt-3 rounded-2xl bg-soft p-3 text-center">
              <p className="num font-display text-xl font-bold">
                {parts.length ? parts.map((p, k) => <span key={p}>{k ? ' ' : ''}{k ? (value(board, p, memo) < 0 ? '− ' : '+ ') : ''}{fmt(k ? Math.abs(value(board, p, memo)) : value(board, p, memo), false)}</span>) : '0'}
                {parts.length > 1 && <> = <span style={{ color: total > 0 ? SUN_D : total < 0 ? VIO : undefined }}>{fmt(total, false)}</span></>}
              </p>
              <p className="mt-1 text-sm font-bold text-muted">
                {total > 0 ? 'Above 0: you win, whoever starts.' : total < 0 ? 'Below 0: Pi wins, whoever starts.' : 'Exactly 0: whoever has to move next loses.'}
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {(turn === 'won' || turn === 'lost') && (
          <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}
            className="mt-3 rounded-2xl p-3 text-center font-display text-2xl font-bold text-deep" style={{ background: turn === 'won' ? SUN : PALETTE.lilac[0] }}>
            {turn === 'won' ? 'You made the last cut!' : 'Pi made the last cut.'}
          </motion.div>
        )}

        <div className="mt-4 flex gap-3">
          <Btn tone="white" depth={5} className="flex-1 px-3 text-base" onClick={() => setNumbers(x => !x)}>{numbers ? 'Hide' : 'Show'} the numbers</Btn>
          <Btn tone="violet" depth={5} className="flex-1 px-3 text-base" onClick={() => (turn === 'won' || turn === 'lost' ? restart(board, starter === 'you' ? 'pi' : 'you') : restart())}>{turn === 'won' || turn === 'lost' ? 'Rematch, swap who starts' : 'Restart'}</Btn>
        </div>
      </Card>

      <Card className="mt-4">
        <p className="mb-2 font-display text-lg font-bold">Prototype only: hear the sounds</p>
        <div className="flex flex-wrap gap-2">
          {([['Your snip', snd.snip], ["Pi's snip", snd.piSnip], ['Tumble (A)', () => snd.tumble(3)], ['Float (B)', snd.float], ['Pop (B)', snd.pop],
            ['Rub out (C)', snd.dust], ['Marker (C)', snd.tick], ['You win', snd.win], ['Pi wins', snd.lose]] as [string, () => void][]).map(([label, play]) => (
            <Btn key={label} tone="white" depth={4} silent className="px-3 py-2 text-sm" onClick={() => { try { void ac().resume() } catch { /* no audio */ } play() }}>{label}</Btn>
          ))}
        </div>
        <p className="mt-3 text-sm font-semibold text-muted">
          Hover or focus one of your sticks: everything that would fall lifts, and Pi's line says how many of yours and Pi's would drop. Rematch swaps who starts; every board is worth more than 0, so you can win either way. With reduced motion, falling sticks fade instead of moving.
        </p>
      </Card>
    </div>
  )
}

// ---------- drawing parts ----------
function tipOf(b: Board, mask: number, k: number): Who | null {
  if (b.nodes[k].ground) return null
  const at = b.edges.filter((e, i) => has(mask, i) && (e.a === k || e.b === k))
  if (at.length !== 1) return null
  // A balloon only where the stick ends at the top (not on a joint that happens to hang below).
  const e = at[0], other = b.nodes[e.a === k ? e.b : e.a]
  return other.y > b.nodes[k].y ? e.who : null
}
const edgeTo = (b: Board, mask: number, k: number) => b.edges.findIndex((e, i) => has(mask, i) && (e.a === k || e.b === k))

/** A ribbon bends a little to one side; candy and marker sticks stay straight. */
function stickPath(b: Board, i: number, look: Look) {
  const e = b.edges[i], p = b.nodes[e.a], q = b.nodes[e.b]
  if (look !== 'B') return `M${p.x} ${p.y}L${q.x} ${q.y}`
  const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2, dx = q.x - p.x, dy = q.y - p.y, len = Math.hypot(dx, dy) || 1
  const bend = (i % 2 ? 1 : -1) * 9
  return `M${p.x} ${p.y}Q${mx - (dy / len) * bend} ${my + (dx / len) * bend} ${q.x} ${q.y}`
}

function StickBody({ b, i, look }: { b: Board; i: number; look: Look }) {
  const e = b.edges[i], [face, side] = FACE[e.who], d = stickPath(b, i, look)
  if (look === 'A') return <>
    <path d={d} stroke={side} strokeWidth={15} strokeLinecap="round" transform="translate(0 3)" />
    <path d={d} stroke={face} strokeWidth={14} strokeLinecap="round" />
    <path d={d} stroke="#ffffff" strokeOpacity={0.75} strokeWidth={14} strokeDasharray="5 9" />
    <path d={d} stroke="#ffffff" strokeOpacity={0.45} strokeWidth={3} strokeLinecap="round" transform="translate(-3 -2)" />
  </>
  if (look === 'B') return <>
    <path d={d} stroke={side} strokeWidth={6} strokeLinecap="round" fill="none" transform="translate(0 1.5)" />
    <path d={d} stroke={face} strokeWidth={5} strokeLinecap="round" fill="none" />
  </>
  return <>
    <path d={d} stroke={face} strokeWidth={11} strokeLinecap="round" strokeOpacity={0.9} />
    <path d={d} stroke={side} strokeWidth={2} strokeLinecap="round" strokeOpacity={0.5} transform="translate(1.5 2)" />
  </>
}

function StickG({ board, i, look, lit, aimed, mine, onTap, onHover }: {
  board: Board; i: number; look: Look; lit: Who | null; aimed: boolean; mine: boolean; onTap: () => void; onHover: (on: boolean) => void
}) {
  const e = board.edges[i], d = stickPath(board, i, look)
  const ring = lit === 'pi' ? VIO : lit === 'you' ? SUN : null
  return (
    <motion.g role={mine ? 'button' : undefined} tabIndex={mine ? 0 : undefined}
      aria-label={mine ? `Cut your stick ${i + 1}` : undefined}
      onClick={onTap} onMouseEnter={() => onHover(true)} onMouseLeave={() => onHover(false)} onFocus={() => onHover(true)} onBlur={() => onHover(false)}
      onKeyDown={ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onTap() } }}
      animate={{ y: lit ? -4 : 0, rotate: aimed ? [0, -2, 2, 0] : 0 }} transition={{ type: 'spring', stiffness: 400, damping: 20 }}
      style={{ cursor: mine ? 'pointer' : 'default', outline: 'none', transformBox: 'fill-box', transformOrigin: 'center' }}>
      {ring && <path d={d} stroke={ring} strokeOpacity={0.45} strokeWidth={look === 'B' ? 14 : 24} strokeLinecap="round" fill="none" />}
      <StickBody b={board} i={i} look={look} />
      {/* A wide invisible band so a finger can hit a thin stick. */}
      <path d={d} stroke="transparent" strokeWidth={28} strokeLinecap="round" fill="none" />
      {e.who === 'pi' && aimed && <circle cx={(board.nodes[e.a].x + board.nodes[e.b].x) / 2} cy={(board.nodes[e.a].y + board.nodes[e.b].y) / 2} r={7} fill={VIO} stroke="#fff" strokeWidth={2} />}
    </motion.g>
  )
}

function Joint({ p, look, lifted }: { p: Pt; look: Look; lifted: boolean }) {
  return (
    <motion.g animate={{ y: lifted ? -4 : 0 }} transition={{ type: 'spring', stiffness: 400, damping: 20 }} style={{ pointerEvents: 'none' }}>
      {look === 'A' && <><circle cx={p.x} cy={p.y + 2} r={9} fill={PALETTE.pink[1]} /><circle cx={p.x} cy={p.y} r={9} fill={PALETTE.pink[0]} /><circle cx={p.x - 3} cy={p.y - 3} r={2.5} fill="#fff" fillOpacity={0.7} /></>}
      {look === 'B' && <circle cx={p.x} cy={p.y} r={4} fill="var(--color-ink)" fillOpacity={0.6} />}
      {look === 'C' && <circle cx={p.x} cy={p.y} r={5} fill="var(--color-ink)" />}
    </motion.g>
  )
}

function Balloon({ p, who, lifted, reduce }: { p: Pt; who: Who; lifted: boolean; reduce: boolean }) {
  const [face, side] = FACE[who]
  return (
    <motion.g style={{ pointerEvents: 'none' }} animate={reduce ? { y: lifted ? -4 : 0 } : { y: lifted ? -6 : [0, -3, 0] }}
      transition={lifted || reduce ? { type: 'spring', stiffness: 400, damping: 20 } : { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}>
      <BalloonShape x={p.x} y={p.y} face={face} side={side} />
    </motion.g>
  )
}

function BalloonShape({ x, y, face, side }: { x: number; y: number; face: string; side: string }) {
  return <>
    <path d={`M${x} ${y}l-4 -6h8z`} fill={side} />
    <ellipse cx={x} cy={y - 24} rx={15} ry={18} fill={side} />
    <ellipse cx={x} cy={y - 25} rx={15} ry={17.5} fill={face} />
    <ellipse cx={x - 5} cy={y - 31} rx={3.5} ry={5.5} fill="#fff" fillOpacity={0.6} transform={`rotate(-20 ${x - 5} ${y - 31})`} />
  </>
}

function FallingG({ board, mask, look, reduce }: { board: Board; mask: number; look: Look; reduce: boolean }) {
  const idx = board.edges.map((_, i) => i).filter(i => has(mask, i))
  const spin = (idx[0] % 2 ? 1 : -1) * 28
  const leaves = board.nodes.flatMap((_, k) => (look === 'B' && tipOf(board, mask, k) ? [k] : []))
  const anim = reduce ? { opacity: 0 }
    : look === 'A' ? { y: [0, -10, 330], rotate: [0, spin * 0.2, spin], opacity: [1, 1, 0.9] }
    : look === 'B' ? { y: -360, x: [0, 10, -10, 6], opacity: [1, 1, 1, 0] }
    : { y: 18, opacity: 0, scale: 0.92 }
  const time = reduce ? { duration: 0.35 } : look === 'A' ? { duration: 0.85, ease: 'easeIn' as const, times: [0, 0.18, 1] } : look === 'B' ? { duration: 1.3, ease: 'easeIn' as const } : { duration: 0.5 }
  return (
    <motion.g initial={{ y: 0, x: 0, rotate: 0, opacity: 1, scale: 1 }} animate={anim} exit={{ opacity: 0 }} transition={time}
      style={{ pointerEvents: 'none', transformBox: 'fill-box', transformOrigin: 'center' }}>
      {idx.map(i => <StickBody key={i} b={board} i={i} look={look} />)}
      {leaves.map(k => <BalloonShape key={k} x={board.nodes[k].x} y={board.nodes[k].y} face={FACE[tipOf(board, mask, k)!][0]} side={FACE[tipOf(board, mask, k)!][1]} />)}
      {look === 'C' && !reduce && idx.flatMap(i => {
        const e = board.edges[i], p = board.nodes[e.a], q = board.nodes[e.b]
        return [0.25, 0.5, 0.75].map(t => (
          <motion.circle key={`${i}-${t}`} cx={p.x + (q.x - p.x) * t} cy={p.y + (q.y - p.y) * t} r={3} fill="var(--color-muted)"
            initial={{ opacity: 0.8 }} animate={{ x: (t - 0.5) * 40, y: 14, opacity: 0 }} transition={{ duration: 0.5 }} />
        ))
      })}
    </motion.g>
  )
}

function Ground({ look }: { look: Look }) {
  if (look === 'A') return <g>
    {/* A cake: sponge with a pink frosting top that drips a little. */}
    <rect x={0} y={G} width={W} height={H - G} fill={PALETTE.sun[0]} />
    <rect x={0} y={G + 22} width={W} height={4} fill={PALETTE.pink[0]} fillOpacity={0.6} />
    <rect x={0} y={G - 4} width={W} height={12} fill={PALETTE.pink[0]} />
    {Array.from({ length: 13 }, (_, k) => <circle key={k} cx={14 + k * 28} cy={G + 8} r={k % 3 ? 5 : 7} fill={PALETTE.pink[0]} />)}
    {Array.from({ length: 9 }, (_, k) => <rect key={`s${k}`} x={20 + k * 38} y={G - 1} width={6} height={3} rx={1.5} fill={['#6fd3ff', '#b8f28c', '#fff'][k % 3]} transform={`rotate(${k % 2 ? 25 : -20} ${23 + k * 38} ${G})`} />)}
  </g>
  if (look === 'B') return <g>
    <rect x={0} y={G} width={W} height={H - G} fill={PALETTE.lime[0]} />
    <rect x={0} y={G} width={W} height={5} fill={PALETTE.lime[1]} />
    {Array.from({ length: 18 }, (_, k) => <path key={k} d={`M${8 + k * 20} ${G}l3 -8l3 8`} fill={PALETTE.lime[1]} />)}
  </g>
  return <g>
    {/* A ruler for the ground line. */}
    <rect x={4} y={G} width={W - 8} height={24} rx={4} fill={PALETTE.sun[0]} />
    {Array.from({ length: 35 }, (_, k) => <rect key={k} x={12 + k * 10} y={G} width={1.5} height={k % 5 ? 6 : 11} fill={PALETTE.sun[2]} fillOpacity={0.6} />)}
  </g>
}

function Sky() {
  return <g fill="#ffffff" fillOpacity={0.55}>
    <ellipse cx={70} cy={40} rx={26} ry={9} /><ellipse cx={88} cy={34} rx={16} ry={9} />
    <ellipse cx={300} cy={70} rx={22} ry={8} /><ellipse cx={314} cy={64} rx={13} ry={8} />
  </g>
}

function SketchPaper() {
  return <g>
    <defs><pattern id="cut-dots" width={18} height={18} patternUnits="userSpaceOnUse"><circle cx={9} cy={9} r={1.3} fill="var(--color-line)" /></pattern></defs>
    <rect width={W} height={H} fill="url(#cut-dots)" />
  </g>
}

/** "Show the numbers": a value chip over each separate piece. */
function PieceLabel({ board, piece, v }: { board: Board; piece: number; v: number }) {
  const pts = board.edges.flatMap((e, i) => (has(piece, i) ? [board.nodes[e.a], board.nodes[e.b]] : []))
  const x = (Math.min(...pts.map(p => p.x)) + Math.max(...pts.map(p => p.x))) / 2
  const y = Math.max(22, Math.min(...pts.map(p => p.y)) - (36))
  const text = fmt(v), w = 16 + text.length * 10
  const [face, side, ink] = v > 0 ? PALETTE.sun : v < 0 ? PALETTE.violet : PALETTE.white
  return (
    <motion.g initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 20 }}
      style={{ transformBox: 'fill-box', transformOrigin: 'center', pointerEvents: 'none' }}>
      <rect x={x - w / 2} y={y - 13 + 3} width={w} height={26} rx={10} fill={side} />
      <rect x={x - w / 2} y={y - 13} width={w} height={26} rx={10} fill={face} />
      <text x={x} y={y + 6} textAnchor="middle" className="font-display" fontWeight={700} fontSize={17} fill={ink}>{text}</text>
    </motion.g>
  )
}

/** Look C: where the drawing sits on the number line. Right of 0 you're ahead. */
function NumberLine({ v }: { v: number }) {
  const span = 2.5, pos = (x: number) => `${((Math.max(-span, Math.min(span, x)) + span) / (2 * span)) * 100}%`
  const ticks: ReactNode[] = []
  for (let k = -2; k <= 2; k += 0.5) {
    ticks.push(
      <div key={k} className="absolute top-0 -translate-x-1/2 text-center" style={{ left: pos(k) }}>
        <div className="mx-auto w-0.5 bg-line" style={{ height: Number.isInteger(k) ? 14 : 8 }} />
        {Number.isInteger(k) && <div className="num mt-0.5 font-display text-sm font-bold text-muted">{fmt(k, false)}</div>}
      </div>,
    )
  }
  return (
    <div className="mt-3 rounded-2xl bg-soft px-4 pb-2 pt-9">
      <div className="relative h-10">
        <div className="absolute left-0 right-1/2 top-[6px] h-1 rounded-full" style={{ background: VIO, opacity: 0.35 }} />
        <div className="absolute left-1/2 right-0 top-[6px] h-1 rounded-full" style={{ background: SUN, opacity: 0.6 }} />
        {ticks}
        <motion.div className="absolute -top-8 -translate-x-1/2" animate={{ left: pos(v) }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}>
          <div className="num rounded-xl px-2 py-0.5 font-display text-base font-bold text-deep" style={{ background: v > 0 ? SUN : v < 0 ? PALETTE.lilac[0] : 'var(--color-card)', boxShadow: `0 3px 0 ${v > 0 ? SUN_D : v < 0 ? PALETTE.lilac[1] : 'var(--color-side)'}` }}>{fmt(v)}</div>
          <div className="mx-auto h-2 w-0.5 bg-ink" />
        </motion.div>
      </div>
      <p className="text-center text-xs font-bold text-muted">Pi's side · the drawing's value · your side</p>
    </div>
  )
}
