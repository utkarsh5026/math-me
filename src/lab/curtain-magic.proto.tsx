import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { CardRow, G, RowMoves, SwapHandles, Tape, W, type Verdict } from '../components/CurtainPieces'
import Mascot, { usePi } from '../components/Mascot'
import { apply, applyAll, generate, isSorted, LEVELS, moveLabel, movesFor, RULES, solve, distances, type Level, type Move } from '../lib/curtain'
import { seeded, type Rng } from '../lib/rng'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'

/**
 * Prototype for hook curtain-1, "Pi the magician shuffles" (docs/hooks/curtain.md).
 *
 * You study the row as now. When it hides, Pi (in a top hat) does a short
 * shuffle on the face-down cards with Curtain's own moves. You follow the
 * shuffle, then sort blind. Par is the exact distance from the row after
 * Pi's shuffle.
 *
 * Three looks for Pi's turn:
 *   A Top hat:   wand taps, sparkles on the cards that move, each move pops into a "Pi's trick" tape.
 *   B Spotlight: the stage goes dark, a spotlight finds the cards that move, a big banner names the move.
 *   C Gloves:    no words; white gloves carry the cards, and Reverse spins the whole table round.
 *
 * Fake data only: nothing is saved and no XP is given. Shuffles are made here
 * (the real build moves this into src/lib/curtain.ts as shuffleShow).
 */

type Look = 'hat' | 'spot' | 'gloves'
type ListRule = 'stays' | 'hidden'
type Speed = 'slow' | 'normal' | 'fast'

/** Proposed: how many moves Pi's shuffle has on each level. */
const PI_MOVES: Record<Level, number> = { Learn: 1, Easy: 2, Hard: 3 }
const GAP_MS: Record<Speed, number> = { slow: 1400, normal: 950, fast: 650 }

// ---- the shuffle (moves to src/lib/curtain.ts when built) ----

const undoes = (a: Move, b: Move) => (a.k === 'swap' && b.k === 'swap' && a.i === b.i) || (a.k === 'rev' && b.k === 'rev') || (a.k === 'left' && b.k === 'right') || (a.k === 'right' && b.k === 'left')

/** Fewest moves from `from` to every row (BFS out from `from`). */
function from(row: readonly number[]) {
  const d = new Map([[row.join(), 0]]), q = [[...row]]
  for (let h = 0; h < q.length; h++) {
    const at = d.get(q[h].join())! + 1
    for (const m of movesFor(row.length)) { const b = apply(q[h], m); if (!d.has(b.join())) { d.set(b.join(), at); q.push(b) } }
  }
  return d
}

/**
 * Pi's shuffle: k moves from the shown row with no move undoing the one before,
 * that are a shortest way there (so the shuffle is never padded), ending on a
 * row that isn't sorted and whose par is in the level's range.
 */
function trick(level: Level, rng: Rng) {
  const k = PI_MOVES[level], [lo, hi] = RULES[level].par
  for (;;) {
    const start = generate(level, rng).row, ms: Move[] = []
    const all = movesFor(start.length)
    while (ms.length < k) {
      const ok = all.filter(m => !ms.length || !undoes(ms[ms.length - 1], m))
      ms.push(ok[Math.floor(rng() * ok.length)])
    }
    const end = applyAll(start, ms), par = distances(start.length).get(end.join())!
    if (!isSorted(end) && par >= lo && par <= hi && from(start).get(end.join()) === k) return { start, pi: ms, end, par }
  }
}

// ---- proposed new sounds (a local copy of sound.ts's tone, behind the sound toggle) ----

let ctx: AudioContext | null = null
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.18, to?: number) {
  try { if (!getData().sound) return } catch { return }
  const c = (ctx ??= new AudioContext()), o = c.createOscillator(), g = c.createGain()
  o.type = type; o.frequency.setValueAtTime(freq, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination); o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.02)
}
const NEW = {
  /** Pi starts the trick: a sparkly rising run over a soft whoosh. */
  abra() { [1046, 1318, 1568, 2093].forEach((f, i) => tone(f, i * 0.06, 0.18, 'sine', 0.07)); tone(300, 0, 0.35, 'sine', 0.05, 900) },
  /** A: the wand tap on each of Pi's moves: three tiny glints. */
  wand() { tone(2093, 0, 0.05, 'triangle', 0.05); tone(2637, 0.04, 0.12, 'sine', 0.04); tone(3136, 0.08, 0.1, 'sine', 0.03) },
  /** B: the lights go down. */
  lights() { tone(1800, 0, 0.02, 'square', 0.02); tone(120, 0.01, 0.2, 'sine', 0.14, 70) },
  /** B: a drum hit on each of Pi's moves. */
  hit() { tone(150, 0, 0.12, 'sine', 0.2, 80); tone(95, 0, 0.05, 'square', 0.03) },
  /** C: a glove whisks a card. */
  whoosh() { tone(380, 0, 0.16, 'sine', 0.06, 1150) },
  /** C: the table spins round. */
  spin() { tone(260, 0, 0.5, 'triangle', 0.05, 520); tone(1046, 0.42, 0.08, 'triangle', 0.05) },
  /** Pi's turn is over, yours starts. */
  yours() { tone(784, 0, 0.1, 'triangle', 0.1); tone(1175, 0.09, 0.18, 'triangle', 0.1) },
}
const moveSound = (m: Move, n: number) => { if (m.k === 'swap') sfx.curtainSwap(); else if (m.k === 'rev') sfx.curtainRev(); else sfx.slide(n); buzz(8) }

// ---- page ----

export default function CurtainMagicProto() {
  const [look, setLook] = useState<Look>('hat')
  const [level, setLevel] = useState<Level>('Easy')
  const [list, setList] = useState<ListRule>('hidden')
  const [speed, setSpeed] = useState<Speed>('normal')
  const [seed, setSeed] = useState(7)
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Curtain: Pi's magic" sub="Prototype for curtain-1. Pi shuffles the face-down cards; follow the trick, then sort." back="/lab" />
      <div className="grid justify-items-center gap-2">
        <Segmented value={look} onChange={setLook} options={[{ v: 'hat', label: 'A Top hat' }, { v: 'spot', label: 'B Spotlight' }, { v: 'gloves', label: 'C Gloves' }]} />
        <Segmented value={level} onChange={setLevel} options={LEVELS.map(l => ({ v: l, label: `${l} · ${PI_MOVES[l]}` }))} />
        <div className="flex flex-wrap justify-center gap-2">
          <Segmented value={list} onChange={setList} options={[{ v: 'stays', label: "Pi's list stays" }, { v: 'hidden', label: 'List hidden' }]} />
          <Segmented value={speed} onChange={setSpeed} options={[{ v: 'slow', label: 'Slow' }, { v: 'normal', label: 'Normal' }, { v: 'fast', label: 'Fast' }]} />
        </div>
        <p className="text-center text-xs font-bold text-muted">The number after each level is how many moves Pi's shuffle has (proposed).</p>
      </div>
      <Game key={`${look}-${level}-${seed}`} look={look} level={level} list={list} gap={GAP_MS[speed]} seed={seed} onNew={() => setSeed(s => s + 1)} />
    </div>
  )
}

type Phase = 'study' | 'hiding' | 'trick' | 'blind' | 'reveal'

/** A card's centre, in px from the middle of the row, and the card size. */
const geo = (n: number) => {
  const w = W(n), width = n * w + (n - 1) * G
  return { w, h: w * 1.15, x: (i: number) => i * (w + G) + w / 2 - width / 2, width, top: 28 }
}
const places = (m: Move, n: number) => (m.k === 'swap' ? [m.i, m.i + 1] : Array.from({ length: n }, (_, i) => i))

function Game({ look, level, list, gap, seed, onNew }: { look: Look; level: Level; list: ListRule; gap: number; seed: number; onNew: () => void }) {
  const reduce = !!useReducedMotion()
  const t = useMemo(() => trick(level, seeded(seed * 7919 + level.length)), [level, seed])
  const n = t.start.length
  const [phase, setPhase] = useState<Phase>('study')
  const [piDone, setPiDone] = useState(0)
  const [fx, setFx] = useState<{ key: number; m: Move } | null>(null)
  const [moves, setMoves] = useState<Move[]>([])
  const [spin, setSpin] = useState(false)
  const [still, setStill] = useState(false)
  const [up, setUp] = useState(false)
  const [settled, setSettled] = useState(false)
  const [hover, setHover] = useState<number | null>(null)
  /** After a wrong reveal: how many of Pi's trick moves have replayed face up (null when not replaying). */
  const [replay, setReplay] = useState<number | null>(null)
  const [pi, react] = usePi(phase === 'study' ? 'memorize' : phase === 'hiding' || phase === 'trick' ? 'smug' : 'focus')
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }

  const row = useMemo(() => applyAll(t.end, moves), [t.end, moves])
  const ok = isSorted(row)
  const best = useMemo(() => solve(t.end), [t.end])
  const spins = look === 'gloves' && !reduce

  /** Gloves look: Reverse spins the whole table half a turn, then the row snaps to its reversed order without moving. */
  const spinThen = (commit: () => void) => {
    setSpin(true); NEW.spin()
    later(() => { setStill(true); setSpin(false); commit() }, 520)
    later(() => setStill(false), 640)
  }

  const runTrick = () => {
    setPhase('trick'); NEW.abra(); if (look === 'spot') NEW.lights(); react('impressed')
    t.pi.forEach((m, i) => later(() => {
      setFx({ key: i + 1, m })
      if (look === 'hat') NEW.wand(); else if (look === 'spot') NEW.hit(); else if (m.k !== 'rev') NEW.whoosh()
      const commit = () => { moveSound(m, n); setPiDone(i + 1) }
      if (m.k === 'rev' && spins) spinThen(commit); else commit()
    }, 700 + i * gap))
    later(() => { setFx(null); setPhase('blind'); NEW.yours() }, 700 + t.pi.length * gap + 250)
  }
  const hide = () => {
    if (phase !== 'study') return
    setPhase('hiding')
    for (let i = 0; i < n; i++) later(() => sfx.curtainFlick(i), i * 70)
    later(runTrick, n * 70 + 450)
  }
  const skip = () => { timers.current.forEach(clearTimeout); timers.current = []; setSpin(false); setStill(false); setFx(null); setPiDone(t.pi.length); setPhase('blind') }
  const move = (m: Move) => {
    if (phase !== 'blind' || spin) return
    if (m.k === 'rev' && spins) spinThen(() => { moveSound(m, n); setMoves(ms => [...ms, m]) })
    else { moveSound(m, n); setMoves(ms => [...ms, m]) }
  }
  const undo = () => { if (phase === 'blind' && moves.length && !spin) { sfx.tap(); setMoves(ms => ms.slice(0, -1)) } }
  const reveal = (ms = moves) => {
    if (phase !== 'blind' || spin) return
    const good = isSorted(applyAll(t.end, ms))
    sfx.drumroll(); setHover(null); setPhase('reveal')
    later(() => {
      setUp(true)
      if (!reduce) for (let i = 0; i < n; i++) later(() => sfx.plink(i), i * 90 + 120)
      later(() => { setSettled(true); if (good) { sfx.tada(); react('party') } else { sfx.womp(); react('oops') } }, reduce ? 0 : n * 90 + 260)
    }, 650)
  }
  const cheat = () => { if (phase !== 'blind') return; setMoves(best); reveal(best) }
  const watch = () => {
    if (replay !== null) return
    setReplay(0)
    t.pi.forEach((m, i) => later(() => { moveSound(m, n); setReplay(i + 1) }, 900 + i * 900))
    later(() => react('proud'), 900 + t.pi.length * 900)
  }

  const shown = replay !== null ? applyAll(t.start, t.pi.slice(0, replay)) : phase === 'study' || phase === 'hiding' || phase === 'trick' ? applyAll(t.start, t.pi.slice(0, piDone)) : row
  const down = phase === 'hiding' || phase === 'trick' || phase === 'blind' || (phase === 'reveal' && !up)
  const verdict: Verdict = phase === 'reveal' && settled && replay === null ? (ok ? 'ok' : 'bad') : null
  const k = t.pi.length
  const showList = (phase === 'trick' && look === 'hat') || ((phase === 'blind' || phase === 'reveal') && list === 'stays')
  const msg = phase === 'study' ? "Remember the row. Then watch closely: I'm going to do a little trick."
    : phase === 'hiding' ? 'Cards down…'
    : phase === 'trick' ? (piDone === 0 ? 'Abracadabra!' : `${piDone} of ${k}…`)
    : phase === 'blind' ? (moves.length === 0 ? `My trick was ${k} move${k === 1 ? '' : 's'}. Now sort what's under there.` : moves.length >= t.par ? "That's par used. Reveal when you think it's sorted." : `${t.par - moves.length} to par.`)
    : replay !== null ? (replay === k ? `So after my trick the row was ${t.end.join(' ')}.` : 'Here is my trick with the cards face up.')
    : !settled ? 'Ta…' : ok ? 'Ta-da! You saw through it.' : "Not quite. Want to see my trick face up?"

  return (
    <div className="mt-4">
      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Moves <b className="num font-display text-lg text-ink">{moves.length}</b></span>
        <span className="text-sm font-extrabold text-muted">Par <b className="num font-display text-lg text-ink">{t.par}</b></span>
        <span className="text-sm font-extrabold text-muted">Pi's trick <b className="num font-display text-lg text-ink">{k}</b></span>
      </div>

      <div className="relative mt-3">
        <motion.div animate={{ rotate: spin ? 180 : 0 }} transition={spin ? { duration: 0.5, ease: [0.45, 0, 0.3, 1] } : { duration: 0 }} className="relative">
          <CardRow row={shown} down={down} still={still} deal={phase === 'study'}
            wave={phase === 'hiding' ? 'down' : phase === 'reveal' && replay === null ? 'reveal' : 'quick'}
            verdict={verdict} glow={replay !== null && replay === k} hover={phase === 'blind' ? hover : null}>
            {phase === 'blind' && <SwapHandles n={n} onSwap={i => move({ k: 'swap', i })} onHover={setHover} disabled={spin} />}
            {phase === 'trick' && <div className="h-10" />}
          </CardRow>
          {look === 'gloves' && fx && !reduce && <Gloves key={fx.key} m={fx.m} n={n} gap={gap} />}
        </motion.div>
        {look === 'hat' && fx && !reduce && <Sparkles key={fx.key} at={places(fx.m, n)} n={n} />}
        {look === 'spot' && <Spotlight on={phase === 'trick'} m={fx?.m ?? null} n={n} />}
        <AnimatePresence>{look === 'spot' && fx && <Banner key={fx.key} m={fx.m} reduce={reduce} />}</AnimatePresence>
      </div>

      {showList && <div className="mt-3 rounded-2xl bg-soft px-3 py-2"><Tape title="Pi's trick" moves={t.pi.slice(0, phase === 'trick' ? piDone : k)} tone="sun" /></div>}
      {phase === 'blind' && <div className="mt-2 rounded-2xl bg-soft px-3 py-2"><Tape title="Your moves" moves={moves} tone="lilac" /></div>}

      <div className="mt-3 flex items-center gap-3">
        <Magician pi={pi} waving={phase === 'trick' ? piDone : -1} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">{msg}</p>
      </div>

      {phase === 'study' && <Btn tone="violet" className="mt-4 w-full" silent onClick={hide}>Hide the row</Btn>}
      {phase === 'blind' && <div className="mt-4 grid gap-3">
        <RowMoves onMove={move} disabled={spin} />
        <div className="grid grid-cols-[1fr_1.4fr] gap-3">
          <Btn tone="white" depth={5} className="px-2 text-base" disabled={!moves.length || spin} onClick={undo}>Undo</Btn>
          <Btn tone="sun" depth={5} className="px-2 text-base" silent disabled={spin} onClick={() => reveal()}>Reveal</Btn>
        </div>
      </div>}

      {phase === 'reveal' && settled && <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }} className="mt-4">
        <Card className="text-left">
          <h2 className="font-display text-xl font-bold">{ok ? 'Ta-da!' : "Pi's trick and your moves"}</h2>
          <div className="mt-2 grid gap-2">
            <Tape title="Pi's trick" moves={t.pi} tone="sun" active={replay === null ? undefined : replay - 1} />
            <Tape title="You" moves={moves} tone={ok ? 'lilac' : 'pink'} />
            <Tape title="Pi's shortest sort" moves={best} tone="mint" />
          </div>
          {!ok && <Btn tone="mint" depth={5} className="mt-3 w-full px-2 text-base" disabled={replay !== null && replay < k} onClick={() => (replay === k ? setReplay(null) : watch())}>
            {replay === null ? "Watch Pi's trick face up" : replay < k ? 'Watching…' : 'Show my row again'}
          </Btn>}
          <Btn tone="violet" depth={5} className="mt-3 w-full px-2 text-base" onClick={onNew}>New row</Btn>
        </Card>
      </motion.div>}

      <div className="mt-6 rounded-3xl border-2 border-dashed border-line p-3">
        <div className="mb-2 text-xs font-extrabold tracking-wider text-muted">PROTOTYPE CONTROLS</div>
        <div className="grid grid-cols-3 gap-2">
          <Btn tone="white" depth={4} className="px-2 text-sm" disabled={phase !== 'hiding' && phase !== 'trick'} onClick={skip}>Skip trick</Btn>
          <Btn tone="white" depth={4} className="px-2 text-sm" disabled={phase !== 'blind'} onClick={cheat}>Sort it right</Btn>
          <Btn tone="white" depth={4} className="px-2 text-sm" onClick={onNew}>New row</Btn>
        </div>
        <p className="mt-2 text-xs font-bold text-muted">Shown row {t.start.join(' ')} · Pi's trick {t.pi.map(moveLabel).join(', ')} · hidden row {t.end.join(' ')}</p>
      </div>
    </div>
  )
}

/** Pi in a top hat with a wand. The wand flicks on each of Pi's moves (`waving` is the move count, -1 when Pi isn't performing). */
function Magician({ pi, waving }: { pi: ReturnType<typeof usePi>[0]; waving: number }) {
  return (
    <div className="relative shrink-0" style={{ width: 72, height: 66 }}>
      <Mascot {...pi} size={60} />
      <svg aria-hidden viewBox="0 0 40 30" width={34} className="pointer-events-none absolute" style={{ left: 13, top: -14, transform: 'rotate(-8deg)' }}>
        <ellipse cx="20" cy="26" rx="18" ry="4" fill="#2a1f5c" stroke="#c9b8ff" strokeWidth="1.5" />
        <rect x="9" y="3" width="22" height="22" rx="3" fill="#2a1f5c" stroke="#c9b8ff" strokeWidth="1.5" />
        <rect x="9.75" y="17" width="20.5" height="5" fill="#7b61ff" />
      </svg>
      <motion.svg aria-hidden viewBox="0 0 30 30" width={26} className="pointer-events-none absolute" style={{ right: -4, top: 18, originX: 0.15, originY: 0.85 }}
        key={waving} animate={waving > 0 ? { rotate: [0, -40, 12, 0] } : { rotate: 0 }} transition={{ duration: 0.4 }}>
        <line x1="4" y1="26" x2="22" y2="8" stroke="#2a1f5c" strokeWidth="4" strokeLinecap="round" />
        <line x1="19" y1="11" x2="23" y2="7" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
        {waving > 0 && <motion.path d="M25 1l1.6 3.4 3.4 1.6-3.4 1.6L25 11l-1.6-3.4L20 6l3.4-1.6z" fill="#ffc83d" initial={{ scale: 0, opacity: 1 }} animate={{ scale: [0, 1.3, 0], opacity: [1, 1, 0] }} transition={{ duration: 0.5 }} />}
      </motion.svg>
    </div>
  )
}

/** A: little stars burst from each card that moves. */
function Sparkles({ at, n }: { at: number[]; n: number }) {
  const g = geo(n)
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {at.flatMap(i => [0, 1, 2, 3].map(j => {
        const a = (j / 4) * Math.PI * 2 + i, r = 30 + (j % 2) * 10
        return <motion.svg key={`${i}-${j}`} viewBox="0 0 10 10" width={12} className="absolute" style={{ left: `calc(50% + ${g.x(i) - 6}px)`, top: g.top + g.h / 2 - 6 }}
          initial={{ x: 0, y: 0, scale: 0, opacity: 1 }} animate={{ x: Math.cos(a) * r, y: Math.sin(a) * r, scale: [0, 1.2, 0.4], opacity: [1, 1, 0] }} transition={{ duration: 0.6, delay: 0.05 * j, ease: 'easeOut' }}>
          <path d="M5 0l1.2 3.8L10 5 6.2 6.2 5 10 3.8 6.2 0 5l3.8-1.2z" fill={j % 2 ? '#ffc83d' : '#ff8fb8'} />
        </motion.svg>
      }))}
    </div>
  )
}

/** B: the stage goes dark and a spotlight sits on the cards Pi is moving. */
function Spotlight({ on, m, n }: { on: boolean; m: Move | null; n: number }) {
  const g = geo(n), at = m ? places(m, n) : Array.from({ length: n }, (_, i) => i)
  const cx = (g.x(at[0]) + g.x(at[at.length - 1])) / 2, rx = (g.x(at[at.length - 1]) - g.x(at[0])) / 2 + g.w * 0.9, ry = g.h * 0.85
  const bg = m ? `radial-gradient(ellipse ${rx}px ${ry}px at calc(50% + ${cx}px) ${g.top + g.h / 2}px, rgba(255,240,180,0.22) 0%, transparent 80%, rgba(14,8,40,0.68) 100%)` : 'rgba(14,8,40,0.55)'
  return <motion.div aria-hidden className="pointer-events-none absolute inset-0 rounded-3xl" initial={false} animate={{ opacity: on ? 1 : 0 }} transition={{ duration: 0.3 }} style={{ background: bg }} />
}

/** B: the move's name, big, for a moment. */
function Banner({ m, reduce }: { m: Move; reduce: boolean }) {
  return (
    <motion.div className="pointer-events-none absolute left-1/2 top-0 z-20 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-2xl bg-sun px-4 py-1.5 font-display text-xl font-bold text-deep shadow-[0_4px_0_#d99a00]"
      initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.4, rotate: -6 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} exit={{ opacity: 0, y: -10 }}
      transition={{ type: 'spring', stiffness: 520, damping: 18 }}>{moveLabel(m)}</motion.div>
  )
}

/** C: white gloves carry the cards. Swaps: two gloves lift and cross. Shifts: one glove carries the end card round. Reverse: two gloves hold the spinning table's ends. */
function Gloves({ m, n, gap }: { m: Move; n: number; gap: number }) {
  const g = geo(n), d = Math.min(0.5, gap / 2000), y0 = g.top - 34, high = y0 - 26
  const glove = (key: string, xs: number[], ys: number[], flip = false) => (
    <motion.div key={key} aria-hidden className="pointer-events-none absolute z-20" style={{ left: 'calc(50% - 17px)', top: 0 }}
      initial={{ x: xs[0], y: ys[0], opacity: 0 }} animate={{ x: xs, y: ys, opacity: [0, 1, 1, 0] }} transition={{ duration: d + 0.25, times: [0, 0.25, 0.75, 1], ease: 'easeInOut' }}>
      <Glove flip={flip} />
    </motion.div>
  )
  if (m.k === 'swap') {
    const a = g.x(m.i), b = g.x(m.i + 1)
    return <div className="pointer-events-none absolute inset-0">{glove('a', [a, a, b, b], [high, y0, y0 - 18, high])}{glove('b', [b, b, a, a], [high, y0, y0 + 8, high], true)}</div>
  }
  if (m.k === 'left') { const a = g.x(0), b = g.x(n - 1); return <div className="pointer-events-none absolute inset-0">{glove('a', [a, a, b, b], [high, y0, high - 30, y0])}</div> }
  if (m.k === 'right') { const a = g.x(n - 1), b = g.x(0), lo = g.top + g.h; return <div className="pointer-events-none absolute inset-0">{glove('a', [a, a, b, b], [high, lo, lo + 10, lo], true)}</div> }
  const e = g.width / 2 + 16, mid = g.top + g.h / 2 - 17
  return <div className="pointer-events-none absolute inset-0">{glove('a', [-e, -e, -e, -e], [mid, mid, mid, mid])}{glove('b', [e, e, e, e], [mid, mid, mid, mid], true)}</div>
}

function Glove({ flip }: { flip?: boolean }) {
  return (
    <svg viewBox="0 0 34 34" width={34} style={{ transform: flip ? 'scaleX(-1)' : undefined }}>
      <path d="M8 30V14a3 3 0 0 1 6 0V7a3 3 0 0 1 6 0v8 -9a3 3 0 0 1 6 0v12l2-3a3 3 0 0 1 5 3l-6 11a6 6 0 0 1-5 3H12a4 4 0 0 1-4-2z" fill="#fff" stroke="#9a85e6" strokeWidth="1.8" strokeLinejoin="round" />
      <rect x="7" y="28" width="16" height="5" rx="2" fill="#7b61ff" />
    </svg>
  )
}
