import { useCallback, useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { LevelBar } from '../components/PuzzleKit'
import { Icon } from '../components/icons'
import { DIRS, generate, LEVELS, piStep, RULES, turn, WAIT, type Board, type Level } from '../lib/chaser'
import { parRange, starsFor } from '../lib/puzzle'
import { useTheme } from '../lib/theme'
import { buzz } from '../lib/sound'
import { ChaserShow, type Style, type Tell } from './chaser-show'
import { SWEETS } from './chaser-art'
import { sounds } from './chaser-sound'

/**
 * Prototype: Chaser with weight. The rules, boards and par are the real ones
 * (src/lib/chaser.ts); only what you see and hear is new. Three looks of the
 * same game, and four buttons that jump straight to its biggest moments.
 */
const LOOKS: { v: Style; label: string; text: string }[] = [
  { v: 'big', label: 'Big Pi', text: 'Pi towers over the tray, and every stomp ripples through the biscuits.' },
  { v: 'bouncy', label: 'Bouncy', text: 'The tray you know, with everything on it made of rubber.' },
  { v: 'comic', label: 'Comic', text: 'A comic page, with a close-up of the chase on top.' },
]
type Moment = 'stuck' | 'near' | 'caught' | 'out'
const MOMENTS: { k: Moment; label: string }[] = [{ k: 'stuck', label: 'Pi gets stuck' }, { k: 'near', label: 'Near miss' }, { k: 'caught', label: 'Caught' }, { k: 'out', label: 'Escape' }]

const SAY = {
  start: ['Two hops for every step of yours!', 'I always come straight for you.', "You can't outrun me."],
  chase: ['Here I come!', 'Closer…', 'Nowhere to run!', 'Hop, hop!'],
  stuck: ['Hey! Licorice in my way!', 'Ow. Who put that there?', "I can't get round!", 'My poor nose.'],
  again: ['AGAIN?!', 'This stick hates me.', 'I meant to do that.'],
  caught: ["Tag, you're it!", 'Got you!', 'Too slow!'],
  won: ['My nose!', 'Licorice, my only weakness.', 'Rematch!'],
}
const pick = (a: readonly string[]) => a[Math.floor(Math.random() * a.length)]

/** A board standing one move before a moment, and that move. */
function before(k: Moment): { board: Board; move: number } {
  for (;;) {
    const b = generate('Easy'), n = b.n, you = Math.floor(Math.random() * n * n), pi = Math.floor(Math.random() * n * n), move = Math.floor(Math.random() * 4)
    if (you === pi || you === b.exit || pi === b.exit) continue
    const t = turn(b, you, pi, move), gap = Math.abs((t.you % n) - (t.pi % n)) + Math.abs(Math.floor(t.you / n) - Math.floor(t.pi / n))
    const fits = k === 'stuck' ? t.out === 'play' && t.bumps.length === 2 && gap <= 2
      : k === 'near' ? t.out === 'play' && !t.bumps.length && gap === 1 && piStep(n, b.walls, t.pi, t.you).bump === null
        : k === 'caught' ? t.out === 'caught' && t.path.length === 3
          : t.out === 'won' && gap >= 2 && gap <= 5
    if (fits) return { board: { ...b, you, pi }, move }
  }
}

export default function ChaserAlive() {
  const [style, setStyle] = useState<Style>('big')
  const [level, setLevel] = useState<Level>('Easy')
  const [deal, setDeal] = useState<{ board: Board; id: number; move?: number }>(() => ({ board: generate('Easy'), id: 1 }))
  const next = (l = level) => { setLevel(l); setDeal(d => ({ board: generate(l), id: d.id + 1 })) }
  const show = (k: Moment) => setDeal(d => ({ ...before(k), id: d.id + 1 }))
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Chaser, alive" sub="Same rules, same boards. Only what you see and hear is new." back="/lab" />
      <div className="mb-1 flex justify-center"><Segmented value={style} onChange={setStyle} options={LOOKS.map(l => ({ v: l.v, label: l.label }))} /></div>
      <p className="mb-3 text-center text-sm font-bold text-muted">{LOOKS.find(l => l.v === style)!.text}</p>
      <LevelBar levels={LEVELS} level={level} onLevel={next} onNew={() => next()} tone="orange" info={<span>{RULES[level].n}×{RULES[level].n} · par {parRange(RULES[level].par)}</span>} />
      <Game key={`${style}-${deal.id}`} style={style} board={deal.board} first={deal.move} sweet={deal.id} onNext={() => next()} onAgain={() => setDeal(d => ({ ...d, id: d.id + 6 }))} />
      <Card className="mt-6">
        <h2 className="font-display text-lg font-bold">Jump to a moment</h2>
        <p className="mb-3 text-sm font-semibold text-muted">Each one plays by itself on a new tray.</p>
        <div className="grid grid-cols-2 gap-2">{MOMENTS.map(m => <Btn key={m.k} tone="lilac" depth={4} className="px-2 py-2.5 text-base" onClick={() => { show(m.k); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>{m.label}</Btn>)}</div>
      </Card>
    </div>
  )
}

function Game({ style, board: b, first, sweet, onNext, onAgain }: { style: Style; board: Board; first?: number; sweet: number; onNext: () => void; onAgain: () => void }) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark'
  const cv = useRef<HTMLCanvasElement>(null), show = useRef<ChaserShow | null>(null)
  const [moves, setMoves] = useState(0)
  const [out, setOut] = useState<'play' | 'caught' | 'won'>('play')
  const [done, setDone] = useState(false)
  const [say, setSay] = useState(() => pick(SAY.start))

  const tell = useCallback((e: Tell) => {
    if (e.k === 'turn') { setMoves(e.moves); if (e.t.out === 'play') setSay(pick(e.t.bumps.length ? ((show.current?.row ?? 0) > 0 ? SAY.again : SAY.stuck) : SAY.chase)) }
    else if (e.k === 'drop') sounds.drop()
    else if (e.k === 'thud') { sounds.thud(); buzz(35) }
    else if (e.k === 'step') sounds.step()
    else if (e.k === 'wait') sounds.wait()
    else if (e.k === 'blocked') { sounds.blocked(); buzz(12); setSay('Licorice. No way through.') }
    else if (e.k === 'hop') { sounds.hop(style === 'big', e.nth); if (style === 'big') buzz(14) }
    else if (e.k === 'bonk') { if (e.row) { sounds.bonk(e.row); buzz(45) } else sounds.tap() }
    else if (e.k === 'near') { sounds.near(); buzz(25) }
    else if (e.k === 'phew') sounds.phew()
    else if (e.k === 'leap') sounds.leap()
    else if (e.k === 'caught') { sounds.caught(); buzz(130); setOut('caught'); setSay(pick(SAY.caught)) }
    else if (e.k === 'door') sounds.door()
    else if (e.k === 'slam') { sounds.slam(); buzz(90) }
    else if (e.k === 'won') { sounds.won(); setOut('won'); setSay(pick(SAY.won)); window.setTimeout(() => setDone(true), calm ? 300 : 1300) }
    else if (e.k === 'undo') { sounds.undo(); setOut('play') }
  }, [style, calm])

  useEffect(() => {
    const s = new ChaserShow({ board: b, style, sweet, calm, dark, tell, make: (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c } })
    show.current = s
    if (import.meta.env.DEV) (window as unknown as { chaser?: ChaserShow }).chaser = s
    let raf = 0, last = performance.now(), wait = first === undefined ? -1 : calm ? 0.8 : 2
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)), el = cv.current, c = el?.getContext('2d')
      last = now
      if (wait > 0 && (wait -= dt) <= 0 && first !== undefined && s.hist.length === 1) s.go(first)
      s.update(dt)
      if (!el || !c) return
      const w = el.clientWidth, h = el.clientHeight, d = Math.min(2, window.devicePixelRatio || 1)
      if (!w || !h) return
      if (el.width !== Math.round(w * d) || el.height !== Math.round(h * d)) { el.width = Math.round(w * d); el.height = Math.round(h * d) }
      c.setTransform(d, 0, 0, d, 0, 0); s.draw(c, w, h)
    }
    raf = requestAnimationFrame(frame)
    return () => { cancelAnimationFrame(raf); show.current = null }
    // A new board, look or theme gets a show of its own.
  }, [b, style, sweet, calm, dark, tell, first])

  const go = useCallback((m: number) => show.current?.go(m), [])
  const undo = useCallback(() => { const s = show.current; if (s?.undo()) setMoves(s.hist.length - 1) }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest?.('input, textarea, button')) return
      const d = ({ ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, ' ': WAIT } as Record<string, number>)[e.key]
      if (d !== undefined) { e.preventDefault(); go(d) } else if (e.key.toLowerCase() === 'z') undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, undo])

  const tap = (x: number, y: number) => {
    const s = show.current, r = cv.current?.getBoundingClientRect()
    if (!s || !r) return
    const cell = s.cellAt(x - r.left, y - r.top)
    if (cell < 0) return
    if (cell === s.you) { go(WAIT); return }
    const dr = Math.floor(cell / b.n) - Math.floor(s.you / b.n), dc = (cell % b.n) - (s.you % b.n), d = DIRS.findIndex(q => q.dr === dr && q.dc === dc)
    if (d >= 0) go(d)
  }
  const live = out === 'play', stars = starsFor(moves, b.par, false)

  return <>
    <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
      <span className="text-sm font-extrabold text-muted">Moves <b className={`num font-display text-lg ${moves > b.par ? 'text-coral' : 'text-ink'}`}>{moves}</b></span>
      <span className="text-sm font-extrabold text-muted">Par <b className="num font-display text-lg text-ink">{b.par}</b></span>
      <button type="button" aria-label="Restart this board" onClick={onAgain} className="grid size-10 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
    </div>
    <p className="my-3 text-center font-display font-semibold" aria-live="polite"><span className="rounded-2xl bg-card px-3 py-2 shadow-[0_3px_0_var(--color-side)]">Pi: {say}</span></p>
    <canvas ref={cv} role="img" aria-label={`Chaser tray, ${b.n} by ${b.n}. You are a ${SWEETS[sweet % 6].name.toLowerCase()} and have made ${moves} moves.`}
      onPointerDown={e => tap(e.clientX, e.clientY)} className="block w-full rounded-3xl shadow-[0_6px_0_var(--color-side)]"
      style={{ aspectRatio: `1000 / ${ChaserShow.height(style, 1000)}`, touchAction: 'manipulation' }} />

    {out === 'caught' && (
      <Card tone="coral" className="mt-4 flex items-center gap-3 text-white">
        <div className="min-w-0 flex-1"><p className="font-display text-xl font-bold">Pi caught you!</p><p className="font-semibold opacity-90">Undo is free. Where could Pi get stuck?</p></div>
        <Btn tone="white" onClick={undo}>Undo</Btn>
      </Card>
    )}
    {done
      ? <Card className="mt-4 text-center">
          <p className="font-display text-2xl font-bold">You got out!</p>
          <p className="mb-3 font-semibold text-muted">{moves} moves, par {b.par}. {stars} of 3 stars.</p>
          <Btn tone="orange" className="w-full" onClick={onNext}>Next board</Btn>
        </Card>
      : <div className="mt-4 flex items-center justify-center gap-5">
          <div className="grid grid-cols-3 gap-2">
            <span /><Arrow d={0} go={go} off={!live} /><span />
            <Arrow d={3} go={go} off={!live} />
            <Btn tone="white" depth={4} silent className="grid h-14 w-14 place-items-center !p-0 text-sm" disabled={!live} onClick={() => go(WAIT)}>Wait</Btn>
            <Arrow d={1} go={go} off={!live} />
            <span /><Arrow d={2} go={go} off={!live} /><span />
          </div>
          <Btn tone="white" depth={4} silent className="px-5 py-3 text-base" disabled={!moves || out === 'won'} onClick={undo}>Undo</Btn>
        </div>}
    <p className="mt-3 text-center text-sm font-semibold text-muted">Tap a square next to you to step there, or tap yourself to wait.</p>
  </>
}

function Arrow({ d, go, off }: { d: number; go: (d: number) => void; off: boolean }) {
  return (
    <Btn tone="orange" depth={4} silent className="grid h-14 w-14 place-items-center !p-0" disabled={off} onClick={() => go(d)} aria-label={['Step up', 'Step right', 'Step down', 'Step left'][d]}>
      <svg viewBox="0 0 24 24" width="24" height="24" style={{ transform: `rotate(${d * 90}deg)` }} aria-hidden><path d="M12 4l7 8h-4v7H9v-7H5z" fill="currentColor" /></svg>
    </Btn>
  )
}
