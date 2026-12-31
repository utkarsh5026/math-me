import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { CantBtn, HintBtn, LevelBar, parResult, type Retry, useRetry } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot from '../components/Mascot'
import { Icon } from '../components/icons'
import { HowToBtn, useHowTo } from '../components/HowTo'
import BordersHowTo from '../components/BordersHowTo'
import BordersStage from '../components/BordersStage'
import { Race, Short, Why } from '../components/BordersPieces'
import type { Aids, BordersShow, Tell } from '../components/bordersShow'
import {
  berryCount, cellsOf, generate, levelKey, LEVELS, needOf, RULES, solve, starsFor, tally, waste, wasteful, won, xpForBoard, type Board, type Level,
} from '../lib/borders'
import { CAPPED_STARS, gaveMove, HINT_STEPS, parRange, wrongClaimMsg } from '../lib/puzzle'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Borders: fewer berries, more areas. Trade squares of cake between areas until
 * the smaller team wins most of them. The rules, par and the dealer are in
 * src/lib/borders.ts; the cake is src/components/bordersShow.ts.
 */

/** A first visit opens on Learn; after that, the last level picked. */
const LEVEL_KEY = 'mathme:borders:level'
const crowd = ([lo, hi = lo]: readonly number[]) => (lo === hi ? `${lo}` : `${lo} or ${hi}`)

export default function Borders() {
  const [run, setRun] = useState(() => {
    const level = loadPref<Level>(LEVEL_KEY, 'Learn', LEVELS)
    return { level, board: generate(level), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (level: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, level)
    setRun(e => ({ level, board: generate(level), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run, R = RULES[level], help = useHowTo('borders'), retry = useRetry(board, () => setRound(r => r + 1))

  return <>
    <Game key={round} board={board} kicker={`${level.toUpperCase()} · CAKE ${n}`} paused={help.open} onHelp={help.show} onNext={() => deal(level, false)} retry={retry}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} onNew={() => { markTried('borders'); deal(level, false) }} newLabel="New cake" tone="pink"
        info={<span className="whitespace-nowrap">{R.impossible ? '' : `${crowd(R.berries)} berries of ${R.n ** 2} · `}par {parRange(R.par)}{R.impossible ? " · some can't be done" : ''}</span>} />} />
    <AnimatePresence>{help.open && <BordersHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

function Game({ board: b, kicker, paused, onHelp, onNext, retry, picker }: { board: Board; kicker: string; paused: boolean; onHelp: () => void; onNext: () => void; retry: Retry; picker: ReactNode }) {
  const show = useRef<BordersShow | null>(null)
  // The page's copy of what the show knows, taken each time the show says something has changed.
  const [now, setNow] = useState<{ map: readonly number[]; picked: number | null; trades: number }>({ map: b.start, picked: null, trades: 0 })
  const [phase, setPhase] = useState<'play' | 'won' | 'cant'>('play')
  const [msg, setMsg] = useState(''), [said, setSaid] = useState('')
  const [hint, setHint] = useState(0), [aids, setAids] = useState<Aids>({ glow: [], next: null })
  const [tried, setTried] = useState(false), [wrongClaim, setWrongClaim] = useState(false)
  const [proof, setProof] = useState(false), [end, setEnd] = useState<null | { reward: Reward; stars: number }>(null), [celebrate, setCelebrate] = useState(false)
  const started = useRef<number | null>(null)

  const need = needOf(b.n), count = berryCount(b.votes), ours = won(b.votes, now.map).length
  const live = phase === 'play', capped = gaveMove(hint) || wrongClaim, level = RULES[b.level]
  // Hidden while "Can't be done" is still an answer: a missing par would give an impossible cake away.
  const showPar = !level.impossible || wrongClaim || phase === 'won' || retry.stars !== null

  // The board only moves up the page if its buttons would be cut off, so a quick second tap still lands where it was aimed.
  const top = useRef<HTMLDivElement>(null), foot = useRef<HTMLDivElement>(null), busy = (tried || phase !== 'play') && !celebrate
  useImmersive(busy)
  useEffect(() => { if (busy && (foot.current?.getBoundingClientRect().bottom ?? 0) > window.innerHeight) top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }) }, [busy])

  const finish = useCallback((score: number, stars: number, how: { par?: boolean; proved?: boolean }) => {
    const ms = started.current === null ? 0 : performance.now() - started.current
    setEnd({ stars, reward: completeOther('borders', { paid: retry.paid, correct: 1, attempted: 1, durationMs: ms, score, xp: xpForBoard(b.level, stars), tag: levelKey(b.level), stars, helped: capped, ...how }) })
  }, [b.level, capped, retry.paid])

  const onTell = (e: Tell) => {
    const s = show.current
    if (!s) return
    const have = won(b.votes, s.map).length
    if (e.k === 'pick' || e.k === 'drop' || e.k === 'trade' || e.k === 'undo' || e.k === 'no') setNow({ map: [...s.map], picked: s.picked, trades: s.hist.length })
    switch (e.k) {
      case 'pick': setMsg(s.may.length ? '' : 'No trade fits this one yet. Pick a square with a pearl.'); setSaid(`Picked up. ${b.votes[e.c] ? 'Berry' : 'Blueberry'}. Now a square in another area.`); break
      case 'drop': setSaid('Put back.'); break
      case 'undo': setMsg(''); setAids({ glow: [], next: null }); setSaid(`Trade undone. Berries have ${have} of ${b.n} areas.`); break
      case 'no': {
        const k = e.loose.length
        setMsg(`That would cut ${k === 1 ? 'a square' : `${k} squares`} off. Every area has to stay in one piece.`); setSaid('Not allowed.'); break
      }
      case 'trade': {
        started.current ??= performance.now()
        setTried(true); setMsg(''); setAids({ glow: [], next: null })
        setSaid(`Traded. Berries have ${have} of ${b.n} areas and need ${need}.`)
        if (s.state === 'won') { const t = s.hist.length; setPhase('won'); finish(t, starsFor(t, b.par, capped), { par: b.par !== null && t <= b.par && !capped }) }
        break
      }
      case 'done': if (s.state === 'won') setCelebrate(true); else setProof(true); break
    }
  }
  const undo = () => { if (live) show.current?.undo() }
  const restart = () => { if (!live) return; markTried('borders'); while (show.current?.undo()); setMsg('') }

  const claimCant = () => {
    if (!live) return
    markTried('borders'); setAids({ glow: [], next: null })
    if (b.par === null) { setPhase('cant'); setMsg(''); show.current?.claim(); return }
    sfx.wrong(); buzz(80); setWrongClaim(true)
    setMsg(wrongClaimMsg(solve(b.votes, now.map)?.par ?? null, 'trade'))
  }
  const nextHint = () => {
    if (!live || !tried || hint >= HINT_STEPS) return
    markTried('borders')
    const h = hint + 1
    setHint(h)
    if (h === 1) { setMsg(`${need} berries win an area. Extra ones there are wasted. So is every berry in an area you lose.`); return }
    if (h === 2) {
      const a = wasteful(b.votes, now.map), w = waste(tally(b.votes, now.map)[a], b.n).berries
      setAids({ glow: cellsOf(now.map, a), next: null }); setMsg(`In the gold area, ${w} ${w === 1 ? 'berry makes' : 'berries make'} no difference. Who next door could use ${w === 1 ? 'it' : 'them'}?`); return
    }
    const s = solve(b.votes, now.map)
    if (!s?.first) { setMsg('No trade wins this one. Count the berries, then count how many you need.'); return }
    show.current?.pick(null); setAids({ glow: [], next: s.first }); setMsg('Trade the two gold squares.')
  }

  // Z takes a trade back. The squares are buttons, so the rest of the keyboard works by itself.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (!paused && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === 'z') undo() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const map = now.map, line = useMemo(() => {
    const left = need - won(b.votes, map).length
    return left === need ? `Berries need ${need} of the ${b.n} areas. Squares with a pearl can move.` : `Berries need ${left} more ${left === 1 ? 'area' : 'areas'}.`
  }, [b, map, need])

  if (end && celebrate) {
    const proved = phase === 'cant', t = now.trades
    return (
      <Celebrate stars={end.stars} rang={false} perfect={end.stars === 3} reward={end.reward} kicker={kicker} mood={end.stars === 3 ? 'party' : 'proud'} headline={proved ? "Can't be done!" : `${count} beat ${b.n ** 2 - count}!`}
        sub={proved ? 'You counted the berries.' : b.par !== null && t > b.par ? `Par is ${b.par}. Did a square move twice?` : 'Right on par'} onAgain={onNext} againLabel="Next cake"
        {...parResult({ moves: t, par: b.par, stars: end.stars, xp: xpForBoard(b.level, end.stars), unit: 'trade' }, retry, 'Retry this cake')}
        tiles={<>
          <PopTile label="TRADES" tone="pink">{proved ? '–' : t}</PopTile>
          <PopTile label="PAR" tone="lilac">{b.par ?? '–'}</PopTile>
          <PopTile label="STARS" tone="sun">{end.stars}/3</PopTile>
        </>}>
        {proved ? <Card className="text-left"><h2 className="font-display text-xl font-bold">How can you be sure?</h2><Short votes={b.votes} /></Card> : <Why votes={b.votes} map={now.map} />}
      </Celebrate>
    )
  }

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Borders" sub="Fewer berries. Win more areas." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <div ref={top} className="flex scroll-mt-2 items-center justify-between gap-2 rounded-3xl bg-card px-3 py-1.5 shadow-[0_5px_0_var(--color-side)]">
        <Race n={b.n} ours={ours} />
        <span className="text-center text-xs font-extrabold leading-tight text-muted">Trades<br /><b className={`num text-lg ${showPar && b.par !== null && now.trades > b.par ? 'text-bad' : 'text-ink'}`}>{now.trades}</b></span>
        <span className="text-center text-xs font-extrabold leading-tight text-muted">Par<br /><b className="num text-lg text-ink">{showPar ? b.par : '?'}</b></span>
        <button type="button" aria-label="Start this cake again" disabled={!live || !now.trades} onClick={restart} className="grid size-10 place-items-center rounded-xl text-muted hover:text-ink disabled:opacity-50"><Icon name="refresh" size={20} /></button>
      </div>

      <BordersStage show={show} board={b} map={now.map} picked={now.picked} over={phase !== 'play'} held={paused} aids={aids} said={said} onTell={onTell} onDone={() => { if (phase === 'won') setCelebrate(true); else setProof(true) }} />

      {phase !== 'cant' && <div className="mx-auto mt-3 flex min-h-16 max-w-[430px] items-center gap-2">
        <Mascot mood={phase === 'won' ? 'party' : msg ? 'think' : 'focus'} size={44} />
        <p className="flex-1 text-[15px] font-bold leading-snug" aria-live="polite">{phase === 'won' ? `${count} berries beat ${b.n ** 2 - count} blueberries!` : msg || (now.picked !== null ? 'Now tap a gold pearl to trade.' : line)}</p>
        {live && <Btn tone="white" depth={4} silent disabled={!now.trades} onClick={undo} className="shrink-0 !px-4 !py-2 text-base">Undo</Btn>}
      </div>}
      {proof && phase === 'cant' && (
        <motion.div initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 28 }}>
          <Card className="mt-4 text-center">
            <div className="flex items-center justify-center gap-2"><Mascot mood="aha" size={56} /><h2 className="font-display text-2xl font-bold">Right, it can't be done</h2></div>
            <Short votes={b.votes} />
            <Btn onClick={() => { finish(0, starsFor(0, null, capped), { proved: true }); setCelebrate(true) }} className="mt-4 min-w-48">Collect stars</Btn>
          </Card>
        </motion.div>
      )}
      {live && <div className="mt-2 grid grid-cols-2 gap-3">
        <HintBtn step={hint} ready={tried} unit="trade" onHint={nextHint} className={level.impossible ? '' : 'col-span-2'} />
        {level.impossible > 0 && <CantBtn onClick={claimCant} disabled={wrongClaim} className="!py-2.5" />}
      </div>}
      {capped && live && <p className="mt-2 text-center text-sm font-semibold text-muted">Up to {CAPPED_STARS} stars on this cake now.</p>}
      <div ref={foot} />
      <p className="mt-4 text-center text-sm font-semibold text-muted">Tap a square with a pearl, then its partner, or drag one onto the other. Swipe beside the cake to turn the stand.</p>

      <Strategy mode="borders">
        <p className="mt-2 font-semibold leading-relaxed text-body">Start with what one area needs. On a big cake it holds 5 fruit, so 3 win it. A fourth or fifth berry there changes nothing, and neither do 1 or 2 berries in an area that loses. Those are wasted. Blueberries waste theirs in the same way.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Now count. Three areas of 3 berries take 9. With 10 berries you can waste only one, so give up two areas almost completely: pack them with blueberries, and win the other three by a single fruit. Losing by a lot costs nothing. Winning by a lot does.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Every trade moves one square out of an area and one in, so a good one helps twice: it takes a wasted berry from one area and gives it to an area that is one short. Can it be done at all? Fewer than 9 berries can never fill three areas, however the lines run.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">People really do this with voting maps. It is called gerrymandering: the votes stay the same, and the lines pick the winner.</p>
      </Strategy>
    </div>
  )
}
