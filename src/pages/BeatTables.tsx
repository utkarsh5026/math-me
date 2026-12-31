import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, Segmented } from '../components/ui'
import { Icon } from '../components/icons'
import { HowToBtn, useHowTo } from '../components/HowTo'
import BeatHowTo from '../components/BeatHowTo'
import { QuestionCard, XyloStage, type KeyHit, type Said } from '../components/BeatPieces'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import {
  beatTimes, bpmFor, COUNT_IN, isDownbeat, isSpeedUp, judge, lagFrom, LEVELS, levelKey, makeTrack, MAX_LAG, rowBeat, rowY, ROWS, slidPast, stars as starsFor,
  tapOffset, trackById, tracksFor, tuneNote, TUNE_GAP, TUNE_TICKS, xpFor, type Level, type Mark, type Row, type TrackId,
} from '../lib/beatTables'
import { loadPref, savePref } from '../lib/onboarding'
import { getData, markTried, setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { beatClock, buzz, sfx, tickAt } from '../lib/sound'

/**
 * Beat Tables (Training), in the Xylophone look: answers ride down three lanes
 * on a beat and land on three candy keys. Tap the key with the right answer as
 * its row reaches the line; every right answer plays the next note of the
 * track's tune, so a clean run sounds like a song. Rules and timing live in
 * src/lib/beatTables.ts; the beat is scheduled on the audio clock by sfx's
 * beatClock; the stage and keys are in src/components/BeatPieces.tsx.
 */

const LEVEL_KEY = 'mathme:beat:level'
const TRACK_KEY = 'mathme:beat:track'
const LAG_KEY = 'mathme:beat:lag'
const LEVEL_SUB: Record<Level, string> = { Learn: '× 2, × 5, × 10 and bonds to 10', Easy: '× 3, × 4, × 6 and bonds to 20', Hard: '× 7, × 8, × 9 and all of × 6 to 9' }

const loadLag = () => { try { const v = Number(JSON.parse(localStorage.getItem(LAG_KEY) ?? '0')); return Number.isFinite(v) ? Math.max(0, Math.min(MAX_LAG, Math.round(v))) : 0 } catch { return 0 } }
const saveLag = (ms: number) => savePref(LAG_KEY, ms)
const starText = (n: number) => (n ? '★'.repeat(n) : '—')

interface Final { level: Level; track: TrackId; marks: Mark[]; rows: Row[]; best: number; durationMs: number }

export default function BeatTables() {
  const help = useHowTo('beat')
  const data = useData()
  const [level, setLevel] = useState(() => loadPref<Level>(LEVEL_KEY, 'Learn', LEVELS))
  const [track, setTrack] = useState<TrackId>(() => {
    const t = loadPref<TrackId>(TRACK_KEY, tracksFor(level)[0].id, tracksFor(level).map(x => x.id))
    return t
  })
  const [lag, setLag] = useState(loadLag)
  const [phase, setPhase] = useState<'intro' | 'play' | 'done'>('intro')
  const [run, setRun] = useState(0)
  const [out, setOut] = useState<{ f: Final; reward: Reward; stars: number; isNew: boolean } | null>(null)
  useImmersive(phase === 'play')

  const pickLevel = (l: Level) => { savePref(LEVEL_KEY, l); setLevel(l); const t = tracksFor(l)[0].id; savePref(TRACK_KEY, t); setTrack(t) }
  const pickTrack = (t: TrackId) => { savePref(TRACK_KEY, t); setTrack(t) }
  const changeLag = (ms: number) => { saveLag(ms); setLag(ms) }
  const start = () => { setRun(r => r + 1); setPhase('play') }

  const end = (f: Final) => {
    const perfect = f.marks.filter(m => m === 'perfect').length, good = f.marks.filter(m => m === 'good').length
    const s = starsFor(perfect + good)
    markTried('beat')
    const isNew = s > 0 && setBest(levelKey(f.track), s)
    const reward = completeOther('beat', {
      correct: perfect + good, attempted: f.rows.length, durationMs: f.durationMs, score: 3 * perfect + 2 * good,
      xp: xpFor(f.level, perfect, good), bestCombo: f.best, tag: levelKey(f.track), ...(s ? { stars: s } : {}),
    })
    setOut({ f, reward, stars: s, isNew }); setPhase('done')
  }

  if (phase === 'play') return <Play key={run} level={level} track={track} lag={lag} onEnd={end} onQuit={() => setPhase('intro')} />

  if (phase === 'done' && out) {
    const { f, stars } = out
    const perfect = f.marks.filter(m => m === 'perfect').length, good = f.marks.filter(m => m === 'good').length
    const missed = f.rows.filter((_, i) => f.marks[i] === 'miss')
    return (
      <Celebrate stars={stars} best={out.isNew} perfect={stars === 3} reward={out.reward} mood={out.isNew ? 'starstruck' : stars === 3 ? 'party' : stars ? 'proud' : 'encourage'}
        kicker={out.isNew ? 'NEW BEST!' : trackById(f.track).label.toUpperCase()} headline={starText(stars)}
        sub={`${perfect + good} of ${f.rows.length} right · best run ${f.best}`} onAgain={start}
        tiles={<>
          <PopTile label="PERFECT" tone="sun">{perfect}</PopTile>
          <PopTile label="GOOD" tone="mint">{good}</PopTile>
          <PopTile label="MISSED" tone="pink">{f.marks.filter(m => m === 'miss').length}</PopTile>
        </>}>
        {missed.length > 0 && (
          <details className="rounded-3xl bg-card p-4 shadow-[0_5px_0_var(--color-side)]" open>
            <summary className="cursor-pointer font-display text-lg font-semibold">The ones that got away</summary>
            <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 font-bold">
              {[...new Map(missed.map(r => [r.q, r])).values()].map(r => <li key={r.q} className="num">{r.q.replace('?', String(r.answer)).replace(/^(\d+) × (\d+)$/, `$1 × $2 = ${r.answer}`)}</li>)}
            </ul>
          </details>
        )}
      </Celebrate>
    )
  }

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Beat Tables" sub="Tap the right answer on the beat." action={<HowToBtn onClick={help.show} />} />
      <div className="mb-2 flex justify-center"><Segmented value={level} onChange={pickLevel} options={LEVELS.map(l => ({ v: l, label: l }))} /></div>
      <p className="mb-3 text-center text-sm font-bold text-muted">{LEVEL_SUB[level]}</p>
      <Card>
        <div className="font-display text-lg font-bold">Pick a track</div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {tracksFor(level).map(t => (
            <Chip key={t.id} on={track === t.id} onClick={() => pickTrack(t.id)} tone="mint">
              <span className="flex items-center justify-between gap-2"><span>{t.label}</span><span className="text-sm">{starText(data.best[levelKey(t.id)] ?? 0)}</span></span>
            </Chip>
          ))}
        </div>
        <ul className="mt-4 grid gap-1.5 text-sm font-bold text-body">
          <li className="flex items-center gap-2"><span className="text-mint-d"><Icon name="check" size={18} /></span>{ROWS} sums, a row on every second beat. Every 8 rows it gets faster.</li>
          <li className="flex items-center gap-2"><span className="text-sun-d"><Icon name="star" size={18} fill="currentColor" weight={0} /></span>Stars for right answers: 60%, 80% or 95% of the track.</li>
        </ul>
      </Card>
      <TuneBeat lag={lag} onLag={changeLag} />
      <Btn tone="mint" onClick={start} className="mt-5 w-full py-4 text-2xl" autoFocus>START</Btn>
      <AnimatePresence>{help.open && <BeatHowTo onClose={help.close} />}</AnimatePresence>
    </div>
  )
}

function Play({ level, track, lag, onEnd, onQuit }: { level: Level; track: TrackId; lag: number; onEnd: (f: Final) => void; onQuit: () => void }) {
  const reduce = !!useReducedMotion()
  const [rows] = useState(() => makeTrack(track))
  const beats = useMemo(() => beatTimes(level), [level])
  const hits = useMemo(() => rows.map((_, i) => beats[rowBeat(i)]), [rows, beats])
  const [now, setNow] = useState(-1e9)
  const [marks, setMarks] = useState<Mark[]>(() => Array(rows.length).fill('open'))
  const [lanes, setLanes] = useState<(number | null)[]>(() => Array(rows.length).fill(null))
  const [keys, setKeys] = useState<KeyHit[]>([{ n: 0, kind: 'open' }, { n: 0, kind: 'open' }, { n: 0, kind: 'open' }])
  const [said, setSaid] = useState<Said | null>(null)
  const [combo, setCombo] = useState(0)
  const [faster, setFaster] = useState(0)
  const [pi, react] = usePi('focus')

  const t0 = useRef(0), raf = useRef(0), lastBeat = useRef(-1), stopClock = useRef<() => void>(() => {}), began = useRef(0)
  const marksRef = useRef<Mark[]>(marks), lanesRef = useRef<(number | null)[]>(lanes), comboRef = useRef(0), bestRef = useRef(0), rightRef = useRef(0), over = useRef(false)

  const setMark = (i: number, m: Mark, lane: number | null) => {
    marksRef.current = marksRef.current.map((x, k) => (k === i ? m : x)); setMarks(marksRef.current)
    lanesRef.current = lanesRef.current.map((x, k) => (k === i ? lane : x)); setLanes(lanesRef.current)
  }
  const miss = (i: number, lane: number | null) => {
    setMark(i, 'miss', lane)
    comboRef.current = 0; setCombo(0)
    sfx.beatMiss(); buzz(40); react('oops')
    setSaid(s => ({ n: (s?.n ?? 0) + 1, lane: lane ?? rows[i].lane, text: lane === null ? 'Missed' : 'Wrong key', good: false }))
    if (lane !== null) setKeys(ks => ks.map((x, k) => (k === lane ? { n: x.n + 1, kind: 'miss' } : x)))
  }

  const finish = () => {
    over.current = true
    cancelAnimationFrame(raf.current); stopClock.current()
    onEnd({ level, track, marks: marksRef.current, rows, best: bestRef.current, durationMs: Math.round(performance.now() - began.current) })
  }

  useEffect(() => {
    began.current = performance.now()
    const clock = beatClock(beats, (i, when) => tickAt(when, isDownbeat(i)))
    t0.current = clock.t0; stopClock.current = clock.stop
    const frame = () => {
      const t = performance.now() - t0.current
      setNow(t)
      // The beat as Pi and the haptics feel it: a buzz on the first beat of a bar with the sound off, and the speed-up.
      while (lastBeat.current + 1 < beats.length && beats[lastBeat.current + 1] <= t) {
        const b = ++lastBeat.current
        if (!getData().sound && isDownbeat(b)) buzz(15)
        if (isSpeedUp(b)) { sfx.faster(); setFaster(f => f + 1); react('impressed') }
      }
      for (const i of slidPast(hits, marksRef.current, t - lag)) miss(i, null)
      if (t - lag > hits[hits.length - 1] + 900) { finish(); return }
      raf.current = requestAnimationFrame(frame)
    }
    raf.current = requestAnimationFrame(frame)
    return () => { cancelAnimationFrame(raf.current); clock.stop() }
  }, [])

  const tap = (lane: number) => {
    if (over.current) return
    const r = judge(rows, hits, marksRef.current, lane, performance.now() - t0.current - lag)
    if (r.k === 'none') { sfx.tap(); setKeys(ks => ks.map((x, k) => (k === lane ? { n: x.n + 1, kind: 'open' } : x))); return }
    if (r.k === 'wrong') { miss(r.row, lane); return }
    setMark(r.row, r.grade, lane)
    const c = comboRef.current + 1; comboRef.current = c; setCombo(c); bestRef.current = Math.max(bestRef.current, c)
    sfx.xylo(tuneNote(rightRef.current++), r.grade === 'perfect'); buzz(12)
    if (c % 10 === 0) { sfx.combo(); react('cheer') } else if (r.grade === 'perfect') react('correct')
    setKeys(ks => ks.map((x, k) => (k === lane ? { n: x.n + 1, kind: r.grade } : x)))
    setSaid(s => ({ n: (s?.n ?? 0) + 1, lane, text: r.grade === 'perfect' ? 'Perfect' : 'Good', good: true }))
  }

  // Keys: 1 2 3, J K L, or the arrow keys.
  useEffect(() => {
    const keyLane: Record<string, number> = { '1': 0, '2': 1, '3': 2, j: 0, k: 1, l: 2, ArrowLeft: 0, ArrowDown: 1, ArrowRight: 2 }
    const onKey = (e: KeyboardEvent) => { if (e.key in keyLane && !e.repeat) { e.preventDefault(); tap(keyLane[e.key]) } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const visible = rows.map((row, i) => ({ i, y: rowY(level, hits[i], i, now - lag), opts: row.opts, lane: row.lane, mark: marks[i], hitLane: lanes[i] }))
    .filter(r => r.y > -0.15 && r.y < 1.3)
  const next = marks.findIndex(m => m === 'open')
  const countIn = lastBeat.current < COUNT_IN ? COUNT_IN - Math.max(0, lastBeat.current) : 0
  const right = marks.filter(m => m === 'perfect' || m === 'good').length
  const done = marks.filter(m => m !== 'open').length

  return (
    <div className="mx-auto flex max-w-md flex-col select-none">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => { finishQuietly(); onQuit() }} aria-label="Quit" className="grid size-11 place-items-center rounded-xl text-lilac-d hover:text-ink"><Icon name="x" size={24} weight={3} /></button>
        <div className="h-[18px] flex-1 overflow-hidden rounded-full bg-line" role="img" aria-label={`${done} of ${rows.length} rows played`}>
          <motion.div className="h-full rounded-full bg-mint" animate={{ width: `${Math.max(done / rows.length, 0.03) * 100}%` }} transition={{ duration: 0.25 }}
            style={{ boxShadow: 'inset 0 -5px 0 rgba(0,0,0,.12), inset 0 4px 0 rgba(255,255,255,.35)' }} />
        </div>
        <span className="num text-sm font-extrabold text-muted">{right}/{rows.length}</span>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Mascot size={60} {...pi} combo={combo} />
          <div>
            <AnimatePresence mode="popLayout">
              {combo > 1 && (
                <motion.div key={combo} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}
                  className="num flex items-center gap-1 font-display text-xl font-bold text-orange-d"><Icon name="flame" size={18} />{combo} in a row</motion.div>
              )}
            </AnimatePresence>
            <div className="num text-xs font-bold text-muted">{trackById(track).label} · {bpmFor(level, Math.max(0, next))} bpm</div>
          </div>
        </div>
        <QuestionCard k={countIn ? `c${countIn}` : next} text={countIn ? String(countIn) : next >= 0 ? rows[next].q : '—'} still={reduce} />
      </div>

      <div className="relative mt-3">
        <XyloStage rows={visible} keys={keys} said={said} onTap={tap} reduce={reduce} height={420} />
        <AnimatePresence>{faster > 0 && (
          <motion.div key={faster} initial={{ x: -40, opacity: 0 }} animate={{ x: 0, opacity: [0, 1, 1, 0] }} transition={{ duration: 1.4 }}
            className="pointer-events-none absolute left-3 top-3 z-20 rounded-full bg-orange px-3 py-1 font-display font-bold text-deep shadow-[0_3px_0_var(--color-orange-d)]">Faster!</motion.div>
        )}</AnimatePresence>
      </div>
      <p className="mt-2 text-center text-xs font-bold text-muted">Tap a key, or press 1 2 3 · J K L · ← ↓ →</p>
    </div>
  )

  function finishQuietly() { over.current = true; cancelAnimationFrame(raf.current); stopClock.current() }
}

/** Tune the beat: 8 ticks; you tap along; the middle gap between your taps and the ticks is the lag the judge allows for. Kept on this device. */
function TuneBeat({ lag, onLag }: { lag: number; onLag: (ms: number) => void }) {
  const [on, setOn] = useState(false)
  const [taps, setTaps] = useState(0)
  const [note, setNote] = useState('')
  const ticks = useRef<number[]>([]), offs = useRef<number[]>([]), stop = useRef<() => void>(() => {}), timer = useRef(0)
  useEffect(() => () => { stop.current(); clearTimeout(timer.current) }, [])
  const go = () => {
    const times = Array.from({ length: TUNE_TICKS }, (_, i) => i * TUNE_GAP)
    const clock = beatClock(times, (i, when) => tickAt(when, i % 4 === 0), 400)
    stop.current = clock.stop
    ticks.current = times.map(t => clock.t0 + t)
    offs.current = []; setTaps(0); setNote(''); setOn(true)
    timer.current = window.setTimeout(() => {
      clock.stop(); setOn(false)
      const ms = lagFrom(offs.current)
      if (ms === null) setNote('Not enough taps to tell. Try again, tapping with each tick.')
      else { onLag(ms); setNote(ms ? `Your taps land ${ms} ms after the tick, so the game allows for that.` : 'Your taps land right on the tick.') }
    }, 400 + TUNE_TICKS * TUNE_GAP)
  }
  const tap = () => {
    if (!on) return
    const off = tapOffset(ticks.current, performance.now())
    if (off !== null) { offs.current.push(off); setTaps(n => n + 1) }
  }
  return (
    <Card className="mt-4">
      <div className="flex items-baseline justify-between gap-2">
        <div className="font-display text-lg font-bold">Tune the beat</div>
        <span className="num text-sm font-extrabold text-muted">{lag} ms</span>
      </div>
      <p className="text-sm font-semibold text-muted">Phones and headphones play sound a little late. Tap along with 8 ticks once, and the game allows for the gap on this device.</p>
      <div className="mt-3 flex gap-2">
        <Btn tone="lilac" depth={5} className="px-4 py-2.5 text-base" onClick={go} disabled={on}>{on ? 'Listen…' : 'Start'}</Btn>
        <Btn tone="sun" depth={5} className="flex-1 py-2.5 text-base" onPointerDown={tap} silent disabled={!on}>{on ? `Tap! ${taps}/${TUNE_TICKS}` : 'Tap here'}</Btn>
        {lag > 0 && <Btn tone="white" depth={5} className="px-3 py-2.5 text-base" onClick={() => { onLag(0); setNote('') }}>Reset</Btn>}
      </div>
      {note && <p className="mt-2 text-sm font-bold text-body">{note}</p>}
    </Card>
  )
}
