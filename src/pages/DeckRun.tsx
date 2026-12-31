import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Btn, Card, Chip, PageTitle, PALETTE, Pill } from '../components/ui'
import Celebrate, { PopTile } from '../components/Celebrate'
import { Icon } from '../components/icons'
import Mascot from '../components/Mascot'
import { HowToBtn, useHowTo } from '../components/HowTo'
import DeckRunHowTo from '../components/DeckRunHowTo'
import DeckRunStage from '../components/DeckRunStage'
import { DeckRow, type DeckShow, type Tell } from '../components/deckrunShow'
import { useShow } from '../components/show/stage'
import {
  BEST_KEY, bestPlay, bestRun, dailyRun, dealRun, GLYPH, lineState, lineText, OP_POINTS, OPS, percent, perkById,
  REFUSAL_TEXT, ROUNDS, runKey, runStars, runXp, STAR_CUTS, WILD_VALUES, type Hand, type PerkId, type Placed, type RoundResult, type Run,
} from '../lib/deckrun'
import type { Reward } from '../lib/game'
import { completeOther } from '../lib/play'
import { getData, setBest } from '../lib/storage'
import { dayKey } from '../lib/dates'
import { loadPref, savePref } from '../lib/onboarding'
import { sfx } from '../lib/sound'
import { useImmersive } from '../lib/immersive'

/**
 * Deck Run (Training): a seeded card run at Pi's table. Five rounds; each
 * deals 5 number cards and 3 operator cards and a target. Lay a line left to
 * right that lands exactly on the target and bank it; every card in it scores.
 * After each round you see par (the best line in that hand) and pick one of
 * three perks. The run is graded as a share of par, so a weak hand costs
 * nothing. Today's run is the same for everyone; a random run is practice.
 * Rules, par and dealing live in src/lib/deckrun.ts; the table, Pi and the
 * cards in src/components/deckrunShow.ts, which DeckRunStage.tsx runs.
 */

type Kind = 'daily' | 'random'
const KIND_KEY = 'mathme:deckrun:kind'
const KINDS: readonly Kind[] = ['daily', 'random']

interface Banked extends RoundResult { line: string; best: string; folded: boolean }
interface Final { results: Banked[]; picks: PerkId[]; best: number; ms: number }

function Round({ hand, r, perks, results, onDone, onQuit }: {
  hand: Hand; r: number; perks: PerkId[]; results: Banked[]; onDone: (b: Banked) => void; onQuit: () => void
}) {
  const reduce = useReducedMotion()
  const held = useMemo(() => new Set(perks), [perks])
  const par = useMemo(() => bestPlay(hand, held)!, [hand, held])
  const show = useRef<DeckShow | null>(null)
  const [line, setLine] = useState<readonly Placed[]>([])
  const [state, setState] = useState<DeckShow['state']>('play')
  const [turned, setTurned] = useState(false)
  const [wildFor, setWildFor] = useState<number | null>(null)
  const [note, setNote] = useState<{ n: number; text: string } | null>(null)
  /** The perks that have fired so far in this count. */
  const [fired, setFired] = useState<readonly PerkId[]>([])
  const [banked, setBanked] = useState<Banked | null>(null)
  const st = lineState(hand, line, held), over = state === 'done'
  const total = results.reduce((a, b) => a + b.points, 0) + (over ? banked?.points ?? 0 : 0)

  const say = (text: string) => setNote({ n: Date.now(), text })
  const sync = () => { const s = show.current; if (s) { setLine(s.line); setState(s.state); setTurned(s.turned || s.points === s.par.points) } }
  const heard = (e: Tell) => {
    if (e.k === 'no') say(REFUSAL_TEXT[e.why])
    else if (e.k === 'order') say(e.wants === 'num' ? 'A number goes next' : 'An operator goes next')
    else if (e.k === 'used') say('That card is already on your line')
    else if (e.k === 'lay') setNote(null)
    else if (e.k === 'score' && e.perks.length) setFired(f => [...new Set([...f, ...e.perks])])
    else if (e.k === 'bonus') setFired(f => [...f, 'allin'])
    else if (e.k === 'done') sync()
  }
  const lay = (kind: 'num' | 'op', i: number, v?: number) => {
    if (state !== 'play') return
    if (kind === 'num' && v === undefined && hand.nums[i] === 7 && held.has('wild7') && st.wantsNum && !line.some(c => c.kind === 'num' && c.i === i)) { setWildFor(i); return }
    setWildFor(null); show.current?.lay(kind, i, v); sync()
  }
  const undo = () => { if (show.current?.undo()) { setWildFor(null); setNote(null); sfx.tap(); sync() } }
  // The round is settled the moment it is banked; the show only counts it out.
  const finish = (folded: boolean) => {
    const s = show.current
    if (!s || banked) return
    const b: Banked = { points: folded ? 0 : st.points, par: par.points, line: folded ? '' : lineText(st.vals, st.ops), best: lineText(par.nums, par.ops), folded }
    if (!(folded ? s.pass() : s.bank())) return
    setBanked(b); setWildFor(null); setNote(null); sync()
  }
  // A tap meant for the count can come a moment after it has ended, and must not skip the round's result.
  const ended = useRef(0)
  useEffect(() => { if (over) ended.current = performance.now() }, [over])
  const go = () => { if (banked && performance.now() - ended.current > 300) onDone(banked) }
  /** A tap on the table: count the rest at once, or turn Pi's line over. */
  const tap = () => { const s = show.current; if (s && (s.finish() || s.turn())) sync() }

  // Keyboard: 1 to 5 lay number cards, + − × ÷ (or x, *, /) lay operators, Backspace undoes, Enter banks, finishes the count or goes on, T turns Pi's line over.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'Enter') {
        // Enter on a focused card or button is that button's own click.
        if (state === 'play' && (e.target as Element).closest?.('button')) return
        e.preventDefault()
        if (e.repeat) return
        if (over) go(); else if (state === 'score') tap(); else if (st.exact) finish(false)
        return
      }
      if (over && e.key.toLowerCase() === 't') { tap(); return }
      if (state !== 'play') return
      if (wildFor !== null) {
        if (e.key === 'Escape') setWildFor(null)
        else if (/^[0-9]$/.test(e.key)) lay('num', wildFor, e.key === '0' ? 10 : Number(e.key))
        return
      }
      if (e.key === 'Backspace') { undo(); return }
      if (/^[1-5]$/.test(e.key)) { lay('num', Number(e.key) - 1); return }
      const op = ({ '+': '+', '-': '-', '−': '-', '*': '*', x: '*', '×': '*', '/': '/', '÷': '/' } as const)[e.key as '+']
      if (op) { const i = hand.ops.findIndex((o, k) => o === op && !line.some(c => c.kind === 'op' && c.i === k)); if (i >= 0) { e.preventDefault(); lay('op', i) } else say(`No ${GLYPH[op]} left in your hand`) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="mx-auto max-w-md select-none">
      <div className="mb-2 flex items-center justify-between gap-2">
        <button type="button" onClick={onQuit} aria-label="Quit" className="grid size-11 place-items-center rounded-xl text-lilac-d hover:text-ink"><Icon name="x" size={24} weight={3} /></button>
        <div className="flex gap-1.5" role="img" aria-label={`Round ${r + 1} of ${ROUNDS}`}>
          {Array.from({ length: ROUNDS }, (_, k) => {
            const res = results[k] ?? (over && k === r ? banked : null)
            return <span key={k} className={`h-2.5 w-6 rounded-full transition-colors ${res ? (res.points === res.par ? 'bg-sun' : res.points ? 'bg-mint' : 'bg-coral') : k === r ? 'bg-ink' : 'bg-line'}`} />
          })}
        </div>
        <Pill icon="star" color="#d99a00"><span className="num">{total}</span></Pill>
      </div>

      {perks.length > 0 && (
        <div className="mb-2 flex flex-wrap justify-center gap-1">
          {perks.map(p => (
            <motion.span key={p} title={perkById(p).text} initial={false} animate={fired.includes(p) && !reduce ? { scale: [1, 1.18, 1] } : { scale: 1 }} transition={{ duration: 0.3 }}
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold text-deep ${fired.includes(p) ? 'bg-sun' : 'bg-lilac'}`}>{perkById(p).name}</motion.span>
          ))}
        </div>
      )}

      <div className="relative">
        <DeckRunStage show={show} hand={hand} perks={held} line={line} state={state} turned={turned} onTell={heard} onLay={(k, i) => lay(k, i)} onTap={tap} />
        <AnimatePresence>
          {wildFor !== null && state === 'play' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute inset-x-2 bottom-2 rounded-2xl bg-card p-2 shadow-[0_4px_0_var(--color-side)]">
              <p className="mb-1 text-center text-sm font-bold text-muted">Play the wild 7 as…</p>
              <div className="flex flex-wrap justify-center gap-1.5">
                {WILD_VALUES.map(v => (
                  <button key={v} type="button" onClick={() => lay('num', wildFor, v)}
                    className="num size-9 rounded-xl bg-soft font-display font-bold text-ink shadow-[0_3px_0_var(--color-side)]">{v}</button>
                ))}
                <button type="button" onClick={() => setWildFor(null)} className="h-9 rounded-xl px-2 text-sm font-bold text-muted">Cancel</button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* One line for whatever there is to say: a refusal, then how the round went. */}
      <div className="mt-3 min-h-11 text-center text-sm font-bold" aria-live="polite">
        {over && banked ? <Verdict b={banked} target={hand.target} turned={turned} /> : (
          <AnimatePresence mode="popLayout">
            {note ? <motion.span key={note.n} className="text-coral" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{note.text}</motion.span>
              : <span key="points" className="text-xs font-semibold text-muted">A card scores its number, {OPS.map(o => `${GLYPH[o]} ${OP_POINTS[o]}`).join(', ')}. Left to right, whole numbers only, never below 0.</span>}
          </AnimatePresence>
        )}
      </div>

      <div className="mt-2 flex items-center gap-2">
        {state === 'play' ? <>
          <Btn tone="white" silent className="!px-3 !py-2.5 text-base" onClick={undo} disabled={!line.length}>Undo</Btn>
          <Btn tone="white" silent className="!px-3 !py-2.5 text-base" onClick={() => finish(true)}>Pass</Btn>
          <motion.div className="flex-1" animate={st.exact && !reduce ? { scale: [1, 1.04, 1] } : { scale: 1 }} transition={{ repeat: st.exact && !reduce ? Infinity : 0, duration: 1.1 }}>
            <Btn tone={st.exact ? 'mint' : 'white'} silent className="w-full" disabled={!st.exact} onClick={() => finish(false)}>
              {st.exact ? `Bank ${st.points} points` : `Land on ${hand.target}`}
            </Btn>
          </motion.div>
        </> : state === 'score' ? <Btn tone="white" silent className="w-full" onClick={tap}>Counting…</Btn>
          : <Btn tone="violet" className="w-full" onClick={go} autoFocus>{r === ROUNDS - 1 ? 'See your run' : 'Pick a perk'}</Btn>}
      </div>
    </div>
  )
}

/** How the round went. Pi's line is only spelled out once it has been turned over. */
function Verdict({ b, target, turned }: { b: Banked; target: number; turned: boolean }) {
  if (b.points === b.par) return <span className="font-display text-lg text-sun-d">Par! The best line there is.</span>
  return (
    <>
      <div className="font-display text-lg">{b.folded ? `Passed. Par was ${b.par}.` : `${b.points} of ${b.par}, ${Math.floor((100 * b.points) / b.par)}% of par`}</div>
      <div className="text-muted">{turned ? <>Pi’s line: <span className="num font-display text-ink">{b.best} = {target}</span></> : 'Tap the table to see the line you missed'}</div>
    </>
  )
}

function Shop({ offers, perks, onPick }: { offers: PerkId[]; perks: PerkId[]; onPick: (p: PerkId | null) => void }) {
  const reduce = useReducedMotion()
  const [picked, setPicked] = useState<PerkId | null>(null)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const pick = (id: PerkId) => { if (picked) return; setPicked(id); sfx.perk(); timer.current = window.setTimeout(() => onPick(id), reduce ? 0 : 420) }
  const fresh = offers.filter(o => !perks.includes(o))
  return (
    <div className="mx-auto grid max-w-md gap-4">
      <div className="flex items-center gap-3">
        <Mascot mood="explain" size={64} />
        <div>
          <div className="font-display text-2xl font-bold">Pick a perk</div>
          <p className="text-sm font-semibold text-muted">It changes how your cards score for the rest of the run. Today everyone gets these three.</p>
        </div>
      </div>
      <div className="grid gap-3">
        {offers.map((id, k) => {
          const p = perkById(id), have = perks.includes(id)
          return (
            <motion.button key={id} type="button" disabled={!!picked || have} onClick={() => pick(id)}
              initial={reduce ? false : { rotateY: 90, opacity: 0 }}
              animate={{ rotateY: 0, opacity: have ? 0.45 : 1, scale: picked === id ? 1.04 : picked ? 0.95 : 1 }}
              transition={{ delay: reduce ? 0 : k * 0.08, type: 'spring', stiffness: 300, damping: 22 }}
              className="rounded-3xl p-4 text-left" style={{ background: PALETTE.lilac[0], boxShadow: `0 5px 0 ${PALETTE.lilac[1]}` }}>
              <div className="font-display text-lg font-bold text-deep">{p.name}{have ? ' (you have it)' : ''}</div>
              <div className="text-sm font-semibold text-deep">{p.text}</div>
            </motion.button>
          )
        })}
      </div>
      {fresh.length === 0 && <Btn tone="violet" onClick={() => onPick(null)}>You have all three: keep going</Btn>}
    </div>
  )
}

function Play({ run, onEnd, onQuit }: { run: Run; onEnd: (f: Final) => void; onQuit: () => void }) {
  const [r, setR] = useState(0)
  const [screen, setScreen] = useState<'round' | 'shop'>('round')
  const [perks, setPerks] = useState<PerkId[]>([])
  const [results, setResults] = useState<Banked[]>([])
  const t0 = useRef(performance.now())
  const reduce = useReducedMotion()

  const done = (b: Banked) => {
    const next = [...results, b]
    setResults(next)
    if (r === ROUNDS - 1) onEnd({ results: next, picks: perks, best: bestRun(run).total, ms: Math.round(performance.now() - t0.current) })
    else setScreen('shop')
  }
  return (
    <AnimatePresence mode="wait">
      <motion.div key={`${screen}${r}`} initial={reduce ? false : { opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={reduce ? undefined : { opacity: 0, x: -30 }} transition={{ duration: 0.18 }}>
        {screen === 'round'
          ? <Round hand={run.hands[r]} r={r} perks={perks} results={results} onDone={done} onQuit={onQuit} />
          : <Shop offers={run.offers[r]} perks={perks} onPick={p => { if (p) setPerks(ps => (ps.includes(p) ? ps : [...ps, p])); setR(r + 1); setScreen('round') }} />}
      </motion.div>
    </AnimatePresence>
  )
}

const EXAMPLE = [4, '*', 5, '+', 7] as const
/** 4 × 5 + 7 = 27, acted out by the cards themselves. */
function Example() {
  const calm = !!useReducedMotion(), show = useRef<DeckRow | null>(null), cv = useShow(show)
  useEffect(() => { const s = new DeckRow(EXAMPLE); s.calm = calm; show.current = s }, [calm])
  return (
    <div className="flex items-center justify-center gap-1">
      <canvas ref={cv} role="img" aria-label="4 × 5 + 7" className="h-20 w-60 min-w-0 shrink" />
      <span className="num font-display text-2xl font-bold">= 27</span>
    </div>
  )
}

export default function DeckRun() {
  const help = useHowTo('deckrun')
  const [kind, setKindState] = useState<Kind>(() => loadPref<Kind>(KIND_KEY, 'daily', KINDS))
  const [phase, setPhase] = useState<'intro' | 'play' | 'done'>('intro')
  const [run, setRun] = useState<Run | null>(null)
  const [runN, setRunN] = useState(0)
  const [out, setOut] = useState<{ f: Final; reward: Reward; kind: Kind; first: boolean; record: boolean; pct: number } | null>(null)
  useImmersive(phase !== 'intro')

  const today = dayKey()
  const setKind = (k: Kind) => { setKindState(k); savePref(KIND_KEY, k) }
  const start = (k: Kind = kind) => { setRun(k === 'daily' ? dailyRun(today) : dealRun()); setRunN(n => n + 1); setPhase('play') }
  const end = (f: Final) => {
    const pct = percent(f.results)
    const first = kind === 'daily' && getData().best[runKey(today)] === undefined
    let record = false
    if (first) { setBest(runKey(today), pct); record = setBest(BEST_KEY, pct) && pct > 0 }
    const atPar = f.results.filter(x => x.par > 0 && x.points === x.par).length
    const reward = completeOther('deckrun', {
      correct: atPar, attempted: ROUNDS, durationMs: f.ms, score: f.results.reduce((a, b) => a + b.points, 0), xp: runXp(f.results),
      tag: kind, stars: runStars(pct), par: atPar === ROUNDS,
    })
    setOut({ f, reward, kind, first, record, pct }); setPhase('done')
  }

  if (phase === 'play' && run) return <Play key={runN} run={run} onEnd={end} onQuit={() => setPhase('intro')} />

  if (phase === 'done' && out) {
    const { f, pct } = out
    const stars = runStars(pct)
    const you = f.results.reduce((a, b) => a + b.points, 0), par = f.results.reduce((a, b) => a + b.par, 0)
    const saved = getData().best[runKey(today)]
    return (
      <Celebrate stars={stars} best={out.record} perfect={stars === 3} reward={out.reward} mood={out.record ? 'starstruck' : stars === 3 ? 'party' : stars === 2 ? 'proud' : 'encourage'} party={stars === 3 || out.record}
        kicker={out.record ? 'NEW BEST!' : out.kind === 'daily' ? (out.first ? "TODAY'S RUN" : 'REPLAY') : 'RANDOM RUN'}
        headline={`${pct}% of par`}
        sub={<>{'★'.repeat(stars)}{'☆'.repeat(3 - stars)} · {you} of {par} points{out.kind === 'daily' && !out.first && saved !== undefined ? ` · today's score stays ${saved}%` : ''}</>}
        onAgain={() => start(out.kind)} againLabel={out.kind === 'daily' ? 'Replay today' : 'New random run'}
        tiles={<>
          <PopTile label="AT PAR" tone="sun">{f.results.filter(x => x.par > 0 && x.points === x.par).length}/{ROUNDS}</PopTile>
          <PopTile label="POINTS" tone="mint">{you}</PopTile>
          <PopTile label="BEST RUN" tone="lilac">{f.best}</PopTile>
        </>}>
        <Card className="grid gap-1.5">
          {f.results.map((x, k) => (
            <div key={k} className="flex items-baseline justify-between gap-2 text-sm font-bold">
              <span className="text-muted">Round {k + 1}</span>
              <span className="num min-w-0 flex-1 truncate text-right text-muted">{x.folded ? 'passed' : x.line}</span>
              <span className={`num ${x.points === x.par ? 'text-sun-d' : ''}`}>{x.points}/{x.par}{x.points === x.par ? ' ★' : ''}</span>
            </div>
          ))}
          {f.picks.length > 0 && <p className="mt-1 text-xs font-semibold text-muted">Perks: {f.picks.map(p => perkById(p).name).join(', ')}</p>}
        </Card>
        <p className="text-center text-sm font-bold text-muted">
          Best run is the most points anyone could score today, with the best perk at every pick.
        </p>
      </Celebrate>
    )
  }

  const todays = getData().best[runKey(today)]
  const best = getData().best[BEST_KEY]
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Deck Run" sub="Land each card line exactly on the target. Practises fast arithmetic and planning." action={<HowToBtn onClick={help.show} />} />
      <div className="flex flex-wrap gap-2">
        <Chip tone="sun" on={kind === 'daily'} onClick={() => setKind('daily')}>Today's run</Chip>
        <Chip tone="sun" on={kind === 'random'} onClick={() => setKind('random')}>Random run</Chip>
      </div>
      <Card className="mt-4 flex items-center gap-3">
        <Mascot mood="think" size={64} />
        <div>
          <div className="font-display text-lg font-bold">{kind === 'daily' ? "Today's run" : 'Random run'}</div>
          <p className="text-sm font-semibold text-body">
            {kind === 'daily' ? 'The same five hands and perks for everyone today. Your first run is your score for the day.' : 'A fresh deal every time. Good for practice.'}
          </p>
        </div>
      </Card>
      <Card className="mt-4">
        <Example />
        <ul className="mt-3 grid gap-1.5 font-bold text-body">
          <li className="flex items-center gap-2"><span className="text-mint-d"><Icon name="check" size={18} /></span>Land exactly on the target, working left to right.</li>
          <li className="flex items-center gap-2"><span className="text-sun-d"><Icon name="star" size={18} fill="currentColor" weight={0} /></span>Every card you use scores and lifts Pi. The bell hangs at par, the best line in the hand.</li>
          <li className="flex items-center gap-2"><span className="text-violet-d"><Icon name="spark" size={18} /></span>Pick a perk after each round to score more.</li>
          <li className="flex items-center gap-2"><span className="text-orange"><Icon name="trophy" size={18} /></span>{ROUNDS} rounds, graded as a share of par: {STAR_CUTS[0]}% for 3 stars.</li>
        </ul>
      </Card>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <span className="num rounded-full bg-card px-3 py-1 text-sm font-extrabold text-muted shadow-[0_3px_0_var(--color-side)]">Today: {todays !== undefined ? `${todays}%` : 'not played'}</span>
        <span className="num rounded-full bg-card px-3 py-1 text-sm font-extrabold text-muted shadow-[0_3px_0_var(--color-side)]">Best day: {best !== undefined ? `${best}%` : '—'}</span>
      </div>
      <Btn tone="sun" onClick={() => start()} className="mt-5 w-full py-4 text-2xl" autoFocus>
        {kind === 'daily' && todays !== undefined ? 'REPLAY TODAY' : 'START'}
      </Btn>
      <AnimatePresence>{help.open && <DeckRunHowTo onClose={help.close} />}</AnimatePresence>
    </div>
  )
}
