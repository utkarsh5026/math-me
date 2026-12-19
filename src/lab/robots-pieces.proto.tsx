import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { Icon } from '../components/icons'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'
import { debutSet, moves as stopsFor, trace, type Kind, type PBoard, type Piece } from './robots-pieces.logic'

/**
 * Prototype for robots-1, "New pieces, one at a time" (docs/hooks/robots.md).
 * Four new board pieces (bumper, one-way door, portal, sticky pad), each with
 * three tiny debut boards that use only it, introduced by a robot who "finds"
 * it. Two ways to unlock them:
 *
 * A. Piece trail: a strip of four pieces under the level picker. Each piece
 *    opens when the one before it is done; you can replay any you've opened.
 * B. Found on the way: no new menu. After a few solved Medium or Hard boards
 *    a robot finds the next piece, its three debut boards play, and the piece
 *    then turns up in that level's boards.
 *
 * Fake progress only: nothing here writes to storage or awards XP. The debut
 * boards are real (exact par by breadth-first search in robots-pieces.logic.ts).
 */

const KINDS: Kind[] = ['bumper', 'door', 'portal', 'pad']
const INFO: Record<Kind, { name: string; finder: number; found: string; rule: string; tone: string; side: string }> = {
  bumper: { name: 'Bumper', finder: 1, found: 'Bop found a bumper!', rule: 'Slide into it and you turn the way it slants.', tone: '#ffc83d', side: '#d99a00' },
  door: { name: 'One-way door', finder: 2, found: 'Pip found a one-way door!', rule: 'Through with the arrow. Against it, it’s a wall.', tone: '#c9b8ff', side: '#9a85e6' },
  portal: { name: 'Portals', finder: 0, found: 'Zip found a pair of portals!', rule: 'In one, out the other, still going the same way.', tone: '#ff8fb8', side: '#d65a8a' },
  pad: { name: 'Sticky pad', finder: 1, found: 'Bop sat on a sticky pad!', rule: 'Slide onto it and you stop right there.', tone: '#b8f28c', side: '#7cc24a' },
}
const COLORS = [['#ff6b6b', '#d64545'], ['#6fd3ff', '#2a9fd6'], ['#22c493', '#138a66']] as const
const NAMES = ['Zip', 'Bop', 'Pip']

/* ---------------- proposed sounds (move into sfx once built) ---------------- */

let ctx: AudioContext | null = null
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.15, to?: number) {
  try { if (!getData().sound) return } catch { return }
  const c = (ctx ??= new AudioContext()), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + start
  o.type = type; o.frequency.setValueAtTime(freq, t)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02)
}
/** The new sounds this item proposes, in sfx's style. */
const SOUND: Record<string, () => void> = {
  /** Bumper: a springy "bonk", a quick upward glide with a bright tick. */
  bonk: () => { tone(260, 0, 0.14, 'sine', 0.13, 620); tone(1500, 0, 0.03, 'triangle', 0.05) },
  /** Door: a light wooden flap, two short clicks. */
  flap: () => { tone(900, 0, 0.03, 'square', 0.03); tone(520, 0.05, 0.05, 'triangle', 0.07) },
  /** Portal: a whoosh down into one ring and up out of the other. */
  warp: () => { tone(1200, 0, 0.12, 'sine', 0.08, 300); tone(300, 0.12, 0.16, 'sine', 0.08, 1400) },
  /** Pad: a soft squelch, a low sag with a tiny wet blip. */
  squelch: () => { tone(220, 0, 0.16, 'sine', 0.14, 120); tone(700, 0.05, 0.04, 'triangle', 0.04, 400) },
  /** A new piece: a bright little fanfare, then the piece's own sound. */
  found: () => { [523, 784, 1046].forEach((f, i) => tone(f, i * 0.08, 0.16, 'triangle', 0.13)); tone(1568, 0.26, 0.4, 'sine', 0.08) },
}
const PIECE_SOUND: Record<Kind, string> = { bumper: 'bonk', door: 'flap', portal: 'warp', pad: 'squelch' }

/* ---------------- the page ---------------- */

export default function RobotsPiecesProto() {
  const [dir, setDir] = useState<'trail' | 'found'>('trail')
  const [showCard, setShowCard] = useState<Kind | null>(null)
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Robots: new pieces" sub="robots-1 prototype. Pick how the pieces unlock, then play their debut boards." back="/lab" />
      <div className="mb-3 flex justify-center">
        <Segmented value={dir} onChange={setDir} options={[{ v: 'trail', label: 'A · Piece trail' }, { v: 'found', label: 'B · Found on the way' }]} />
      </div>
      {dir === 'trail' ? <Trail /> : <Found />}

      <Card className="mt-6">
        <h2 className="font-display text-lg font-bold">Every moment</h2>
        <p className="mt-1 text-sm font-semibold text-muted">The debut card for each piece, and each new sound on its own.</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {KINDS.map(k => <Btn key={k} tone="white" depth={4} className="px-2 text-sm" onClick={() => setShowCard(k)}>{INFO[k].name} card</Btn>)}
          {Object.keys(SOUND).map(s => <Btn key={s} tone="white" depth={4} className="px-2 text-sm" onClick={() => SOUND[s]()}>Play {s}</Btn>)}
        </div>
      </Card>
      <AnimatePresence>{showCard && <DebutCard kind={showCard} onGo={() => setShowCard(null)} />}</AnimatePresence>
    </div>
  )
}

/** Direction A: a strip of the four pieces, each opening when the one before it is done. */
function Trail() {
  const sets = useMemo(() => Object.fromEntries(KINDS.map(k => [k, debutSet(k)])) as Record<Kind, PBoard[]>, [])
  const [done, setDone] = useState<Record<Kind, number>>({ bumper: 0, door: 0, portal: 0, pad: 0 })
  const [open, setOpen] = useState<Kind | null>(null)
  const [stage, setStage] = useState(0)
  const [card, setCard] = useState<Kind | null>(null)
  const [round, setRound] = useState(0)
  const unlocked = (k: Kind) => { const i = KINDS.indexOf(k); return i === 0 || done[KINDS[i - 1]] >= 3 }
  const start = (k: Kind) => {
    if (!unlocked(k)) { sfx.bump(); buzz(8); return }
    sfx.tap(); setOpen(k); setStage(Math.min(done[k], 2)); setRound(r => r + 1)
    if (done[k] === 0) { setCard(k); SOUND.found() }
  }
  const solved = () => {
    if (!open) return
    const k = open, nd = Math.max(done[k], stage + 1)
    setDone(d => ({ ...d, [k]: nd }))
    window.setTimeout(() => {
      if (stage < 2) { setStage(s => s + 1); setRound(r => r + 1) }
      else { setOpen(null); sfx.levelUp() }
    }, 1300)
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-extrabold text-muted">Pieces</span>
        <button type="button" className="text-xs font-bold text-muted underline" onClick={() => { setDone({ bumper: 3, door: 3, portal: 3, pad: 0 }); setOpen(null) }}>Demo: open all</button>
      </div>
      <div className="mt-2 grid grid-cols-4 gap-2">
        {KINDS.map(k => {
          const on = unlocked(k), d = done[k], I = INFO[k]
          return (
            <motion.button key={k} type="button" onClick={() => start(k)} layout
              animate={on ? { scale: 1, opacity: 1 } : { scale: 0.96, opacity: 0.6 }} transition={{ type: 'spring', stiffness: 500, damping: 24 }}
              className={`relative rounded-2xl bg-card p-2 text-center shadow-[0_4px_0_var(--color-side)] ${open === k ? 'outline-3 outline-ink' : ''}`}>
              <div className="mx-auto aspect-square w-[70%]"><PieceIcon kind={k} /></div>
              <div className="mt-1 font-display text-[13px] font-bold leading-tight">{I.name}</div>
              <div className="mt-1 flex justify-center gap-1">{[0, 1, 2].map(s => <i key={s} className="size-2 rounded-full" style={{ background: s < d ? I.side : 'var(--color-line)' }} />)}</div>
              {!on && <span className="absolute inset-0 grid place-items-center rounded-2xl bg-card/60"><Icon name="lock" size={22} /></span>}
            </motion.button>
          )
        })}
      </div>
      <p className="mt-2 text-xs font-semibold text-muted">Sits under Easy / Medium / Hard. A finished piece then turns up in Medium and Hard boards.</p>
      {open && <div className="mt-4">
        <div className="mb-2 text-center font-display text-sm font-bold text-muted">{INFO[open].name.toUpperCase()} · BOARD {stage + 1} OF 3</div>
        <MiniBoard key={round} board={sets[open][stage]} kind={open} onSolved={solved} />
      </div>}
      {!open && done.bumper >= 3 && <Card className="mt-4 text-center"><b className="font-display">Bumpers now turn up in Medium and Hard.</b></Card>}
      <AnimatePresence>{card && <DebutCard kind={card} onGo={() => setCard(null)} />}</AnimatePresence>
    </div>
  )
}

/** Direction B: nothing new to pick. After three solved boards a robot finds the next piece. */
function Found() {
  const sets = useMemo(() => Object.fromEntries(KINDS.map(k => [k, debutSet(k)])) as Record<Kind, PBoard[]>, [])
  const EVERY = 3
  const [solved, setSolved] = useState(0)
  const [have, setHave] = useState(0)
  const [debut, setDebut] = useState<{ kind: Kind; stage: number } | null>(null)
  const [card, setCard] = useState(false)
  const [round, setRound] = useState(0)
  const next = KINDS[have]
  const fakeSolve = () => {
    sfx.win()
    const s = solved + 1
    setSolved(s)
    if (s % EVERY === 0 && next) window.setTimeout(() => { setDebut({ kind: next, stage: 0 }); setCard(true); SOUND.found() }, 500)
  }
  const done = () => {
    if (!debut) return
    window.setTimeout(() => {
      if (debut.stage < 2) { setDebut({ ...debut, stage: debut.stage + 1 }); setRound(r => r + 1) }
      else { setDebut(null); setHave(h => h + 1); sfx.levelUp() }
    }, 1300)
  }

  return (
    <div>
      {!debut && <Card className="text-center">
        <div className="font-display text-sm font-bold text-muted">MEDIUM · BOARD {solved + 1}</div>
        <p className="mt-1 font-semibold">A normal Medium board plays here{have ? <>, now with {KINDS.slice(0, have).map(k => INFO[k].name.toLowerCase()).join(', ')}</> : null}.</p>
        {next && <p className="mt-1 text-sm font-semibold text-muted">Something turns up in {EVERY - (solved % EVERY)} {EVERY - (solved % EVERY) === 1 ? 'board' : 'boards'}…</p>}
        <Btn tone="mint" className="mt-3 w-full" onClick={fakeSolve}>Fake: solve this board</Btn>
      </Card>}
      {debut && <div>
        <div className="mb-2 text-center font-display text-sm font-bold text-muted">{INFO[debut.kind].name.toUpperCase()} · BOARD {debut.stage + 1} OF 3</div>
        <MiniBoard key={`${debut.kind}${round}`} board={sets[debut.kind][debut.stage]} kind={debut.kind} onSolved={done} />
      </div>}
      <AnimatePresence>{card && debut && <DebutCard kind={debut.kind} onGo={() => setCard(false)} />}</AnimatePresence>
    </div>
  )
}

/** The unlock moment: the robot who found it holds the piece up, with its one-line rule. */
function DebutCard({ kind, onGo }: { kind: Kind; onGo: () => void }) {
  const I = INFO[kind], reduce = !!useReducedMotion()
  useEffect(() => { const t = window.setTimeout(() => SOUND[PIECE_SOUND[kind]](), 450); return () => clearTimeout(t) }, [kind])
  return (
    <motion.div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onGo}>
      <motion.div className="w-full max-w-sm rounded-3xl bg-card p-5 text-center shadow-[0_6px_0_var(--color-side)]" onClick={e => e.stopPropagation()}
        initial={reduce ? false : { scale: 0.6, y: 40 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9, opacity: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}>
        <div className="text-xs font-extrabold tracking-wide text-muted">NEW PIECE</div>
        <div className="relative mx-auto mt-2 h-28 w-40">
          <motion.div className="absolute left-0 top-6 size-20" initial={reduce ? false : { x: -30, rotate: -12 }} animate={{ x: 0, rotate: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 14, delay: 0.1 }}>
            <RobotBody i={I.finder} mood="wow" />
          </motion.div>
          <motion.div className="absolute right-0 top-0 size-20 rounded-2xl bg-soft p-2" initial={reduce ? false : { scale: 0, rotate: 40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 12, delay: 0.35 }}>
            <PieceIcon kind={kind} />
          </motion.div>
        </div>
        <h2 className="mt-2 font-display text-2xl font-bold">{I.found}</h2>
        <p className="mt-1 font-semibold text-body">{I.rule}</p>
        <Btn tone="violet" className="mt-4 w-full" onClick={onGo}>Try it</Btn>
      </motion.div>
    </motion.div>
  )
}

/* ---------------- a playable tiny board ---------------- */

const STEP_MS = 70

function MiniBoard({ board: b, kind, onSolved }: { board: PBoard; kind: Kind; onSolved: () => void }) {
  const reduce = !!useReducedMotion()
  const n = b.n
  const [pos, setPos] = useState(() => b.robots.slice())
  const [hist, setHist] = useState<number[][]>([])
  const [sel, setSel] = useState(0)
  const [home, setHome] = useState(false)
  const [busy, setBusy] = useState(false)
  const bodies = useRef<(HTMLDivElement | null)[]>([])
  const pieceEls = useRef<(HTMLDivElement | null)[]>([])
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = useCallback((fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }, [])
  const rc = (c: number) => [Math.floor(c / n), c % n] as const
  const pct = (k: number) => `${(k * 100) / n}%`
  const at = (c: number) => { const [r, k] = rc(c); return `translate(${k * 100}%, ${r * 100}%)` }
  const box = (c: number) => { const [r, k] = rc(c); return { left: pct(k), top: pct(r), width: pct(1), height: pct(1) } }

  /** A piece reacts when a robot touches it. */
  const poke = useCallback((k: number, how: 'bump' | 'door' | 'warp' | 'pad' | 'shut') => {
    const el = pieceEls.current[k]
    if (how === 'bump') SOUND.bonk(); else if (how === 'door') SOUND.flap(); else if (how === 'pad') SOUND.squelch(); else if (how === 'shut') sfx.thud()
    buzz(8)
    if (reduce || !el) return
    const frames: Record<string, Keyframe[]> = {
      bump: [{ scale: '1' }, { scale: '1.25' }, { scale: '0.92' }, { scale: '1' }],
      door: [{ scale: '1 1' }, { scale: '1 0.2' }, { scale: '1 1' }],
      shut: [{ translate: '0 0' }, { translate: '2px 0' }, { translate: '-2px 0' }, { translate: '0 0' }],
      warp: [{ scale: '1' }, { scale: '1.3' }, { scale: '1' }],
      pad: [{ scale: '1 1' }, { scale: '1.2 0.8' }, { scale: '0.95 1.05' }, { scale: '1 1' }],
    }
    el.animate(frames[how], { duration: how === 'pad' ? 320 : 240, easing: 'ease-out' })
  }, [reduce])

  function move(i: number, d: number) {
    if (home || busy) return
    const { to, path } = trace(b, pos, i, d)
    if (to === pos[i]) {
      const last = path[path.length - 1]
      if (last.event === 'door' && last.piece != null) poke(last.piece, 'shut'); else sfx.bump()
      if (!reduce) bodies.current[i]?.animate([{ rotate: '0deg' }, { rotate: '-9deg' }, { rotate: '9deg' }, { rotate: '0deg' }], { duration: 300 })
      return
    }
    const np = pos.slice(); np[i] = to
    setHist(h => [...h, pos]); setPos(np); setSel(i)
    const goal = i === 0 && to === b.target
    sfx.whirr(path.length - 1); sfx.voice(i)
    // Walk the path, one keyframe a cell. A portal shrinks the robot into one ring and pops it out of the other at once.
    const times: number[] = []
    path.forEach((st, k) => times.push(k === 0 ? 0 : times[k - 1] + (st.event === 'warp-out' ? 0 : STEP_MS)))
    const t = reduce ? 0 : times[times.length - 1] + 60
    const frames: Keyframe[] = path.map((st, k) => ({ transform: `${at(st.cell)} scale(${(st.event === 'warp-in' || st.event === 'warp-out') && k < path.length - 1 ? 0.1 : 1})`, offset: times[k] / times[times.length - 1] }))
    const wrap = bodies.current[i]?.parentElement
    if (!reduce && wrap) wrap.animate(frames, { duration: t - 60, easing: 'linear' })
    setBusy(true)
    path.forEach((s, k) => {
      if (s.piece == null) return
      const ms = reduce ? 0 : times[k]
      if (s.event === 'bump') later(() => poke(s.piece!, 'bump'), ms)
      else if (s.event === 'door') later(() => poke(s.piece!, 'door'), ms)
      else if (s.event === 'warp-in') later(() => { SOUND.warp(); poke(s.piece!, 'warp') }, ms)
      else if (s.event === 'pad') later(() => poke(s.piece!, 'pad'), ms)
    })
    later(() => {
      setBusy(false)
      const last = path[path.length - 1]
      if (last.event !== 'pad') sfx.knock()
      if (goal) {
        setHome(true); sfx.win()
        if (!reduce) bodies.current[0]?.animate([{ translate: '0 0', rotate: '0deg' }, { translate: '0 -30%', rotate: '180deg' }, { translate: '0 0', rotate: '360deg' }], { duration: 600, easing: 'ease-out' })
        later(onSolved, 200)
      }
    }, t)
  }
  const undo = () => { if (home || busy || !hist.length) return; sfx.tap(); setPos(hist[hist.length - 1]); setHist(h => h.slice(0, -1)) }
  const spots = home || busy ? [] : stopsFor(b, pos, sel)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const d = ({ ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 } as Record<string, number>)[e.key]
      if (d != null) { e.preventDefault(); move(sel, d) }
      else if (['1', '2'].includes(e.key) && +e.key - 1 < pos.length) setSel(+e.key - 1)
      else if (e.key.toLowerCase() === 'z') undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div>
      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Moves <b className={`num font-display text-lg ${hist.length > b.par ? 'text-coral' : 'text-ink'}`}>{hist.length}</b></span>
        <span className="text-sm font-extrabold text-muted">Par <b className="num font-display text-lg text-ink">{b.par}</b></span>
        <button type="button" aria-label="Undo" onClick={undo} className="grid size-10 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
      </div>
      <div className="relative mx-auto mt-3 aspect-square w-full max-w-[360px] rounded-3xl bg-card p-2 shadow-[0_6px_0_var(--color-side)] select-none">
        <div className="relative h-full w-full overflow-hidden rounded-2xl"
          onClick={e => {
            const r0 = e.currentTarget.getBoundingClientRect(), k = Math.floor(((e.clientX - r0.left) / r0.width) * n), r = Math.floor(((e.clientY - r0.top) / r0.height) * n), c = r * n + k
            const who = pos.indexOf(c)
            if (who >= 0) { setSel(who); sfx.voice(who); return }
            const s = spots.find(x => x.to === c)
            if (s) move(sel, s.dir)
          }}>
          {Array.from({ length: n * n }, (_, c) => { const [r, k] = rc(c); return <div key={c} className="absolute" style={{ ...box(c), background: (r + k) % 2 ? 'var(--color-line)' : 'var(--color-soft)' }} /> })}
          {b.pieces.map((p, k) => <PieceOnBoard key={k} piece={p} n={n} reduce={reduce} refFn={el => { pieceEls.current[k] = el }} />)}
          <div className="absolute z-[3] grid place-items-center" style={box(b.target)}>
            <svg viewBox="0 0 24 24" aria-hidden className="h-[64%] w-[64%] drop-shadow-[0_2px_0_#d64545]"><path fill="#ff6b6b" d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.5L12 17.2l-5.9 3.2 1.3-6.5L2.5 9.3l6.6-.8z" /></svg>
          </div>
          {spots.map(s => (
            <div key={s.dir} className="absolute z-[4] grid place-items-center" style={box(s.to)} aria-label={`Slide ${NAMES[sel]} ${['up', 'right', 'down', 'left'][s.dir]}`}>
              <i className={`h-[34%] w-[34%] rounded-full border-[3px] border-dashed ${reduce ? '' : 'animate-pulse'}`} style={{ borderColor: COLORS[sel][0], background: `${COLORS[sel][0]}38` }} />
            </div>
          ))}
          {pos.map((p, i) => (
            <div key={i} className="absolute left-0 top-0 z-[5]" style={{ width: pct(1), height: pct(1), transform: at(p) }}>
              <div ref={el => { bodies.current[i] = el }} className="absolute inset-[10%]" style={{ outline: sel === i && !home && pos.length > 1 ? '3px solid var(--color-ink)' : undefined, outlineOffset: 2, borderRadius: '28%' }}>
                <RobotBody i={i} mood={home && i === 0 ? 'happy' : 'idle'} />
              </div>
            </div>
          ))}
        </div>
      </div>
      <p className="mt-3 rounded-2xl bg-soft px-3 py-2 text-center text-[15px] font-bold">
        {home ? 'Zip is home!' : `${INFO[kind].rule}${pos.length > 1 ? ' Tap a robot to pick it.' : ''}`}
      </p>
    </div>
  )
}

/* ---------------- drawing ---------------- */

function RobotBody({ i, mood }: { i: number; mood: 'idle' | 'wow' | 'happy' }) {
  const ink = { fill: 'none', stroke: '#2a1f5c', strokeWidth: 2.3, strokeLinecap: 'round' } as const
  return (
    <div className="absolute inset-0 rounded-[28%]" style={{ background: COLORS[i][0], boxShadow: `inset 0 -5px 0 ${COLORS[i][1]}, 0 3px 0 rgba(0,0,0,.18)` }}>
      <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full" aria-hidden>
        {mood === 'happy' ? <path d="M9 18q4-5 8 0M23 18q4-5 8 0" {...ink} /> : [13, 27].map(x => <g key={x}><circle cx={x} cy={17} r={mood === 'wow' ? 6.4 : 5.6} fill="#fff" /><circle cx={x} cy={17} r={2.7} fill="#2a1f5c" /></g>)}
        {mood === 'wow' ? <ellipse cx={20} cy={28.5} rx={3} ry={3.6} fill="#2a1f5c" /> : mood === 'happy' ? <path d="M13 25.5h14q-1 7-7 7t-7-7z" fill="#2a1f5c" /> : <path d="M15 27q5 4 10 0" {...ink} />}
      </svg>
    </div>
  )
}

/** A piece drawn in its own square (for the trail and the debut card). */
function PieceIcon({ kind }: { kind: Kind }) {
  const p: Piece = kind === 'bumper' ? { kind, cell: 0, slant: '/' } : kind === 'door' ? { kind, cell: 0, dir: 1 } : kind === 'portal' ? { kind, a: 0, b: 0 } : { kind, cell: 0 }
  return <div className="relative h-full w-full rounded-xl bg-soft"><PieceArt piece={p} reduce /></div>
}

/** A piece placed on the board. Portals draw both rings; a door sits on the edge it guards. */
function PieceOnBoard({ piece: p, n, reduce, refFn }: { piece: Piece; n: number; reduce: boolean; refFn: (el: HTMLDivElement | null) => void }) {
  const box = (c: number) => ({ left: `${((c % n) * 100) / n}%`, top: `${(Math.floor(c / n) * 100) / n}%`, width: `${100 / n}%`, height: `${100 / n}%` })
  if (p.kind === 'portal') {
    return <>{[p.a, p.b].map((c, k) => <div key={k} ref={k === 0 ? refFn : undefined} className="absolute z-[2]" style={box(c)}><PieceArt piece={p} reduce={reduce} /></div>)}</>
  }
  if (p.kind === 'door') {
    // Centre the door on the edge between its cell and the next one.
    const r = Math.floor(p.cell / n), c = p.cell % n, dr = [-1, 0, 1, 0][p.dir], dc = [0, 1, 0, -1][p.dir]
    return <div ref={refFn} className="absolute z-[3]" style={{ left: `${((c + dc / 2) * 100) / n}%`, top: `${((r + dr / 2) * 100) / n}%`, width: `${100 / n}%`, height: `${100 / n}%` }}><PieceArt piece={p} reduce={reduce} /></div>
  }
  return <div ref={refFn} className="absolute z-[2]" style={box(p.cell)}><PieceArt piece={p} reduce={reduce} /></div>
}

function PieceArt({ piece: p, reduce }: { piece: Piece; reduce: boolean }) {
  const I = INFO[p.kind]
  if (p.kind === 'bumper') {
    const flip = p.slant === '\\'
    return (
      <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full" aria-label={`Bumper ${p.slant}`} style={{ transform: flip ? 'scaleX(-1)' : undefined }}>
        <line x1={8} y1={32} x2={32} y2={8} stroke={I.side} strokeWidth={8} strokeLinecap="round" transform="translate(0 2)" />
        <line x1={8} y1={32} x2={32} y2={8} stroke={I.tone} strokeWidth={8} strokeLinecap="round" />
        <circle cx={8} cy={32} r={3} fill="#fff" fillOpacity={0.7} /><circle cx={32} cy={8} r={3} fill="#fff" fillOpacity={0.7} />
      </svg>
    )
  }
  if (p.kind === 'door') {
    // Drawn pointing right; rotated to the door's direction. The flap stands on the edge, the arrow says which way through.
    return (
      <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full overflow-visible" aria-label={`One-way door, through ${['up', 'right', 'down', 'left'][p.dir]}`} style={{ transform: `rotate(${(p.dir - 1) * 90}deg)` }}>
        <rect x={17} y={4} width={6} height={32} rx={3} fill={I.side} />
        <rect x={16} y={3} width={6} height={32} rx={3} fill={I.tone} />
        <path d="M24 14l7 6-7 6" fill="none" stroke="#2a1f5c" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }
  if (p.kind === 'portal') {
    return (
      <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full" aria-label="Portal">
        <circle cx={20} cy={20} r={14} fill={`${I.tone}55`} stroke={I.side} strokeWidth={3} />
        <circle cx={20} cy={20} r={9} fill="none" stroke={I.tone} strokeWidth={3} strokeDasharray="6 5" className={reduce ? '' : 'origin-center animate-[spin_3s_linear_infinite]'} />
        <circle cx={20} cy={20} r={3} fill="#fff" fillOpacity={0.8} />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full" aria-label="Sticky pad">
      <path d="M8 26q-3-10 6-13q6-6 13 0q9 3 5 13q-2 6-12 6t-12-6z" fill={I.side} transform="translate(0 2)" />
      <path d="M8 26q-3-10 6-13q6-6 13 0q9 3 5 13q-2 6-12 6t-12-6z" fill={I.tone} />
      <circle cx={15} cy={19} r={2.2} fill="#fff" fillOpacity={0.6} /><circle cx={25} cy={23} r={1.6} fill="#fff" fillOpacity={0.6} />
    </svg>
  )
}
