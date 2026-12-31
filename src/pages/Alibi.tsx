import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { HoldBtn, LevelBar } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { HowToBtn, useHowTo } from '../components/HowTo'
import AlibiHowTo from '../components/AlibiHowTo'
import { Bubble } from '../components/PiCheatsPieces'
import { RingArt, Stories, Timeline } from '../components/AlibiPieces'
import {
  accuse, checks, fits, generate, levelKey, LEVELS, missing, RULES, starsFor, strangers, why, xpFor,
  type Bar, type Case, type Level,
} from '../lib/alibi'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Alibi, the "Candy" design: a timeline mystery. Each guest came to the party
 * once and names everyone they met; two stories disagree. Slide and stretch
 * the candy bars until every story both sides agree on fits, then accuse the
 * guest whose story the bars break. The case closes only once the bars fit,
 * so it can't be guessed. Stars by slips: a wrong accusation or a hint. The
 * rules, the exact interval check and the case maker live in src/lib/alibi.ts.
 */

const LEVEL_KEY = 'mathme:alibi:level'
const INFO: Record<Level, string> = { easy: '4 guests', medium: '5 guests', hard: '6 guests' }

export default function Alibi() {
  const help = useHowTo('alibi')
  return <>
    <Deal onHelp={help.show} />
    <AnimatePresence>{help.open && <AlibiHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

function Deal({ onHelp }: { onHelp: () => void }) {
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'easy', LEVELS)
    return { level: l, c: generate(l), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(e => ({ level: l, c: generate(l, Math.random, e.c), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, c, n } = run
  return (
    <Game key={round} c={c} level={level} kicker={`${level.toUpperCase()} · CASE ${n}`} onHelp={onHelp} onNext={() => deal(level, false)}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} newLabel="New case" tone="lilac" onNew={() => { markTried('alibi'); deal(level, false) }}
        info={<span className="whitespace-nowrap">{INFO[level]}</span>} />} />
  )
}

/** Meetings both sides agree on that the bars now show. */
const agreedMet = (c: Case, bars: readonly Bar[]) => checks(c, bars).filter(p => p.claim === 'met' && p.ok).length

function Game({ c, level, kicker, onHelp, onNext, picker }: { c: Case; level: Level; kicker: string; onHelp: () => void; onNext: () => void; picker: ReactNode }) {
  const reduce = !!useReducedMotion()
  const [bars, setBars] = useState<Bar[]>(c.start)
  const [accusing, setAccusing] = useState(false)
  const [suspect, setSuspect] = useState(-1)
  const [wrong, setWrong] = useState(0)
  const [hints, setHints] = useState(0)
  const [shake, setShake] = useState({ at: -1, n: 0 })
  const [note, setNote] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('think')
  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, reduce ? Math.min(ms, 300) : ms)) }
  useImmersive(started.current !== null && !celebrate)

  function finish(final: Bar[]) {
    setDone(true); setAccusing(false)
    const slips = wrong + hints
    const stars = starsFor(slips)
    const ms = performance.now() - (started.current ?? performance.now())
    const reward = completeOther('alibi', {
      correct: 1, attempted: 1, durationMs: ms, score: final.length, xp: xpFor(level, stars), tag: levelKey(level),
      stars, helped: hints > 0, par: slips === 0,
    })
    setWon({ reward, stars })
    sfx.alibiSnap(); buzz(30); react('aha'); setNote(`${c.names[c.liar]} lied!`)
    later(() => { react('party'); if (!reduce) blast(0.8) }, 650)
    later(() => setCelebrate(true), 2400)
  }

  const onBar = (i: number, next: Bar) => {
    if (done) return
    started.current ??= performance.now()
    const after = bars.map((b, k) => (k === i ? next : b))
    const before = agreedMet(c, bars), now = agreedMet(c, after)
    if (now > before) sfx.alibiMeet(); else if (now < before) sfx.alibiPart(); else sfx.alibiStep(next[1])
    setBars(after)
    const fitNow = fits(c, after)
    if (fitNow && suspect === c.liar) { finish(after); return }
    if (fitNow && !fits(c, bars)) { react('aha'); setNote('Every story they agree on fits. Whose story do the bars break?') } else setNote(null)
  }

  const onAccuse = (i: number) => {
    if (done) return
    started.current ??= performance.now()
    setAccusing(false)
    const r = accuse(c, bars, i)
    if (r === 'wrong') {
      markTried('alibi')
      setWrong(w => w + 1); setShake(s => ({ at: i, n: s.n + 1 }))
      sfx.wrong(); buzz(60); react('oops')
      setNote(`${c.names[i]}'s story can still fit. Look again.`)
      return
    }
    setSuspect(i)
    if (r === 'solved') { finish(bars); return }
    sfx.tap(); react('encourage')
    setNote(`Maybe! Now prove it: make every other story fit.`)
  }

  const takeHint = () => {
    if (done || hints >= 2) return
    markTried('alibi')
    const h = hints + 1
    setHints(h); react('aha')
    setNote(h === 1
      ? 'Try to draw both versions. One makes a ring of guests who each meet the next, with nobody across. No timeline can draw that.'
      : 'The glowing guests make that ring in one of the two stories.')
  }

  const restart = () => { if (done) return; markTried('alibi'); setBars(c.start); setNote(null); sfx.retract(); react('shrug') }

  if (won && celebrate) {
    return (
      <Celebrate stars={won.stars} rang perfect={won.stars === 3} reward={won.reward} mood={won.stars === 3 ? 'party' : 'proud'} kicker={kicker}
        headline={`${c.names[c.liar]} lied!`} sub={why(c)}
        onAgain={onNext} againLabel="Next case"
        tiles={<>
          <PopTile label="GUESTS" tone="lilac">{c.names.length}</PopTile>
          <PopTile label="SLIPS" tone="sun">{wrong + hints}</PopTile>
          <PopTile label="STARS" tone="pink">{won.stars}/3</PopTile>
        </>}>
        <Card className="text-left">
          <RingArt c={c} />
          <p className="mt-3 font-semibold leading-relaxed text-body">
            Why a ring can't happen: take the guest in it who left first. Both of their neighbours in the ring got there before they left, and stayed till then,
            so those two were at the party at the same moment. They met, and that's a crossing.
          </p>
        </Card>
      </Celebrate>
    )
  }

  const away = strangers(c, bars)[0]
  const left = missing(c, bars).length
  const line = note ?? (fits(c, bars)
    ? 'Every story they agree on fits. Whose story do the bars break?'
    : away ? `${c.names[away.i]} and ${c.names[away.j]} overlap, but neither says they met.`
      : `${left} meeting${left === 1 ? '' : 's'} still to fit.`)

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Alibi" sub="Fit the timeline, catch the liar" action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <div className="grid gap-3">
        <div className="flex items-center gap-3">
          <Mascot {...pi} size={64} />
          <Bubble>{line}</Bubble>
        </div>
        <div className="rounded-3xl bg-card p-3 shadow-[0_5px_0_var(--color-side)]">
          <Timeline c={c} bars={bars} onBar={onBar} liar={done ? c.liar : -1} hint={hints >= 2 && !done ? c.ring : []} still={reduce} locked={done} />
        </div>
        <AnimatePresence>
          {!done && <motion.div exit={{ opacity: 0 }} className="flex gap-2">
            <Btn tone={accusing ? 'white' : 'coral'} depth={5} className="flex-1 px-3 text-base" onClick={() => setAccusing(a => !a)}>{accusing ? 'Cancel' : 'Accuse…'}</Btn>
            <HoldBtn onDone={takeHint} disabled={hints >= 2}>{hints === 0 ? 'Hold for a hint' : hints === 1 ? 'Hold for hint 2' : 'No more hints'}</HoldBtn>
            <Btn tone="white" depth={5} className="px-3 text-base" onClick={restart} aria-label="Start over">Start over</Btn>
          </motion.div>}
        </AnimatePresence>
        {accusing && <p className="text-center text-sm font-bold text-muted">Who's lying? Tap Accuse beside them.</p>}
        <Stories c={c} bars={bars} accusing={accusing} onAccuse={onAccuse} shake={shake} liar={done ? c.liar : -1} still={reduce} />
        <p className="text-center text-xs font-semibold text-muted">Each guest names everyone they met. Bars that only touch didn't meet. {RULES[level].guests} guests, one liar.</p>
      </div>

      <Strategy mode="alibi">
        <p className="mt-2 font-semibold leading-relaxed text-body">One visit is one unbroken bar, so some stories can never be drawn. The big one is a ring: four or more guests, each meeting the next, with nobody meeting across it.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Take the guest in the ring who left first. Both of their neighbours were there when they left, so those two met: a crossing. So check both versions of the disputed meeting, and look for the one that closes a ring, or leaves one open.</p>
      </Strategy>
    </div>
  )
}
