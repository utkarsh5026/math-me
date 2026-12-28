import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Btn, Card, Chip, PageTitle, PALETTE, Pill } from '../components/ui'
import Celebrate, { PopTile, blast } from '../components/Celebrate'
import { Icon } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import { HowToBtn, useHowTo } from '../components/HowTo'
import DeckRunHowTo from '../components/DeckRunHowTo'
import { HandTray, NumCard, OpChip, TableLine } from '../components/DeckRunPieces'
import {
  BEST_KEY, bestPlay, bestRun, dailyRun, dealRun, GLYPH, layCard, lineState, lineText, OP_POINTS, OPS, percent, perkById,
  REFUSAL_TEXT, ROUNDS, runKey, runStars, runXp, STAR_CUTS, WILD_VALUES, type Hand, type PerkId, type Placed, type RoundResult, type Run,
} from '../lib/deckrun'
import type { Reward } from '../lib/game'
import { completeOther } from '../lib/play'
import { getData, setBest } from '../lib/storage'
import { dayKey } from '../lib/dates'
import { loadPref, savePref } from '../lib/onboarding'
import { buzz, sfx } from '../lib/sound'
import { useImmersive } from '../lib/immersive'

/**
 * Deck Run (Training): a seeded card run in the Table look. Five rounds; each
 * deals 5 number cards and 3 operator cards and a target. Lay a line left to
 * right that lands exactly on the target and bank it; every card in it scores.
 * After each round you see par (the best line in that hand) and pick one of
 * three perks. The run is graded as a share of par, so a weak hand costs
 * nothing. Today's run is the same for everyone; a random run is practice.
 * Rules, par and dealing live in src/lib/deckrun.ts; the cards and table in
 * src/components/DeckRunPieces.tsx.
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
  const [line, setLine] = useState<Placed[]>([])
  const [shake, setShake] = useState<{ key: string; n: number } | null>(null)
  const [wildFor, setWildFor] = useState<number | null>(null)
  const [note, setNote] = useState<{ n: number; text: string } | null>(null)
  const [banked, setBanked] = useState<Banked | null>(null)
  const [pi, react] = usePi('focus')
  const st = lineState(hand, line, held)
  const total = results.reduce((a, b) => a + b.points, 0)

  const refuse = (key: string, text?: string) => {
    setShake({ key, n: Date.now() }); sfx.wrong(); buzz(40); react('oops')
    if (text) setNote({ n: Date.now(), text })
  }
  const lay = (kind: 'num' | 'op', i: number, v?: number) => {
    if (banked) return
    if (kind === 'num' && v === undefined && hand.nums[i] === 7 && held.has('wild7') && st.wantsNum) { setWildFor(i); return }
    const next = layCard(hand, line, held, { kind, i }, v)
    if (next === 'order' || next === 'used' || next === 'wild') { if (next === 'order') sfx.tap(); return }
    if (next === 'below' || next === 'split') { refuse(`${kind === 'num' ? 'n' : 'o'}${i}`, REFUSAL_TEXT[next]); return }
    setLine(next); setNote(null)
    if (kind === 'num') { sfx.cardFlick(); const t = lineState(hand, next, held); if (t.exact) { sfx.correct(2); react('correct') } }
    else sfx.cardKnock()
  }
  const undo = () => { if (banked || !line.length) return; setLine(l => l.slice(0, -1)); setNote(null); sfx.tap() }
  const finish = (folded: boolean) => {
    if (banked) return
    const b: Banked = { points: folded ? 0 : st.points, par: par.points, line: folded ? '' : lineText(st.vals, st.ops), best: lineText(par.nums, par.ops), folded }
    setBanked(b); setWildFor(null)
    if (folded) { sfx.wrong(); react('shrug') }
    else if (b.points === b.par) { sfx.parBank(); react('party'); buzz(30); if (!reduce) blast(0.35) }
    else { sfx.bank(b.points); react('cheer') }
  }

  // Keyboard: 1 to 5 lay number cards, + − × ÷ (or x, *, /) lay operators, Backspace undoes, Enter banks or goes on.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter') { e.preventDefault(); if (banked) onDone(banked); else if (st.exact) finish(false); return }
      if (banked) return
      if (wildFor !== null) {
        if (e.key === 'Escape') setWildFor(null)
        else if (/^[0-9]$/.test(e.key)) { const v = e.key === '0' ? 10 : Number(e.key); setWildFor(null); lay('num', wildFor, v) }
        return
      }
      if (e.key === 'Backspace') { undo(); return }
      if (/^[1-5]$/.test(e.key)) { lay('num', Number(e.key) - 1); return }
      const op = ({ '+': '+', '-': '-', '−': '-', '*': '*', x: '*', '×': '*', '/': '/', '÷': '/' } as const)[e.key as '+']
      if (op) { const i = hand.ops.findIndex((o, k) => o === op && !line.some(c => c.kind === 'op' && c.i === k)); if (i >= 0) lay('op', i) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="mx-auto max-w-md select-none">
      <div className="mb-3 flex items-center justify-between gap-2">
        <button type="button" onClick={onQuit} aria-label="Quit" className="grid size-11 place-items-center rounded-xl text-lilac-d hover:text-ink"><Icon name="x" size={24} weight={3} /></button>
        <div className="flex gap-1.5" aria-label={`Round ${r + 1} of ${ROUNDS}`}>
          {Array.from({ length: ROUNDS }, (_, k) => {
            const res = results[k]
            return <span key={k} className={`h-2.5 w-6 rounded-full ${k === r ? 'bg-ink' : res ? (res.points === res.par ? 'bg-sun' : res.points ? 'bg-mint' : 'bg-coral') : 'bg-line'}`} />
          })}
        </div>
        <Pill icon="star" color="#d99a00"><span className="num">{total + (banked?.points ?? 0)}</span></Pill>
      </div>

      <Card className="flex items-center gap-3 !p-4">
        <Mascot {...pi} size={64} />
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-extrabold tracking-widest text-muted">MAKE EXACTLY</div>
          <motion.div key={hand.target} initial={reduce ? false : { scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 16 }}
            className="num font-display text-5xl font-bold leading-none">{hand.target}</motion.div>
          {perks.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1">
              {perks.map(p => <span key={p} title={perkById(p).text} className="rounded-full bg-lilac px-2 py-0.5 text-[11px] font-bold text-deep">{perkById(p).name}</span>)}
            </div>
          )}
        </div>
        <div className="text-right">
          <div className="text-[11px] font-extrabold tracking-widest text-muted">POINTS</div>
          <motion.div key={st.points} initial={reduce ? false : { scale: 1.3 }} animate={{ scale: 1 }} className="num font-display text-3xl font-bold" aria-live="polite">{st.points}</motion.div>
        </div>
      </Card>

      <LayoutGroup id={`deckrun-${r}`}>
        <Card className="mt-3 !p-2"><TableLine hand={hand} line={line} st={st} banked={!!banked} still={!!reduce} /></Card>
        <div className="mt-1 h-6 text-center text-sm font-bold text-coral" aria-live="polite">
          <AnimatePresence mode="popLayout">{note && <motion.span key={note.n} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{note.text}</motion.span>}</AnimatePresence>
        </div>
        {!banked && <HandTray hand={hand} line={line} wantsNum={st.wantsNum} onTap={(k, i) => lay(k, i)} shake={shake} still={!!reduce} />}
      </LayoutGroup>

      <AnimatePresence>
        {wildFor !== null && !banked && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3 rounded-2xl bg-soft p-2">
            <p className="mb-1 text-center text-sm font-bold text-muted">Play the wild 7 as…</p>
            <div className="flex flex-wrap justify-center gap-1.5">
              {WILD_VALUES.map(v => (
                <button key={v} type="button" onClick={() => { setWildFor(null); lay('num', wildFor, v) }}
                  className="num size-9 rounded-xl bg-card font-display font-bold text-ink shadow-[0_3px_0_var(--color-side)]">{v}</button>
              ))}
              <button type="button" onClick={() => setWildFor(null)} className="h-9 rounded-xl px-2 text-sm font-bold text-muted">Cancel</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {!banked ? (
        <div className="mt-4 flex items-center gap-2">
          <Btn tone="white" className="!px-3 !py-2.5 text-base" onClick={undo} disabled={!line.length}>Undo</Btn>
          <Btn tone="white" className="!px-3 !py-2.5 text-base" onClick={() => finish(true)}>Pass</Btn>
          <motion.div className="flex-1" animate={st.exact && !reduce ? { scale: [1, 1.04, 1] } : { scale: 1 }} transition={{ repeat: st.exact && !reduce ? Infinity : 0, duration: 1.1 }}>
            <Btn tone={st.exact ? 'mint' : 'white'} className="w-full" disabled={!st.exact} onClick={() => finish(false)}>
              {st.exact ? `Bank ${st.points} points` : 'Land on the target'}
            </Btn>
          </motion.div>
        </div>
      ) : (
        <motion.div initial={reduce ? false : { y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mt-3">
          <Card tone={banked.folded ? 'coral' : banked.points === banked.par ? 'sun' : 'white'} className="grid gap-2">
            <div className="font-display text-xl font-bold">
              {banked.folded ? 'Passed' : banked.points === banked.par ? 'Par! The best line there is.' : `${Math.floor((100 * banked.points) / banked.par)}% of par`}
            </div>
            <div className="flex gap-5 font-bold">
              <span>You <span className="num font-display text-2xl">{banked.points}</span></span>
              <span>Par <span className="num font-display text-2xl">{banked.par}</span></span>
            </div>
            {banked.points !== banked.par && <p className="text-sm font-semibold">Best line: <span className="num font-display font-bold">{banked.best} = {hand.target}</span></p>}
            <Btn tone="violet" onClick={() => onDone(banked)} autoFocus>{r === ROUNDS - 1 ? 'See your run' : 'Pick a perk'}</Btn>
          </Card>
        </motion.div>
      )}

      <p className="mt-3 text-center text-xs font-semibold text-muted">
        Points: the number on each card, {OPS.map(o => `${GLYPH[o]} ${OP_POINTS[o]}`).join(', ')}. Left to right; every step stays whole and 0 or more.
      </p>
    </div>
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
      <Celebrate best={out.record} perfect={stars === 3} reward={out.reward} mood={out.record ? 'starstruck' : stars === 3 ? 'party' : stars === 2 ? 'proud' : 'encourage'} party={stars === 3 || out.record}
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
        <div className="flex items-center justify-center gap-1.5">
          <NumCard face={4} small /><OpChip op="*" small /><NumCard face={5} small /><OpChip op="+" small /><NumCard face={7} small />
          <span className="num ml-1 font-display text-2xl font-bold">= 27</span>
        </div>
        <ul className="mt-3 grid gap-1.5 font-bold text-body">
          <li className="flex items-center gap-2"><span className="text-mint-d"><Icon name="check" size={18} /></span>Land exactly on the target, working left to right.</li>
          <li className="flex items-center gap-2"><span className="text-sun-d"><Icon name="star" size={18} fill="currentColor" weight={0} /></span>Every card you use scores. Par is the best line in the hand.</li>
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
