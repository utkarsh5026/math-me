import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, PALETTE, PageTitle, Ring } from '../components/ui'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { DOT_COLOURS, Prism } from '../components/Prism'
import { ClockPill, clock, DotsBoard, HintBulb, waiting } from '../components/DotsPieces'
import DotsStage from '../components/DotsStage'
import type { DotsShow, Tell } from '../components/dotsShow'
import DotsHowTo from '../components/DotsHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import { bestKey, coloursOf, deal, hintFor, HINT_MS, isOver, LEVELS, nextHint, SPEC, tap, xpForClear, type Level, type Run } from '../lib/dots'
import { markTried, setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { sfx } from '../lib/sound'

interface Done { ms: number; reward: Reward; newBest: boolean; run: Run }

/**
 * Dots: pick cards so every colour shows up an even number of times. Each card is a tile cut
 * into colour wedges; a picked card's colours fly up as fireflies into a lantern with a room for
 * every colour. One waits, two leave together, and when nobody is in the group goes. The rules and
 * the maths are in src/lib/dots.ts; the lantern and the cards are a canvas show (dotsShow.ts) on
 * DotsStage.tsx, which How to play (DotsHowTo.tsx) runs too.
 */
export default function Dots() {
  const d = useData()
  const [level, setLevel] = useState<Level>('Learn')
  const [run, setRun] = useState<Run | null>(null)
  const [done, setDone] = useState<Done | null>(null)
  const help = useHowTo('dots')
  useImmersive(run !== null && done === null)

  const start = (lv = level) => { setLevel(lv); setDone(null); setRun(deal(Math.random, lv)) }

  if (done) return (
    <Celebrate rang best={done.newBest} reward={done.reward} mood={done.newBest ? 'starstruck' : done.run.hints ? 'proud' : 'party'} party
      kicker={done.newBest ? 'NEW BEST TIME!' : `${done.run.level.toUpperCase()} · DECK CLEARED`} headline={clock(done.ms)}
      sub={done.run.hints ? `${done.run.hints} hint${done.run.hints > 1 ? 's' : ''} (+${(done.run.hints * HINT_MS) / 1000}s)` : 'No hints: pure deduction.'}
      onAgain={() => start(done.run.level)}
      tiles={<>
        <PopTile label="GROUPS" tone="mint">{done.run.groups}</PopTile>
        <PopTile label="BEST RUN" tone="orange">×{done.run.best}</PopTile>
        <PopTile label="HINTS" tone="sky">{done.run.hints}</PopTile>
      </>}>
      <Card>
        <h2 className="font-display text-xl font-bold">Why was there always a group?</h2>
        <p className="mt-2 font-semibold leading-relaxed text-body">
          Each colour is just <b>odd or even</b>, so {SPEC[done.run.level].colours} colours make only <b className="num">2<sup>{SPEC[done.run.level].colours}</sup> = {2 ** SPEC[done.run.level].colours}</b> patterns.
          But {SPEC[done.run.level].table} cards can be picked in <b className="num">2<sup>{SPEC[done.run.level].table}</sup> = {2 ** SPEC[done.run.level].table}</b> ways.
          Two different picks must share a pattern: put them together, drop the cards they share, and every colour is even.
        </p>
        <p className="mt-2 font-semibold leading-relaxed text-body">And the last cards always clear together: each colour is on an even number of cards in the deck, and every group you take is even too, so whatever is left must be even.</p>
      </Card>
    </Celebrate>
  )

  if (run) return <Play key={`${run.level}-${run.deck.join()}`} initial={run} onQuit={() => { markTried('dots'); setRun(null) }} onDone={setDone} />

  return (
    <div className="mx-auto max-w-md">
      <AnimatePresence>{help.open && <DotsHowTo onClose={help.close} />}</AnimatePresence>
      <PageTitle title="Dots" sub="Pick cards so every colour shows up an even number of times." action={<HowToBtn onClick={help.show} />} />
      <DotsBoard className="mb-5">
        <div className="text-center font-display text-xl font-bold">These three make a group</div>
        <div className="mt-3 flex items-end justify-center gap-3">
          {[0b0101, 0b0110, 0b0011].map((m, i) => (
            <motion.div key={m} className="grid w-[24%] place-items-center" initial={{ y: -30, opacity: 0, rotate: -8 }} animate={{ y: 0, opacity: 1, rotate: [-4, 0, 4][i] }}
              transition={{ delay: 0.1 * i, type: 'spring', stiffness: 400, damping: 14 }}>
              <Prism k={4} mask={m} size={76} />
            </motion.div>
          ))}
        </div>
        <p className="mt-4 text-center font-bold">Red, orange and yellow each show up <b>twice</b>, so everybody has a partner. There is always a group on the table: find it!</p>
      </DotsBoard>
      <div className="grid grid-cols-3 gap-2.5">
        {LEVELS.map(lv => {
          const on = level === lv, best = d.best[bestKey(lv)]
          return (
            <motion.button key={lv} type="button" whileTap={{ y: 4 }} onClick={() => { sfx.tap(); setLevel(lv) }} aria-pressed={on}
              className={`rounded-3xl p-3 text-center ${on ? 'text-deep' : 'bg-card'}`}
              style={on ? { background: PALETTE.lime[0], boxShadow: `0 5px 0 ${PALETTE.lime[1]}` } : { boxShadow: '0 5px 0 var(--color-side)' }}>
              <div className="font-display text-lg font-bold">{lv}</div>
              <div className="mx-auto my-2 flex w-fit justify-center gap-0.5">{DOT_COLOURS.slice(0, SPEC[lv].colours).map((c, i) => <span key={i} className="block size-2.5 rounded-full" style={{ background: c.face }} />)}</div>
              <div className="text-xs font-bold opacity-80"><span className="num">{2 ** SPEC[lv].colours - 1}</span> cards</div>
              <div className="num mt-0.5 text-xs font-bold opacity-70">{best ? `best ${clock(best)}` : '–'}</div>
            </motion.button>
          )
        })}
      </div>
      <Btn tone="mint" onClick={() => start()} className="mt-5 w-full py-4 text-2xl" autoFocus>PLAY</Btn>
      <Strategy mode="dots" className="mt-5">
        <p className="mt-2 font-semibold leading-relaxed text-body">Only odd or even matters, so two of a colour cancel. A colour that is on just one card can never pair up, so that card is out. A colour on exactly two cards means take both or neither. Keep cancelling and the group appears.</p>
      </Strategy>
      <p className="mt-3 text-center text-sm font-bold text-muted">Every colour has its own shape too. Tap a card again to take it back (it breaks your combo). Hints cost 5 seconds each. Keys: <b>1</b>–<b>7</b> pick cards, <b>H</b> for a hint.</p>
    </div>
  )
}

function Play({ initial, onQuit, onDone }: { initial: Run; onQuit: () => void; onDone: (d: Done) => void }) {
  const k = SPEC[initial.level].colours, n = SPEC[initial.level].table
  const [run, setRun] = useState(initial)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [now, setNow] = useState(0)
  const [pi, react] = usePi('focus')
  const show = useRef<DotsShow | null>(null)
  const runRef = useRef(run), began = useRef<number | null>(null), ended = useRef<Done | null>(null)

  useEffect(() => { const t = setInterval(() => { if (!ended.current) setNow(performance.now()) }, 250); return () => clearInterval(t) }, [])

  const set = (r: Run) => { runRef.current = r; setRun(r) }
  const elapsed = (startedAt === null ? 0 : Math.max(0, now - startedAt)) + run.hints * HINT_MS

  const press = useCallback((slot: number) => {
    const r = runRef.current, s = show.current
    if (isOver(r)) { s?.skip(); return }
    // A card that is still on its way can't be meant by anybody. Every other card can be tapped at any time.
    if (!s?.ready(slot)) return
    const t = tap(r, slot)
    if (t.kind === 'none') return
    if (began.current === null) { began.current = performance.now(); setStartedAt(began.current); setNow(began.current) }
    if (t.kind === 'unpick' && r.combo > 0) { react('oops'); s.shout('combo lost', false) }
    s.full = t.run.hints === 0
    set(t.run); s.play(slot, t)
  }, [react])

  const hint = useCallback(() => {
    const r = runRef.current, next = nextHint(r)
    if (next === r) return
    sfx.aim(); react('encourage'); show.current?.shout(`+${HINT_MS / 1000}s`, false); show.current?.lose()
    set(next)
  }, [react])

  const told = (e: Tell) => {
    if (e.k === 'dusk') react('aha')
    else if (e.k === 'done' && ended.current) onDone(ended.current)
    else if (e.k === 'clear') {
      react(e.combo % 3 === 0 ? 'cheer' : e.size >= 4 ? 'impressed' : 'correct')
      const r = runRef.current
      if (!isOver(r) || ended.current) return
      // The deck is clear and the clock stops. It is saved now, whatever happens during the last scene.
      const at = performance.now(), ms = at - (began.current ?? at) + r.hints * HINT_MS
      const newBest = setBest(bestKey(r.level), Math.round(ms), true)
      const reward = completeOther('dots', { correct: 1, attempted: 1, durationMs: ms, score: r.groups, xp: xpForClear(r.level, r.hints), bestCombo: r.best, tag: bestKey(r.level), helped: r.hints > 0 })
      ended.current = { ms, reward, newBest, run: r }
      setNow(at); react('cheer')
    }
  }

  // Keyboard: 1–7 pick the cards in reading order, H asks for a hint.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const i = Number(e.key)
      if (Number.isInteger(i) && i >= 1 && i <= n) press(i - 1)
      else if (e.key.toLowerCase() === 'h') hint()
      else if ((e.key === 'Enter' || e.key === ' ') && ended.current) show.current?.skip()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [press, hint, n])

  const odd = coloursOf(run.sel.reduce((a, s) => a ^ run.table[s]!, 0), k).length
  const h = hintFor(run.table, k)
  const ruledOut = run.step >= 2 ? h.ruledOut : -1
  const glow = run.step >= 3 && !run.sel.includes(h.start) ? h.start : -1
  const hintText = run.step === 1 ? (h.lonely ? 'A colour on just ONE card can never pair up. That card is out.' : h.paired ? 'A colour on exactly two cards? Take both, or neither.' : 'Pick any card, then find partners for its colours one by one.')
    : run.step === 2 ? (h.ruledOut >= 0 ? "The faded card can't be in any group." : 'Every card is in some group here. Start anywhere!')
    : run.step === 3 ? 'The glowing card is in a group. Build from it.' : null
  const deckSize = 2 ** k - 1
  const left = run.deck.length + run.table.filter(c => c !== null).length

  return (
    <div className="mx-auto max-w-md select-none">
      <div className="mb-3 flex items-center gap-2">
        <button type="button" onClick={onQuit} aria-label="Quit" className="grid size-10 place-items-center rounded-full bg-card text-muted shadow-[0_3px_0_var(--color-side)]"><Icon name="x" size={18} /></button>
        <ClockPill ms={elapsed} />
        <AnimatePresence>
          {run.combo >= 2 && <motion.span key={run.combo} initial={{ scale: 0.3, rotate: -15 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 600, damping: 14 }} className="flex items-center gap-1 rounded-full bg-orange px-3 py-1.5 font-display text-lg font-bold text-deep shadow-[0_3px_0_#d6702e]">
            <Icon name="flame" size={18} />×{run.combo}</motion.span>}
        </AnimatePresence>
        <div className="ml-auto flex items-center gap-2">
          <HintBulb onClick={hint} disabled={run.step === 3 || !left} />
          <Ring value={1 - left / deckSize} size={62} stroke={6} color={PALETTE.lime[0]} track="rgba(123,97,255,0.2)"><Mascot {...pi} size={42} /></Ring>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {hintText && <motion.div key={hintText} initial={{ opacity: 0, y: -6, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}
          className="relative mb-3 rounded-2xl bg-card px-4 py-2.5 text-sm font-bold text-body shadow-[0_3px_0_var(--color-side)]">
          <span className="absolute -top-1.5 right-8 size-3 rotate-45 bg-card" />{hintText}
        </motion.div>}
      </AnimatePresence>

      <DotsStage show={show} run={run} k={k} out={ruledOut} glow={glow} line={waiting(odd, run.sel.length, !run.deck.length, left)} onTell={told} onCard={press} />
      <p className="mt-4 text-center text-sm font-bold text-muted"><span className="num">{left}</span> cards left · {run.groups} groups</p>
    </div>
  )
}
