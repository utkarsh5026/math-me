import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { HintBtn, LevelBar, parResult, type Retry, useRetry } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import { Icon } from '../components/icons'
import { AchooBoard, CAST, Face, flight, Panels, type Beat } from '../components/AchooPieces'
import AchooHowTo from '../components/AchooHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import { advise, aim, generate, levelKey, LEVELS, movers, room, RULES, run, saver, starsFor, twist, xpForBoard, type Board, type Level, type Nudge } from '../lib/achoo'
import { CAPPED_STARS, gaveMove, HINT_STEPS, parRange } from '../lib/puzzle'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Achoo, the Comic design: nudge the creatures, press Achoo! and watch the
 * chain. Every sneeze leaves a panel behind, and tapping one shows that moment
 * on the board again, so a wet cake explains itself. The rules, par and the
 * board maker live in src/lib/achoo.ts.
 */

/** A first visit opens on Learn; after that, the last level picked. */
const LEVEL_KEY = 'mathme:achoo:level'

export default function Achoo() {
  const [deck, setDeck] = useState(() => {
    const level = loadPref<Level>(LEVEL_KEY, 'Learn', LEVELS)
    return { level, board: generate(level), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (level: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, level)
    setDeck(e => ({ level, board: generate(level, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = deck, R = RULES[level]
  const help = useHowTo('achoo')
  const retry = useRetry(board, () => setRound(r => r + 1))

  return <>
    <Game key={round} board={board} kicker={`${level.toUpperCase()} · BOARD ${n}`} paused={help.open} onHelp={help.show} onNext={() => deal(level, false)} retry={retry}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} onNew={() => { markTried('achoo'); deal(level, false) }} tone="coral"
        info={<span className="whitespace-nowrap">{R.creatures} sneezes · par {parRange(R.par)}</span>} />} />
    <AnimatePresence>{help.open && <AchooHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

/** set: you nudge. run: the chain plays. oops: a cake got wet. won: every cake is dry. */
type Phase = 'set' | 'run' | 'oops' | 'won'
/** Milliseconds for the breath in, for a sneeze's landing, and for the pause after the chain. */
const GASP = 300, LAND = 340, PAUSE = 1100
const WAY = ['up', 'right', 'down', 'left']
const where = (n: number, c: number) => `row ${Math.floor(c / n) + 1}, column ${(c % n) + 1}`

function Game({ board: b, kicker, paused, onHelp, onNext, retry, picker }: { board: Board; kicker: string; paused: boolean; onHelp: () => void; onNext: () => void; retry: Retry; picker: ReactNode }) {
  const reduce = !!useReducedMotion(), N = b.pos.length
  const [pos, setPos] = useState<readonly number[]>(b.pos)
  const [hist, setHist] = useState<(readonly number[])[]>([])
  const [sel, setSel] = useState<number | null>(null)
  const [phase, setPhase] = useState<Phase>('set')
  const [beat, setBeat] = useState<Beat>({ k: 0, stage: 'gasp' })
  /** The setup the last run started from. Its panels stay, to be looked back at. */
  const [ran, setRan] = useState<readonly number[] | null>(null)
  const [peek, setPeek] = useState<number | null>(null)
  const [msg, setMsg] = useState('')
  const [hint, setHint] = useState(0)
  const [advice, setAdvice] = useState<Nudge | null>(null)
  const [wetRun, setWetRun] = useState(false)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const started = useRef<number | null>(null)

  const chain = useMemo(() => (ran ? run(b, ran) : null), [b, ran])
  const ringed = useMemo(() => (hint >= 2 ? movers(b) : []), [b, hint])
  const nudges = hist.length, live = phase === 'set', capped = wetRun || gaveMove(hint)

  // Once you play, the tab bar goes and the board scrolls up, so the board, the panels and the buttons share one screen.
  const top = useRef<HTMLDivElement>(null), [under, setUnder] = useState(false), busy = under && !celebrate
  useImmersive(busy)
  useEffect(() => { if (busy) top.current?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' }) }, [busy, reduce])
  const begin = () => { started.current ??= performance.now(); setUnder(true) }

  const settle = useCallback(() => {
    if (!chain) return
    setBeat({ k: N - 1, stage: 'land' })
    if (chain.wet.length) { markTried('achoo'); setWetRun(true); setPhase('oops'); buzz(80); return }
    const stars = starsFor(nudges, b.par, capped), par = nudges <= b.par && !capped
    const ms = started.current === null ? 0 : performance.now() - started.current
    setWon({ stars, reward: completeOther('achoo', { paid: retry.paid, correct: 1, attempted: 1, durationMs: ms, score: nudges, xp: xpForBoard(b.level, stars), tag: levelKey(b.level), stars, helped: capped, par }) })
    setPhase('won'); buzz(60)
    sfx.solved(stars === 3)
    if (!reduce) blast(0.7)
  }, [chain, N, nudges, b, capped, reduce, retry.paid])

  // The chain plays itself: breathe in, blow, land, next creature.
  useEffect(() => {
    let id = 0
    const after = (ms: number, f: () => void) => { id = window.setTimeout(f, ms) }
    if (phase === 'run' && chain) {
      const { k, stage } = beat, s = chain.sneezes[k]
      if (stage === 'gasp') { sfx.achooGasp(k); after(GASP, () => setBeat({ k, stage: 'blow' })) }
      else if (stage === 'blow') { sfx.achoo(k); after(flight(s), () => setBeat({ k, stage: 'land' })) }
      else {
        if (s.hit === 'cake') { sfx.squelch(); buzz(40) } else if (s.target !== null && s.to !== s.at) sfx.boing(); else if (s.at !== null) sfx.bump()
        after(LAND, () => { if (k + 1 < N) setBeat({ k: k + 1, stage: 'gasp' }); else settle() })
      }
    } else if (phase === 'oops' && chain) after(PAUSE, () => {
      setPhase('set'); setPeek(chain.wet[0])
      setMsg(`Sneeze ${chain.wet[0] + 1} got a cake. Tap a panel to look back, then nudge again.`)
    })
    else if (phase === 'won') after(PAUSE, () => setCelebrate(true))
    return () => clearTimeout(id)
  }, [phase, beat, chain, N, settle])

  /** Anything the player does ends looking back and clears the last message. */
  const act = () => { setPeek(null); setMsg(''); setAdvice(null) }
  const go = () => { if (!live) return; act(); begin(); setSel(null); setRan(pos); setBeat({ k: 0, stage: 'gasp' }); setPhase('run') }
  const pick = (i: number | null) => { if (!live) return; sfx.tap(); act(); setSel(s => (s === i ? null : i)) }
  const nudge = (i: number, d: number) => {
    if (!live) return
    act(); setSel(i)
    const to = room(b, pos, pos[i], d)
    if (to === null) { sfx.bump(); buzz(8); return }
    begin(); sfx.achooNudge(); setHist(h => [...h, pos]); setPos(pos.map((p, k) => (k === i ? to : p)))
  }
  const undo = () => { if (!live || !nudges) return; sfx.tap(); act(); setPos(hist[nudges - 1]); setHist(h => h.slice(0, -1)) }
  // A wet run still counts after a restart: otherwise pressing Achoo! to find out would be free.
  const restart = () => { if (!live) return; sfx.tap(); markTried('achoo'); act(); setSel(null); setPos(b.pos); setHist([]); setRan(null) }
  const spots = sel === null || !live || peek !== null ? [] : [0, 1, 2, 3].filter(d => room(b, pos, pos[sel], d) !== null)
  const tap = (c: number) => {
    if (phase === 'run') { settle(); return }
    if (!live) return
    if (peek !== null) { sfx.tap(); act(); return } // looking back: the first tap returns to your own setup
    const i = pos.indexOf(c), d = sel === null ? undefined : spots.find(x => room(b, pos, pos[sel], x) === c)
    if (i >= 0) pick(i)
    else if (sel !== null && d !== undefined) nudge(sel, d)
    else if (sel !== null) pick(null)
  }
  const swipe = (c: number, d: number) => { const i = pos.indexOf(c); if (live && peek === null && i >= 0) nudge(i, d); else tap(c) }

  const nextHint = () => {
    if (!live || (!nudges && !hint) || hint >= HINT_STEPS) return
    markTried('achoo'); act()
    const h = hint + 1
    setHint(h)
    if (h === 1) { setMsg('Take it one sneeze at a time. Who does sneeze 1 move, and where does their nose point from there?'); return }
    if (h === 2) { setMsg(`From the start, only the ringed ${movers(b).length === 1 ? 'one needs' : 'ones need'} to move.`); return }
    const a = advise(b, pos)
    if (a === 'go') setMsg('Nothing left to do. This chain is safe, so press Achoo!')
    else if (a === 'undo') setMsg('You have wandered a long way. Undo a few nudges first.')
    else { setAdvice(a); setSel(null); setMsg(`Nudge the ${CAST[a.who]} ${WAY[a.dir]}.`) }
  }

  // Keyboard: a number picks a creature, arrows nudge it, Enter sneezes, Z undoes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (paused || celebrate || e.metaKey || e.ctrlKey || e.altKey) return
      const d = ({ ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 } as Record<string, number>)[e.key], i = Number(e.key) - 1
      if (d !== undefined) { if (sel !== null) { e.preventDefault(); nudge(sel, d) } }
      else if (i >= 0 && i < N) pick(i)
      else if (e.key === 'Enter' && !(e.target as Element).closest?.('button, a')) { if (phase === 'run') settle(); else go() }
      else if (e.key.toLowerCase() === 'z') undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (won && celebrate && chain) {
    const result = parResult({ moves: nudges, par: b.par, stars: won.stars, xp: xpForBoard(b.level, won.stars), unit: 'nudge' }, retry)
    return (
      <Celebrate stars={won.stars} rang reward={won.reward} kicker={kicker} mood={won.stars === 3 ? 'party' : 'proud'} headline="Every cake is dry!" sub="Right on par"
        onAgain={onNext} againLabel="Next board" {...result} {...(nudges <= b.par && wetRun && !gaveMove(hint) ? { sub: 'On par, after a wet cake. Can you do it with the first Achoo?' } : {})}
        tiles={<>
          <PopTile label="NUDGES" tone="orange">{nudges}</PopTile>
          <PopTile label="PAR" tone="lilac">{b.par}</PopTile>
          <PopTile label="STARS" tone="sun">{won.stars}/3</PopTile>
        </>}>
        <Card className="text-left"><Panels b={b} chain={chain} drawn={N} /><Why b={b} pos={pos} /></Card>
      </Celebrate>
    )
  }

  const showing = !live && chain !== null
  const shown = peek !== null && chain ? chain.at[peek] : showing ? chain.at[beat.stage === 'land' ? beat.k + 1 : beat.k] : pos
  const old = live && ran !== null && ran.join() !== pos.join() && peek === null
  const line = msg || (phase === 'run' ? 'Tap the board to skip ahead.' : phase === 'oops' ? 'Oh no, the cake!' : phase === 'won' ? 'Bless you, everyone!'
    : peek !== null && chain ? lookLine(chain.sneezes[peek]) : sel !== null ? `As they stand now, the ${CAST[sel]} ${aimLine(b, pos, sel)}.`
      : nudges ? 'Run the chain in your head, then press Achoo!' : 'They sneeze in order, 1 first. Tap one to nudge it.')

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Achoo" sub="Everyone is about to sneeze. Keep the cakes dry." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <div ref={top} className="mb-3 flex scroll-mt-2 items-center justify-between rounded-3xl bg-card px-4 py-1.5 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Nudges <b className={`num text-lg ${nudges > b.par ? 'text-bad' : 'text-ink'}`}>{nudges}</b></span>
        <span className="text-sm font-extrabold text-muted">Par <b className="num text-lg text-ink">{b.par}</b></span>
        <span className="text-sm font-extrabold text-muted">Best left <b className="num text-lg text-ink">{won?.stars ?? starsFor(nudges, b.par, capped)}★</b></span>
        <button type="button" aria-label="Start this board again" disabled={!live} onClick={restart} className="grid size-10 place-items-center rounded-xl text-muted hover:text-ink disabled:opacity-50"><Icon name="refresh" size={20} /></button>
      </div>

      <AchooBoard b={b} pos={shown} sel={live && peek === null ? sel : null} spots={spots} chain={showing ? chain : null} beat={showing ? beat : null} happy={phase === 'won'} reduce={reduce}
        beam={peek !== null && chain ? chain.sneezes[peek] : live && sel !== null ? aim(b, pos, sel) : null} looking={peek !== null}
        ring={live && peek === null ? ringed : []} arrow={live && peek === null ? advice : null} onTap={tap} onSwipe={swipe}
        label={`${b.n} by ${b.n} board. ${shown.map((c, i) => `${i + 1}, the ${CAST[i]}: ${where(b.n, c)}, facing ${WAY[b.dir[i]]}.`).join(' ')} Cakes: ${b.cakes.map(c => where(b.n, c)).join('; ')}. Bricks: ${b.blocks.map(c => where(b.n, c)).join('; ')}.`} />

      <p className="mx-auto mt-2.5 grid min-h-11 max-w-[370px] place-items-center px-2 text-center text-[15px] font-bold leading-snug" aria-live="polite">{line}</p>
      <div className="mx-auto mt-2 max-w-[370px]">
        <Panels b={b} chain={chain} drawn={phase === 'run' ? beat.k + (beat.stage === 'land' ? 1 : 0) : N} open={peek} old={old}
          onPick={live ? k => { sfx.tap(); setMsg(''); setAdvice(null); setPeek(peek === k ? null : k) } : undefined} />
      </div>
      <div className="mt-4 grid grid-cols-[1fr_2fr] gap-3">
        <Btn tone="white" silent disabled={!live || !nudges} onClick={undo}>Undo</Btn>
        <Btn tone="coral" silent disabled={!live} onClick={go}>Achoo!</Btn>
      </div>
      <div className="mt-3 grid"><HintBtn step={hint} ready={nudges > 0} unit="nudge" onHint={nextHint} disabled={!live} /></div>
      <p className="mt-4 text-center text-sm font-semibold text-muted">Tap a creature and a square beside it, or swipe it. A wet cake caps this board at {CAPPED_STARS} stars.</p>

      <Strategy mode="achoo">
        <p className="mt-2 font-semibold leading-relaxed text-body">Don't look at where the noses point now. Look at where they'll point when their turn comes. Sneeze 1 is easy, because nothing has moved yet. Work out who it blows back, picture them one square over, and only then follow sneeze 2.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Then use it. A creature about to ruin a cake doesn't have to be nudged: somebody earlier can blow it clear. A creature with something behind it can't be blown anywhere, so it makes a good shield.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Stuck? Work backwards from the wet cake. Which sneeze reaches it, where was that creature standing, and who put it there?</p>
      </Strategy>
    </div>
  )
}

/** What a sneeze meets, in words. */
const meets = (s: ReturnType<typeof aim>) => (s.hit === 'cake' ? 'a cake' : s.hit === 'creature' ? `the ${CAST[s.target!]}` : s.hit === 'block' ? 'the bricks' : 'thin air')
const aimLine = (b: Board, pos: readonly number[], i: number) => `sneezes at ${meets(aim(b, pos, i))}`
const lookLine = (s: ReturnType<typeof aim>) => `Sneeze ${s.who + 1}: the ${CAST[s.who]} hits ${meets(s)}${s.target !== null ? (s.to === s.at ? ", who can't move" : ` and blows it ${WAY[s.dir]}`) : ''}.`

/** After a solve: which blow-back did the work, or what forgetting it would have cost. */
function Why({ b, pos }: { b: Board; pos: readonly number[] }) {
  const key = saver(b, pos), t = twist(b, b.pos, b.par)
  if (!key && !t.decides) return null
  return (
    <div className="mt-4 flex items-center gap-3">
      <Face i={key?.who ?? 0} d={key?.dir ?? b.dir[0]} act="blow" size={50} />
      <div>
        <h2 className="font-display text-xl font-bold leading-tight">{key ? 'The one that saved it' : 'The trap you dodged'}</h2>
        <p className="mt-1 font-semibold leading-snug text-body">{key
          ? `Sneeze ${key.who + 1} blew the ${CAST[key.target!]} ${WAY[key.dir]} a square. Without that, a cake gets wet.`
          : t.naive === null ? `Forget that sneezes move people, and no plan of ${b.par} seems to work at all.`
            : `Forget that sneezes move people, and ${t.naive === 0 ? 'this board looks safe as it is' : `${t.naive} ${t.naive === 1 ? 'nudge seems' : 'nudges seem'} enough`}. Press Achoo! on that and a cake gets wet.`}</p>
      </div>
    </div>
  )
}
