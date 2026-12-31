import { useCallback, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import Drill, { type Answer, type DrillResult } from '../components/Drill'
import DrillResults from '../components/Results'
import { Btn, Card, PageTitle } from '../components/ui'
import { boxStrip, FINISH_MS } from '../components/boxStrip'
import Mascot from '../components/Mascot'
import type { Problem } from '../lib/problems'
import { dueCards, INTERVALS, MAX_BOX, review, SLOW_MS } from '../lib/srs'
import { getData, update, useData } from '../lib/storage'
import { dayNumber } from '../lib/dates'
import { shuffle } from '../lib/rng'
import { completeDrill, summarise } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'

const MAX_PER_SESSION = 40
const BOX_COLORS = ['#ff6b6b', '#ffa76b', '#ffc83d', '#6fd3ff', '#22c493']

export default function Review() {
  const d = useData()
  const [phase, setPhase] = useState<'list' | 'play' | 'done'>('list')
  const [out, setOut] = useState<{ r: DrillResult; rang: boolean; reward: Reward } | null>(null)
  const [run, setRun] = useState(0)
  const queue = useRef<Problem[]>([])
  const retried = useRef(new Set<string>())
  // What the strip shows: the card up, and how many have been.
  const card = useRef<Problem | null>(null)
  const count = useRef({ turn: 0, solved: 0, mastered: false, again: false })
  const scene = useMemo(() => boxStrip({ card: () => card.current, turn: () => count.current.turn, left: () => queue.current.length, solved: () => count.current.solved, mastered: () => count.current.mastered, again: () => count.current.again }), [])
  useImmersive(phase !== 'list')

  const cards = Object.values(d.cards)
  const today = dayNumber()
  const due = cards.filter(c => c.due <= today)
  const byBox = Array.from({ length: MAX_BOX }, (_, i) => cards.filter(c => c.box === i + 1).length)
  const toughest = [...cards].sort((a, b) => b.lapses - a.lapses)[0]

  const start = () => {
    queue.current = shuffle(Math.random, dueCards()).slice(0, MAX_PER_SESSION).map(c => ({ text: c.text, answer: c.answer, op: c.op as Problem['op'] }))
    retried.current = new Set()
    card.current = null; count.current = { turn: 0, solved: 0, mastered: false, again: false }
    setRun(r => r + 1); setPhase('play')
  }
  const next = useCallback(() => { count.current.turn++; return (card.current = queue.current.shift() ?? null) }, [])
  const onAnswer = useCallback((a: Answer) => {
    // The first attempt decides the card's box. A miss is asked again at the end,
    // so you leave having produced the right answer yourself.
    count.current.mastered = false
    count.current.again = !a.correct && !retried.current.has(a.problem.text)
    if (a.correct) count.current.solved++
    if (retried.current.has(a.problem.text)) return
    review(a.problem.text, a.correct && a.ms < SLOW_MS)
    // Out of box 5 it leaves the deck for good.
    count.current.mastered = a.correct && !getData().cards[a.problem.text]
    if (!a.correct) { retried.current.add(a.problem.text); queue.current.push(a.problem) }
  }, [])
  const done = useCallback((r: DrillResult, rang: boolean) => {
    const s = summarise(r)
    const reward = completeDrill('review', r, { score: s.correct, review: false })
    setOut({ r, rang, reward }); setPhase('done')
  }, [])

  if (phase === 'play') return <Drill key={run} place="box" next={next} onAnswer={onAnswer} onDone={done} endable status="Review" avoidRepeat={false} quitTo="/review" scene={scene} outro={FINISH_MS} />
  if (phase === 'done' && out) {
    const s = summarise(out.r)
    return <DrillResults result={out.r} rang={out.rang} reward={out.reward} onAgain={dueCards().length ? start : () => setPhase('list')} againLabel={dueCards().length ? 'Review more' : 'Back to deck'}
      kicker="REVIEW COMPLETE" headline={`${s.correct}/${s.n}`} sub="Correct cards moved up a box. Missed ones start over." />
  }

  return (
    <div>
      <PageTitle title="Review weak spots" sub="Every problem you miss, or answer slower than 8 seconds, lands here. Spaced repetition brings each one back just before you'd forget it." />
      <Card tone="violet" className="flex items-center gap-4 text-white">
        <Mascot mood={due.length ? 'ready' : 'sleepy'} size={90} />
        <div className="flex-1">
          <div className="num text-5xl font-bold text-sun">{due.length}</div>
          <div className="font-bold">{due.length ? 'cards due now' : cards.length ? 'Nothing due. Come back tomorrow!' : 'Your deck is empty. Misses from other games appear here.'}</div>
        </div>
      </Card>
      <Btn tone="mint" onClick={start} disabled={!due.length} className="mt-4 w-full py-4 text-2xl" autoFocus>START REVIEW</Btn>

      <Card className="mt-5">
        <h2 className="font-display text-xl font-bold">The five boxes</h2>
        <p className="text-sm font-semibold text-muted">A right answer moves a card one box to the right, and it waits longer before coming back.</p>
        <div className="mt-4 grid grid-cols-5 gap-2">
          {byBox.map((n, i) => (
            <motion.div key={i} initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.06 }}
              className="rounded-2xl px-1 pb-2 pt-3 text-center" style={{ background: BOX_COLORS[i], boxShadow: '0 4px 0 rgba(0,0,0,0.15)' }}>
              <div className="num text-2xl font-bold text-white drop-shadow">{n}</div>
              <div className="text-[11px] font-extrabold text-black/60">every {INTERVALS[i + 1]}d</div>
            </motion.div>
          ))}
        </div>
        {toughest && <p className="mt-4 font-bold text-muted">Toughest card: <span className="num text-ink">{toughest.text}</span> (missed {toughest.lapses}×)</p>}
        <details className="mt-4 font-semibold text-muted">
          <summary className="cursor-pointer font-display font-semibold text-ink">Why spaced repetition works</summary>
          <div className="mt-2 space-y-2 leading-relaxed">
            <p>Memories fade along a "forgetting curve": fast at first, then more slowly. Each time you pull a fact back out of memory (recalling it, not re-reading it), the curve gets flatter, so the memory lasts longer.</p>
            <p>So the best time to review is just before you'd forget. The Leitner system gets close to that. A quick right answer moves a card up a box and doubles the wait (1 → 2 → 4 → 8 → 16 days). A miss sends it back to box 1. A card that clears box 5 is mastered and leaves the deck.</p>
          </div>
        </details>
        {cards.length > 0 && <div className="mt-4 text-right"><button className="font-bold text-muted underline" onClick={() => { if (confirm('Clear every card from your review deck?')) update(dd => { dd.cards = {} }) }}>Clear deck</button></div>}
      </Card>
    </div>
  )
}
