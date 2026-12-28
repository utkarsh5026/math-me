import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { useShowLoop } from '../components/ChaserStage'
import type { ChaserShow } from '../components/chaserShow'
import { makeCanvas } from '../components/StampedeStage'
import { DIRS, WAIT } from '../lib/chaser'
import { useImmersive } from '../lib/immersive'
import { useTheme } from '../lib/theme'
import { drawMonster, LOOKS, type Mood } from './chaser-monster-art'
import { MonsterShow, showHeight, type Tell } from './chaser-monster-show'
import { play } from './chaser-monster-sound'
import { generate, KINDS, LEVELS, pattern, solve, turn, type Board, type Kind, type Level } from './chaser-monsters'

/**
 * Chaser, prototype: four new monsters, playable. Real boards with an exact
 * par, but nothing is saved: no XP, no stats, no How to play yet.
 */
const INFO: Record<Kind, { move: string; trick: string; why: string; lines: string[] }> = {
  pi: { move: 'Two hops. Sticks stop it.', trick: 'The one you know.', why: 'Pi only ever hops straight at you, so a stick between you stops it dead.', lines: ['Two hops for every step!', 'Closer…'] },
  gobb: { move: 'One long roll. It can’t stop until it hits something.', trick: 'Let it roll past, then go.', why: 'Gobb only ever stops against a stick or the rim. So look at where a roll would end, not at where Gobb is: once it has rolled past you, it’s far away again.', lines: ['No brakes!', 'Coming throoough!', 'Clonk.', 'Which way is up?'] },
  boing: { move: 'Two leaps, two squares each, right over the sticks.', trick: 'It’s safest right beside it.', why: 'Every leap is two squares, so an odd row stays odd and an odd column stays odd. Out of all these squares, Boing can only ever land on the dark ones.', lines: ['Boing!', 'What licorice?', 'I hate being this close!', 'Ribbit.'] },
  floss: { move: 'One slow float, straight through the sticks.', trick: 'One wait changes everything.', why: 'You both move one square a turn, so the number of steps between you stays odd or stays even. Turn on its pattern to see the odd squares: start your turn on one, and Floss can’t catch you unless you wait or walk into it. Waiting once switches odd and even.', lines: ['Wooo…', 'Walls are for solids.', 'I’m right behind you.', 'So light. So hungry.'] },
  gumbo: { move: 'Hops once, then twice, then three times, then naps.', trick: 'Count along. Run at the nap.', why: 'Gumbo repeats every four turns: 1, 2, 3, nap. That’s six hops for your four steps. Hide behind a stick for the big one, then use the nap.', lines: ['One… two… three…', 'So sleepy…', 'Just five more minutes.', 'Now where was I?'] },
}

/** A monster on its card, bobbing and blinking, and jumping when it's picked. */
function Portrait({ kind, on }: { kind: Kind; on: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null), calm = !!useReducedMotion()
  useEffect(() => {
    const c = cv.current?.getContext('2d'), t0 = performance.now()
    let raf = 0
    const frame = (now: number) => {
      if (!calm) raf = requestAnimationFrame(frame)
      if (!c) return
      const t = (now - t0) / 1000, hop = on && !calm ? Math.abs(Math.sin(t * 5)) : 0
      const nap = kind === 'gumbo' && !on, mood: Mood = nap ? 'sleep' : on ? 'gotcha' : 'hunt'
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 144, 144); c.translate(72, 128 - hop * 12); c.scale(1.02, 1.02 * (1 + (calm ? 0 : Math.sin(t * 3) * 0.025)))
      drawMonster(c, kind, { mood, look: { x: Math.sin(t * 0.9), y: 0.3, shut: !calm && t % 3 > 2.88 }, t: calm ? 0 : t, kick: 0, up: hop, swing: 0, spin: kind === 'gobb' && !calm && !on && t % 5 > 4 ? ((t % 5) - 4) * Math.PI * 2 : 0, air: kind === 'boing' ? hop : 0 })
      
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [kind, on, calm])
  return <canvas ref={cv} width={144} height={144} className="mx-auto block size-[60px]" aria-hidden />
}

export default function ChaserMonsters() {
  const [run, setRun] = useState<{ kind: Kind; level: Level; board: Board; n: number }>(() => ({ kind: 'gobb', level: 'Learn', board: generate('gobb', 'Learn'), n: 0 }))
  const deal = (kind: Kind, level: Level) => setRun(r => ({ kind, level, board: generate(kind, level), n: r.n + 1 }))
  const { kind, level } = run
  // The tab bar would cover the tray.
  useImmersive(true)
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Chaser: new monsters" sub="Get out before you’re caught." back="/lab" />
      <div className="mb-3 grid grid-cols-5 gap-1.5">
        {KINDS.map(k => (
          <button key={k} type="button" aria-pressed={k === kind} onClick={() => deal(k, level)}
            className={`rounded-2xl bg-card pb-1.5 pt-1 font-display text-sm font-bold transition-transform active:translate-y-[3px] ${k === kind ? 'translate-y-[3px] outline-4 outline-violet' : 'shadow-[0_4px_0_var(--color-side)]'}`}>
            <Portrait kind={k} on={k === kind} />{LOOKS[k].name}
          </button>
        ))}
      </div>
      <motion.div key={kind} initial={{ scale: 0.94 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 20 }} className="mb-2 rounded-2xl bg-soft px-3 py-1.5 text-center">
        <p className="font-display text-base font-bold leading-snug">{INFO[kind].move}</p>
        <p className="text-[15px] font-bold text-body">{INFO[kind].trick}</p>
      </motion.div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <Segmented value={level} onChange={l => deal(kind, l)} options={LEVELS.map(v => ({ v, label: v }))} />
        <Btn tone="white" depth={4} className="px-3 py-2 text-base" onClick={() => deal(kind, level)}>New</Btn>
      </div>
      <Game key={run.n} board={run.board} sweet={run.n} onNext={() => deal(kind, level)} />
    </div>
  )
}

function Game({ board: b, sweet, onNext }: { board: Board; sweet: number; onNext: () => void }) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark'
  const show = useRef<MonsterShow | null>(null)
  const [, redraw] = useState(0)
  const [say, setSay] = useState(() => INFO[b.kind].lines[0])
  const [moves, setMoves] = useState(0)
  const [state, setState] = useState<'play' | 'caught' | 'won'>('play')
  const [aid, setAid] = useState({ next: false, pattern: false })
  /** Playing the shortest way out by itself. */
  const [auto, setAuto] = useState(false)
  const cv = useShowLoop(show as unknown as RefObject<ChaserShow | null>)

  useEffect(() => {
    const s = new MonsterShow({
      board: b, sweet, calm, dark, make: makeCanvas, tell: (e: Tell) => {
        if (show.current !== s) return
        play(e, b.kind)
        if (e.k === 'turn') { setMoves(e.moves); if (e.t.out === 'play') { const l = INFO[b.kind].lines; setSay(l[Math.floor(Math.random() * l.length)]) } }
        else if (e.k === 'caught') { setState('caught'); setSay('Got you!') }
        else if (e.k === 'won') { setState('won'); setSay('Hey! Come back!') }
        else if (e.k === 'undo') { setMoves(s.hist.length - 1); setState('play') }
        redraw(x => x + 1)
      },
    })
    show.current = s
    return () => { if (show.current === s) show.current = null }
    // The theme and the motion setting are handed over below, so changing one never restarts a board.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b, sweet])
  useEffect(() => { show.current?.setLook(dark, calm) }, [dark, calm])

  const s = show.current, you = s?.you ?? b.you, foe = s?.pi ?? b.foe, beat = s?.beat ?? 0
  const aids = useMemo(() => {
    // Boing's squares light up once you're out.
    if (state === 'won' && b.kind === 'boing') return { rings: [], trap: null, to: null, tint: pattern(b.kind, b.n, foe)! }
    if (state !== 'play' || (!aid.next && !aid.pattern)) return null
    const steps = turn(b, b.kind, you, foe, beat, WAIT).steps
    return { rings: aid.next ? steps.flatMap(x => (x.k === 'go' ? [x.to] : [])) : [], trap: null, to: null, tint: aid.pattern ? pattern(b.kind, b.n, foe) ?? [] : [] }
  }, [b, you, foe, beat, state, aid])
  useEffect(() => { if (show.current) show.current.aids = aids }, [aids])
  const lost = state === 'play' && moves > 0 && !solve(b, b.kind, you, foe, beat)

  // Watch it: the shortest way out from here, one move each time the tray is still.
  useEffect(() => {
    if (!auto || state !== 'play') return
    const id = window.setInterval(() => {
      const q = show.current
      if (!q || q.busy || q.state !== 'play') return
      const way = solve(b, b.kind, q.you, q.pi, q.beat)
      if (way) q.go(way[0]); else setAuto(false)
    }, 260)
    return () => window.clearInterval(id)
  }, [auto, state, b])

  const go = (m: number) => { setAuto(false); show.current?.go(m) }
  const undo = () => { setAuto(false); show.current?.undo() }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest?.('input, textarea, button')) return
      const d = ({ ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, ' ': WAIT } as Record<string, number>)[e.key]
      if (d != null) { e.preventDefault(); go(d) } else if (e.key.toLowerCase() === 'z') undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const tap = (x: number, y: number) => {
    const q = show.current, r = cv.current?.getBoundingClientRect()
    if (!q || !r) return
    const cell = q.cellAt(x - r.left, y - r.top), { n } = q
    if (cell < 0) return
    if (cell === q.you) { go(WAIT); return }
    const dr = Math.floor(cell / n) - Math.floor(q.you / n), dc = (cell % n) - (q.you % n), d = DIRS.findIndex(D => D.dr === dr && D.dc === dc)
    if (d >= 0) go(d)
  }
  const hasPattern = b.kind === 'boing' || b.kind === 'floss'

  return <>
    <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 text-sm font-extrabold text-muted shadow-[0_5px_0_var(--color-side)]">
      <span>Moves <b className={`num font-display text-lg ${moves > b.par ? 'text-coral' : 'text-ink'}`}>{moves}</b></span>
      <span>Par <b className="num font-display text-lg text-ink">{b.par}</b></span>
    </div>
    <p className="my-2 text-center font-display font-semibold" aria-live="polite">{LOOKS[b.kind].name}: {say}</p>
    <canvas ref={cv} role="img" aria-label={`Tray, ${b.n} by ${b.n}, with ${LOOKS[b.kind].name}. You have made ${moves} moves.`} onPointerDown={e => tap(e.clientX, e.clientY)}
      className="mx-auto block w-full max-w-[460px] rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `1000 / ${showHeight(1000)}`, touchAction: 'manipulation' }} />

    {state === 'caught' && <Card tone="coral" className="mt-4 flex items-center gap-3 text-white"><p className="min-w-0 flex-1 font-display text-xl font-bold">{LOOKS[b.kind].name} caught you!</p><Btn tone="white" onClick={undo}>Undo</Btn></Card>}
    {state === 'won' && (
      <Card className="mt-4">
        <p className="font-display text-xl font-bold">{moves <= b.par ? 'Out, right on par!' : `Out in ${moves}. Par is ${b.par}.`}</p>
        <p className="mt-1 font-semibold leading-relaxed text-body">{INFO[b.kind].why}</p>
        <Btn tone="mint" className="mt-3 w-full" onClick={onNext}>Next board</Btn>
      </Card>
    )}
    {lost && <p className="mt-3 rounded-2xl bg-soft px-3 py-2 text-center text-[15px] font-bold" aria-live="polite">No way out from here. Undo a few moves.</p>}

    {state !== 'won' && <>
      <div className="mt-4 flex items-center justify-center gap-5">
        <div className="grid grid-cols-3 gap-2">
          <span /><Arrow d={0} go={go} /><span />
          <Arrow d={3} go={go} />
          <Btn tone="white" depth={4} silent className="grid h-14 w-14 place-items-center !p-0 text-sm" onClick={() => go(WAIT)}>Wait</Btn>
          <Arrow d={1} go={go} />
          <span /><Arrow d={2} go={go} /><span />
        </div>
        <div className="grid w-36 gap-2">
          <Btn tone="white" depth={4} className="px-3 py-2.5 text-base" disabled={!moves} onClick={undo}>Undo</Btn>
          <Btn tone="sky" depth={4} className="px-3 py-2.5 text-base" disabled={state !== 'play' || lost} onClick={() => setAuto(a => !a)}>{auto ? 'Stop' : 'Watch it'}</Btn>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <Toggle on={aid.next} label="Show its next move" set={next => setAid(a => ({ ...a, next }))} />
        {hasPattern && <Toggle on={aid.pattern} label="Show its pattern" set={p => setAid(a => ({ ...a, pattern: p }))} />}
      </div>
    </>}
  </>
}

function Toggle({ on, label, set }: { on: boolean; label: string; set: (v: boolean) => void }) {
  return <button type="button" aria-pressed={on} onClick={() => set(!on)} className={`rounded-full px-4 py-2 text-[15px] font-extrabold ${on ? 'bg-violet text-white' : 'bg-card text-body shadow-[0_3px_0_var(--color-side)]'}`}>{label}</button>
}

function Arrow({ d, go }: { d: number; go: (d: number) => void }) {
  return (
    <Btn tone="orange" depth={4} silent className="grid h-14 w-14 place-items-center !p-0" onClick={() => go(d)} aria-label={['Step up', 'Step right', 'Step down', 'Step left'][d]}>
      <svg viewBox="0 0 24 24" width="24" height="24" style={{ transform: `rotate(${d * 90}deg)` }} aria-hidden><path d="M12 4l7 8h-4v7H9v-7H5z" fill="currentColor" /></svg>
    </Btn>
  )
}
