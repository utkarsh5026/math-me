import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, PageTitle, Segmented } from '../components/ui'
import { HoldBtn } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import NimTable from '../components/NimTable'
import type { NimShow, Tell } from '../components/nimShow'
import type { Who } from '../components/nimArt'
import { bestKey, columns, deal, heapOf, LEVEL, LEVELS, winningMoves, xpForWin, type Level } from '../lib/nim'
import { markTried, setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'
import NimHowTo from '../components/NimHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'

/**
 * Nim: a duel against Pi over heaps of sweets, at the same table. Tap a sweet
 * to take it and every one above it. Whoever takes the last one wins, and
 * eats it. The rules and Pi's play live in src/lib/nim.ts, the table in
 * src/components/nimShow.ts; this page keeps the score, the help and the ends.
 */

export default function Nim() {
  const d = useData()
  const [level, setLevel] = useState<Level>('Easy')
  const [tricky, setTricky] = useState(false)
  const [round, setRound] = useState(0)
  const [streak, setStreak] = useState(0)
  const best = d.best[bestKey(level)] ?? 0
  const help = useHowTo('nim')

  const next = (t = false) => { setTricky(t); setRound(r => r + 1) }

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Nim" sub="Take the last candy to beat Pi." action={<HowToBtn onClick={help.show} />} />
      <div className="mb-3 flex justify-center">
        <Segmented value={level} onChange={l => { setLevel(l); setStreak(0); next() }} options={LEVELS.map(l => ({ v: l, label: l }))} />
      </div>
      <Duel key={`${level}-${round}`} level={level} tricky={tricky} streak={streak} best={best} held={help.open}
        onResult={won => { setStreak(s => (won ? s + 1 : 0)); if (!won) markTried('nim') }} onNext={() => next()} onTricky={() => next(true)} />

      <Strategy mode="nim">
        <p className="mt-2 font-semibold leading-relaxed text-body">Start small. With two heaps, copying Pi wins: keep the heaps equal and Pi always has to break them. So what is the "equal" for three heaps?</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Split every heap into 8s, 4s, 2s and 1s, the way you'd write it in binary. Look at the 8-4-2-1 view after Pi moves: Pi always leaves an even number in every column.</p>
      </Strategy>
      <AnimatePresence>{help.open && <NimHowTo onClose={help.close} />}</AnimatePresence>
    </div>
  )
}

const HOWTO = 'Your move. Tap a candy to take it and the ones above it.'

function Duel({ level, tricky, streak, best, held, onResult, onNext, onTricky }: {
  level: Level; tricky: boolean; streak: number; best: number; held: boolean
  onResult: (won: boolean) => void; onNext: () => void; onTricky: () => void
}) {
  const { slip, max } = LEVEL[level]
  const [heaps] = useState(() => deal(level, tricky))
  const show = useRef<NimShow | null>(null)
  const [left, setLeft] = useState<readonly number[]>(heaps)
  const [turn, setTurn] = useState<Who | null>(tricky ? null : 'you')
  const [over, setOver] = useState<Who | null>(null)
  const [said, setSaid] = useState(tricky ? 'Who should start this one?' : HOWTO)
  const [note, setNote] = useState(tricky ? 'Who should start this one?' : '')
  const [bits, setBits] = useState(false)
  /** The heaps you last faced: what the 8-4-2-1 view shows after a loss, when the plates are empty. */
  const [faced, setFaced] = useState<readonly number[]>(heaps)
  const [moveCount, setMoveCount] = useState(0)
  const [won, setWon] = useState<null | { reward: Reward; streak: number; newBest: boolean; coached: boolean }>(null)
  /** The last scene has played out. */
  const [ended, setEnded] = useState(false)
  const [celebrate, setCelebrate] = useState(false)

  const coached = useRef(false)
  const started = useRef<number | null>(null)
  const later = useRef(0)
  useEffect(() => () => clearTimeout(later.current), [])
  useImmersive(moveCount > 0 && !celebrate)

  const finish = () => {
    const nextStreak = streak + 1
    const newBest = setBest(bestKey(level), nextStreak)
    const ms = started.current === null ? 0 : performance.now() - started.current
    const reward = completeOther('nim', { correct: 1, attempted: 1, durationMs: ms, score: nextStreak, xp: xpForWin(level, coached.current), tag: bestKey(level), helped: coached.current })
    onResult(true)
    setWon({ reward, streak: nextStreak, newBest, coached: coached.current })
  }

  const onTell = (e: Tell) => {
    if (e.k === 'took') {
      setLeft(e.left)
      if (e.who === 'you') { started.current ??= performance.now(); setMoveCount(c => c + 1); setNote(''); setTurn(e.over ? null : 'pi') } else if (!e.over) setFaced(e.left)
      setSaid(e.over ? (e.who === 'you' ? 'You took the last candy!' : 'Pi took the last candy!') : e.who === 'you' ? `You take ${e.n} from heap ${e.h + 1}.` : `Pi takes ${e.n} from heap ${e.h + 1}.`)
      // The result counts the moment the last sweet is taken, so leaving during the scene never loses a win.
      if (e.over) { setTurn(null); setOver(e.who); if (e.who === 'you') finish(); else onResult(false) }
    } else if (e.k === 'yours') setTurn('you')
    else if (e.k === 'done') {
      setEnded(true)
      if (over === 'you') { sfx.nimWin(!coached.current); later.current = window.setTimeout(() => setCelebrate(true), 900) } else { sfx.piWins(); buzz(60); setBits(true) }
    }
  }

  const begin = useCallback((who: Who) => { setNote(''); setTurn(who); setSaid(who === 'you' ? HOWTO : 'Pi starts.'); started.current ??= performance.now(); show.current?.start(who) }, [])

  const doCoach = () => {
    if (show.current?.stage !== 'you') return
    const m = winningMoves(left)[0]
    coached.current = true
    if (!m) { setNote('No move wins here. Take one and hope Pi slips.'); return }
    const h = heapOf(left, m)
    show.current.hint(h, m[h])
    setNote(`Tap the glowing candy: it leaves ${m[h]} in that heap.`)
  }

  if (won && celebrate) return (
    <Celebrate rang reward={won.reward} mood="dizzy" party kicker={`${level.toUpperCase()} · DUEL`} headline="You beat Pi!"
      sub={won.newBest ? 'New best streak' : won.coached ? 'Win one without coaching for 20 more XP' : 'A clean win, no coaching'}
      onAgain={onNext} againLabel="Next duel"
      tiles={<>
        <PopTile label="STREAK" tone="sun">{won.streak}</PopTile>
        <PopTile label="BEST" tone="sky">{Math.max(best, won.streak)}</PopTile>
        <PopTile label="MOVES" tone="orange">{moveCount}</PopTile>
      </>} />
  )

  const cols = columns(max), shown = over ? faced : left
  const lost = over === 'pi' && ended

  return (
    <div>
      {/* What Pi says takes the score's place, so nothing below it moves. */}
      <div className="mb-2 flex min-h-6 items-center justify-center gap-5 text-sm font-extrabold text-muted" aria-live="polite">
        {note ? <span className="text-center text-body">{note}</span> : <>
          <span>Streak <b className="num font-display text-ink">{streak}</b></span>
          <span>Best <b className="num font-display text-ink">{best}</b></span>
        </>}
      </div>
      <NimTable show={show} heaps={heaps} first={tricky ? null : 'you'} slip={slip} left={left} turn={turn} said={said} held={held} onTell={onTell}>
        {turn === null && !over && (
          <div className="flex gap-3">
            <Btn tone="white" depth={5} className="flex-1 whitespace-nowrap px-2 text-base" onClick={() => begin('you')}>I'll start</Btn>
            <Btn tone="violet" depth={5} className="flex-1 whitespace-nowrap px-2 text-base" onClick={() => begin('pi')}>You start, Pi</Btn>
          </div>
        )}
      </NimTable>

      {/* The buttons keep their place while the last scene plays, so the table never jumps. */}
      {!lost && (
        <div className="mt-4 flex gap-3" style={{ visibility: over || turn === null ? 'hidden' : undefined }}>
          <Btn tone="white" depth={5} className="flex-1 whitespace-nowrap px-3 text-base" onClick={() => setBits(b => !b)}>{bits ? 'Hide' : 'Show'} 8-4-2-1 view</Btn>
          <HoldBtn onDone={doCoach}>Hold: Pi coaches</HoldBtn>
        </div>
      )}

      {lost && (
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mt-4 flex justify-center">
          <Btn onClick={onNext}>Rematch</Btn>
        </motion.div>
      )}

      {bits && (
        <div className="mt-4 rounded-2xl bg-soft p-3">
          <p className="mb-2 text-center text-sm font-bold text-muted">{over ? 'The last heaps you faced, split' : 'Each heap split'} into {cols.join('s, ')}s. {slip ? 'When Pi plays its best, it' : 'Pi always'} leaves an even count in every column.</p>
          <table className="num mx-auto font-display font-bold">
            <thead><tr><th className="px-2 text-muted">heap</th>{cols.map(c => <th key={c} className="px-3 text-muted">{c}</th>)}</tr></thead>
            <tbody>
              {shown.map((h, i) => <tr key={i}><td className="px-2 text-center">{h}</td>{cols.map(c => <td key={c} className="px-3 text-center">{h & c ? '●' : '·'}</td>)}</tr>)}
              <tr className="border-t-2 border-line">
                <td className="px-2 text-center text-muted">count</td>
                {cols.map(c => { const k = shown.filter(h => h & c).length; return <td key={c} className="px-3 text-center" style={{ color: k % 2 ? '#ff6b6b' : '#22c493' }}>{k}</td> })}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {/* Only before the first move or after a loss, so a duel that's going badly can't be swapped away to keep a streak. */}
      {(lost || (moveCount === 0 && !over && turn !== 'pi')) && (
        <div className="mt-3 text-center">
          <button type="button" className="min-h-11 text-sm font-bold text-muted underline" onClick={onTricky}>Deal a tricky start</button>
        </div>
      )}
    </div>
  )
}
