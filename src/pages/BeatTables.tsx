import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, Segmented } from '../components/ui'
import { Icon } from '../components/icons'
import { HowToBtn, useHowTo } from '../components/HowTo'
import BeatHowTo from '../components/BeatHowTo'
import { QuestionCard, type KeyHit, type Said } from '../components/BeatPieces'
import BeatStage, { fetchPier, type Way } from '../components/BeatStage'
import { whenIdle } from '../components/buddies/load'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import {
  bpmFor, COUNT_IN, isDownbeat, isSpeedUp, lagFrom, LEVELS, levelKey, MAX_LAG, ROWS, stars as starsFor,
  tapOffset, trackById, tracksFor, TUNE_GAP, TUNE_TICKS, xpFor, type Level, type Mark, type Row, type TrackId,
} from '../lib/beatTables'
import { bandBeat, finish, play } from '../lib/beatMusic'
import { BeatRun, JOIN_EVERY, PLAYERS } from '../lib/beatRun'
import { loadPref, savePref } from '../lib/onboarding'
import { getData, markTried, setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { beatClock, buzz, sfx, tickAt } from '../lib/sound'

/**
 * Beat Tables (Training), on a pier at sunset: answers roll down the boards on
 * a beat to a xylophone of sea glass at your feet. Tap the key with the right
 * answer as its row reaches it; every right answer plays the next note of the
 * track's tune, and every fifth in a row brings a player onto the band's stage.
 * The rules and timing are in src/lib/beatTables.ts, the run in beatRun.ts and
 * what the band plays in beatMusic.ts. The beat is scheduled on the audio clock
 * by sfx's beatClock; the stage is src/components/BeatStage.tsx.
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
  const calm = !!useReducedMotion()
  useEffect(() => calm ? undefined : whenIdle(fetchPier), [calm])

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
    setOut({ f, reward, stars: s, isNew })
  }

  if (phase === 'play') return <Play key={run} level={level} track={track} lag={lag} onEnd={end} onDone={() => setPhase('done')} onQuit={() => setPhase('intro')} />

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
          <li className="flex items-center gap-2"><span className="text-pink-d"><Icon name="xylo" size={18} /></span>{JOIN_EVERY} right in a row brings a player on stage. Fill the band for a big finish.</li>
          <li className="flex items-center gap-2"><span className="text-sun-d"><Icon name="star" size={18} fill="currentColor" weight={0} /></span>Stars for right answers: 60%, 80% or 95% of the track.</li>
        </ul>
      </Card>
      <TuneBeat lag={lag} onLag={changeLag} />
      <Btn tone="mint" onClick={start} className="mt-5 w-full py-4 text-2xl" autoFocus>START</Btn>
      <AnimatePresence>{help.open && <BeatHowTo onClose={help.close} />}</AnimatePresence>
    </div>
  )
}

const LANE_OF: Record<string, number> = { '1': 0, '2': 1, '3': 2, j: 0, k: 1, l: 2, ArrowLeft: 0, ArrowDown: 1, ArrowRight: 2 }
const JOINS = ['A bear on drums!', 'A frog on bass!', 'A cat on horn!', 'A bunny on maracas!']
/** How long the last chord is left to ring before the results, in ms: the full band has fireworks. A tap goes on at once, after a moment in which a late one is only a late one. */
const RING = { flat: 1400, pier: 2400, full: 3600 }, LATE_MS = 500

function Play({ level, track, lag, onEnd, onDone, onQuit }: { level: Level; track: TrackId; lag: number; /** The run is over and can be saved. */ onEnd: (f: Final) => void; /** The last chord has rung. */ onDone: () => void; onQuit: () => void }) {
  const reduce = !!useReducedMotion()
  const [run] = useState(() => new BeatRun(track))
  const [way, setWay] = useState<Way | null>(null)
  const [keys, setKeys] = useState<KeyHit[]>([{ n: 0, kind: 'open' }, { n: 0, kind: 'open' }, { n: 0, kind: 'open' }])
  const [said, setSaid] = useState<Said | null>(null)
  const [cry, setCry] = useState<{ n: number; text: string } | null>(null)
  const [count, setCount] = useState(COUNT_IN)
  const [pi, react] = usePi('focus')
  const ended = useRef(0), began = useRef(0), cb = useRef({ onEnd, onDone })
  useLayoutEffect(() => { cb.current = { onEnd, onDone } })
  const shout = (text: string) => { setCry(c => ({ n: (c?.n ?? 0) + 1, text })) }

  // What the run says: a sound, a buzz, a word over the lane and Pi's face.
  useEffect(() => {
    let later = 0
    const off = run.on(e => {
      if (e.k === 'end') {
        ended.current = performance.now()
        const [a, z] = run.beats.slice(-2), last = run.hits[run.hits.length - 1], full = run.band.here === PLAYERS
        play(finish(run.band.here, (z - a) / 1000), Math.max(0, last + z - a - run.now) / 1000); buzz(full ? [40, 80, 60] : 30)
        cb.current.onEnd({ level, track, marks: run.marks, rows: run.rows, best: run.best, durationMs: Math.round(ended.current - began.current) })
        later = window.setTimeout(() => { cb.current.onDone() }, RING[way === 'pier' ? full ? 'full' : 'pier' : 'flat'])
        return
      }
      if (e.k === 'join') { shout(JOINS[e.who]); react('cheer'); return }
      if (e.k === 'back') return
      const lane = e.lane ?? (e.k === 'miss' ? run.rows[e.row].lane : 0), kind: Mark = e.k === 'hit' ? e.grade : e.k === 'miss' ? 'miss' : 'open'
      if (e.k === 'tap') sfx.tap()
      else if (e.k === 'hit') { sfx.xylo(e.note, e.grade === 'perfect'); buzz(12); if (e.grade === 'perfect') react('correct') }
      else { sfx.beatMiss(); buzz(40); react('oops') }
      if (e.lane !== null) setKeys(ks => ks.map((x, k) => (k === lane ? { n: x.n + 1, kind } : x)))
      if (e.k !== 'tap') setSaid(s => ({ n: (s?.n ?? 0) + 1, lane, text: e.k === 'miss' ? e.lane === null ? 'Missed' : 'Wrong key' : e.grade === 'perfect' ? 'Perfect' : 'Good', good: e.k === 'hit' }))
    })
    return () => { off(); clearTimeout(later) }
  }, [run, way])

  // The song starts once it is settled how it's shown.
  useEffect(() => {
    if (!way || run.over) return
    began.current = performance.now()
    let raf = 0, b = -1, there = run.band.here
    const clock = beatClock(run.beats, (i, when) => { tickAt(when, isDownbeat(i)); there = bandBeat(run, i, when, there) })
    run.clock = () => performance.now() - clock.t0 - lag
    const frame = () => {
      // The beat as the haptics feel it: a buzz on the first beat of a bar with the sound off, and the speed-up.
      for (const t = performance.now() - clock.t0; b + 1 < run.beats.length && run.beats[b + 1] <= t;) {
        b++; if (b <= COUNT_IN) setCount(COUNT_IN - b)
        if (!getData().sound && isDownbeat(b)) buzz(15)
        if (isSpeedUp(b)) { sfx.faster(); shout('Faster!'); react('impressed') }
      }
      run.pass(); if (!run.over) raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => { cancelAnimationFrame(raf); clock.stop() }
  }, [run, way])

  const tap = (lane: number) => {
    if (run.over) { if (performance.now() - ended.current > LATE_MS) onDone() } else if (way) run.tap(lane)
  }
  // Keys: 1 2 3, J K L, or the arrow keys.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key in LANE_OF && !e.repeat) { e.preventDefault(); tap(LANE_OF[e.key]) } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const next = run.next, done = next < 0 ? ROWS : next, combo = run.run
  return (
    <div className="mx-auto flex max-w-md flex-col select-none">
      <div className="flex items-center gap-3">
        <button type="button" onClick={run.over ? onDone : onQuit} aria-label={run.over ? 'See your results' : 'Quit'} className="grid size-11 place-items-center rounded-xl text-lilac-d hover:text-ink"><Icon name="x" size={24} weight={3} /></button>
        <div className="h-[18px] flex-1 overflow-hidden rounded-full bg-line" role="img" aria-label={`${done} of ${ROWS} rows played`}>
          <motion.div className="h-full rounded-full bg-mint" animate={{ width: `${Math.max(done / ROWS, 0.03) * 100}%` }} transition={{ duration: 0.25 }}
            style={{ boxShadow: 'inset 0 -5px 0 rgba(0,0,0,.12), inset 0 4px 0 rgba(255,255,255,.35)' }} />
        </div>
        <span className="num text-sm font-extrabold text-muted">{run.right}/{ROWS}</span>
      </div>

      <div className="mt-2 flex h-15 items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {/* On the pier Pi is up on the stage. */}
          {way === 'flat' && <Mascot size={60} {...pi} combo={combo} />}
          <div>
            <AnimatePresence mode="popLayout">
              {combo > 1 && (
                <motion.div key={combo} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}
                  className="num flex items-center gap-1 font-display text-xl font-bold text-orange-d"><Icon name="flame" size={18} />{combo} in a row</motion.div>
              )}
            </AnimatePresence>
            <div className="num text-xs font-bold text-muted">{trackById(track).label} · {bpmFor(level, next < 0 ? ROWS - 1 : next)} bpm</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {/* The first sum is there from the start, with the count beside it. */}
          {way && count > 0 && <motion.span key={count} initial={reduce ? false : { scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="num font-display text-3xl font-bold text-orange-d">{count}</motion.span>}
          <QuestionCard k={way ? next : 'wait'} text={!way ? 'Get ready' : next >= 0 ? run.rows[next].q : 'Done!'} still={reduce} />
        </div>
      </div>

      <div className="mt-2">
        <BeatStage run={run} keys={keys} said={said} onTap={tap} onReady={setWay} tall="h-[min(calc(100dvh-13rem),38rem)] min-h-80" height={420}>
          <AnimatePresence>{cry && (
            <motion.div key={cry.n} role="status" initial={reduce ? { opacity: 0 } : { x: -40, opacity: 0 }} animate={{ x: 0, opacity: [0, 1, 1, 0] }} transition={{ duration: 1.6 }}
              className="pointer-events-none absolute left-3 top-3 z-20 rounded-full bg-orange px-3 py-1 font-display font-bold text-deep shadow-[0_3px_0_var(--color-orange-d)]">{cry.text}</motion.div>
          )}</AnimatePresence>
        </BeatStage>
      </div>
      <p className="mt-2 text-center text-xs font-bold text-muted">Tap a key, or press 1 2 3 · J K L · ← ↓ →</p>
    </div>
  )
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
