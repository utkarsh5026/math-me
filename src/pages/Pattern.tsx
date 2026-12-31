import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, PageTitle, PALETTE, Segmented } from '../components/ui'
import { Board, Panel, Stage, WarmUp, type BandPhase } from '../components/PatternBand'
import PatternBandHowTo from '../components/PatternBandHowTo'
import { HowToBtn } from '../components/HowTo'
import { Icon } from '../components/icons'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import {
  bandKey, BAR_SLOTS, COLS, FIRST_SONG, HEARTS, makeSong, nextStart, rowOf, sheet, STARTS, tapResult, TRICK_LINE, TWISTS, VOICES, xpForRun,
  type Part, type Playing, type Start,
} from '../lib/patternBand'
import { Loop } from '../lib/patternLoop'
import { loadPref, savePref } from '../lib/onboarding'
import { getData, markHowTo, markTried, setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'
import PatternClassic from './PatternClassic'

/**
 * Pattern: the Band. Every pattern you bring back becomes a part of a song,
 * and its player joins the stage. The rules are in src/lib/patternBand.ts, the
 * clock and the sound in src/lib/patternLoop.ts, the stage and the board in
 * src/components/PatternBand.tsx. The grid of pads it began with is still
 * here, one tap away (PatternClassic.tsx).
 */

const START_KEY = 'mathme:pattern:start'
/** The How to play opens by itself once, also for players who knew Pattern before the Band. */
const SEEN_KEY = 'mathme:pattern:band-howto'
const START_SUB: Record<Start, string> = {
  'Warm-up': 'From the first song: 4 pads a part, no twists yet.',
  Normal: 'From the third song: 5 pads and up, with twists.',
  Tough: 'From the sixth song: 7 pads and up, and every twist there is.',
}
/** Slots of the groove to read what's coming before a part plays, and to enjoy one that has just joined. */
const READ = { plain: 5, twist: 13 }, ENJOY = 13
const soundOn = () => { try { return getData().sound } catch { return false } }

interface End { reward: Reward; joined: number; songs: number; pads: number; isNew: boolean; part: Part; found: number[]; out: number[]; missed: boolean }

export default function PatternPage() {
  const [classic, setClassic] = useState(false)
  return classic ? <PatternClassic onBack={() => setClassic(false)} /> : <BandPage onClassic={() => setClassic(true)} />
}

function BandPage({ onClassic }: { onClassic: () => void }) {
  const [start, setStart] = useState(() => loadPref<Start>(START_KEY, 'Warm-up', STARTS))
  const [run, setRun] = useState<Start | null>(null)
  const [n, setN] = useState(0)
  const [end, setEnd] = useState<End | null>(null)
  const [help, setHelp] = useState(() => loadPref(SEEN_KEY, 0, [0, 1]) === 0)
  const d = useData()
  const best = d.best[bandKey(start)] ?? 0
  const pick = (s: Start) => { setStart(s); savePref(START_KEY, s) }
  const closeHelp = () => { setHelp(false); savePref(SEEN_KEY, 1); markHowTo('pattern') }
  const playing = useRef<Playing>({ locked: [], cur: null, from: 0, to: 0, found: [] })
  const [loop] = useState(() => new Loop(soundOn, slot => sheet(playing.current, slot)))
  useEffect(() => () => loop.close(), [loop])
  useEffect(() => {
    const seen = () => (document.hidden ? loop.sleep() : loop.wake())
    document.addEventListener('visibilitychange', seen)
    return () => document.removeEventListener('visibilitychange', seen)
  }, [loop])
  // The music starts inside the tap: a phone allows it only there.
  const go = (s: Start) => { sfx.pick(); pick(s); playing.current = { locked: [], cur: null, from: 0, to: 0, found: [] }; loop.start(); setEnd(null); setN(k => k + 1); setRun(s) }

  if (end && run) {
    const up = nextStart(run, end.songs), key = d.best[bandKey(run)] ?? 0
    return (
      <Celebrate best={end.isNew} reward={end.reward} kicker={`${run.toUpperCase()} · PARTS IN THE BAND`} mood={end.isNew ? 'party' : 'proud'} party={end.isNew}
        headline={end.joined === 1 ? '1 part' : `${end.joined} parts`}
        sub={end.isNew ? 'A new best from this start.' : `Your best from this start is ${key}.`}
        onAgain={() => go(run)} againLabel="Play again"
        tiles={<>
          <PopTile label="PARTS" tone="pink">{end.joined}</PopTile>
          <PopTile label="SONGS" tone="sun">{end.songs}</PopTile>
          <PopTile label="PADS" tone="sky">{end.pads}</PopTile>
        </>}>
        {end.missed && (
          <Card className="text-left">
            <h2 className="font-display text-xl font-bold">The one that got away</h2>
            <div className="mt-2"><Panel alone><Board part={end.part} phase="over" col={-1} found={end.found} out={end.out} /></Panel></div>
            <p className="mt-3 font-semibold leading-relaxed text-body">{VOICES[end.part.voice].name}: {TRICK_LINE[end.part.trick]}</p>
          </Card>
        )}
        {up && <button type="button" onClick={() => { sfx.tap(); go(up) }} className="mt-4 w-full rounded-2xl bg-soft px-4 py-3 text-center font-bold text-body">You've outgrown {run}. <u className="font-extrabold">Try {up}</u></button>}
      </Celebrate>
    )
  }
  if (run) return <Run key={n} start={run} loop={loop} playing={playing} onEnd={setEnd} onAgain={() => go(run)} onQuit={() => { loop.stop(1); setRun(null) }} />

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Pattern" sub="Remember each part and build the song." action={<HowToBtn onClick={() => setHelp(true)} />} />
      <WarmUp />
      <Card className="mt-4 text-center">
        <div className="num font-display text-5xl font-bold text-violet-d">{best}</div>
        <div className="font-bold text-muted">{best ? 'most parts in one run' : 'parts so far'}</div>
        <div className="mt-4"><Segmented value={start} onChange={pick} options={STARTS.map(v => ({ v, label: v }))} /></div>
        <p className="mt-3 text-sm font-semibold text-body">{START_SUB[start]}</p>
      </Card>
      <Btn tone="violet" silent autoFocus onClick={() => go(start)} className="mt-5 w-full py-4 text-xl">Start the band</Btn>
      {!d.sound && <p className="mt-3 flex items-center justify-center gap-1.5 text-sm font-bold text-muted"><Icon name="mute" size={18} />It's much better with the sound on.</p>}
      <Strategy mode="pattern">
        <p className="mt-2 font-semibold leading-relaxed text-body">Don't hold eight pads. Hold one idea. Cover the right half of the board in your mind and learn the left: most parts do something simple with it. They play it again, turn it upside down, or run it backwards.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">The two dotted beats are your landmarks: the left half starts on one and the right half on the other. And hum it. Up on the board is up in pitch, so a tune you can sing is a pattern you can tap.</p>
      </Strategy>
      <button type="button" onClick={() => { sfx.tap(); onClassic() }} className="mt-6 w-full text-center text-sm font-extrabold text-muted underline decoration-2 underline-offset-4">Play the old light-up pads</button>
      <AnimatePresence>{help && <PatternBandHowTo onClose={closeHelp} />}</AnimatePresence>
    </div>
  )
}

function Run({ start, loop, playing, onEnd, onAgain, onQuit }: { start: Start; loop: Loop; playing: { current: Playing }; onEnd: (e: End) => void; onAgain: () => void; onQuit: () => void }) {
  const [song, setSong] = useState(FIRST_SONG[start])
  const [parts, setParts] = useState<Part[]>(() => makeSong(FIRST_SONG[start], Math.random, soundOn()))
  const [at, setAt] = useState(0)
  const [phase, setPhase] = useState<BandPhase>('ready')
  const [found, setFound] = useState<number[]>([])
  const [out, setOut] = useState<number[]>([])
  const [hearts, setHearts] = useState(HEARTS)
  const [slips, setSlips] = useState(0)
  /** Parts in the band so far, the pads in them, and songs finished. */
  const [joined, setJoined] = useState(0)
  const [pads, setPads] = useState(0)
  const [songs, setSongs] = useState(0)
  /** One free replay a song. */
  const [again, setAgain] = useState(true)
  const [look, setLook] = useState(0)
  const [col, setCol] = useState(0)
  const [none, setNone] = useState(false)
  const [pi, react] = usePi(phase === 'show' || phase === 'count' ? 'memorize' : phase === 'recall' ? 'focus' : 'idle')
  useImmersive(phase !== 'over')
  const startedAt = useRef(performance.now()), line = useRef<HTMLDivElement>(null), nextAt = useRef(0)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (f: () => void, ms: number) => { timers.current.push(window.setTimeout(f, ms)) }

  const part = parts[at], name = VOICES[part.voice].name, twist = part.twist === 'plain' ? null : TWISTS[part.twist]

  /** Books a part to play from the first bar that leaves time to read what's coming. */
  const cue = (p: Part, looks: number) => {
    const from = Math.max(1, Math.ceil((loop.slot() + (p.twist === 'plain' ? READ.plain : READ.twist)) / BAR_SLOTS))
    playing.current = { ...playing.current, cur: p, from, to: from + looks }
    setPhase('count')
  }
  const openPart = (list: Part[], i: number) => {
    playing.current = { ...playing.current, locked: list.slice(0, i), found: [] }
    setAt(i); setFound([]); setOut([])
    cue(list[i], list[i].looks)
  }
  const nextSong = () => {
    sfx.pick(); loop.wake()
    const list = makeSong(song + 1, Math.random, loop.heard)
    setSong(song + 1); setParts(list); setSlips(0); setAgain(true)
    openPart(list, 0)
  }
  const save = (missed: boolean) => completeOther('pattern', {
    correct: joined, attempted: joined + (missed ? 1 : 0), durationMs: performance.now() - startedAt.current,
    score: joined, xp: xpForRun(start, joined, pads), tag: bandKey(start),
  })
  const finish = (missed: boolean, marks: { found: number[]; out: number[] }) => {
    const isNew = joined > 0 && setBest(bandKey(start), joined), reward = save(missed)
    loop.stop(missed ? 1.5 : 2.5)
    onEnd({ reward, joined, songs, pads, isNew, part, missed, ...marks })
  }

  /** Runs every frame: moves the beat's line, and moves the game on when the music reaches the right bar. */
  const tick = () => {
    const pos = Math.max(0, loop.slot()), bar = Math.floor(pos / BAR_SLOTS), beat = ((pos % BAR_SLOTS) / BAR_SLOTS) * COLS
    if (line.current) line.current.style.transform = `translateX(${(beat - 0.6) * 100}%)`
    if (Math.floor(beat) !== col) setCol(Math.floor(beat))
    const { from, to } = playing.current
    if (phase === 'ready') openPart(parts, 0)
    else if (phase === 'count' && bar >= from) { setLook(0); setPhase('show') }
    else if (phase === 'show') { if (bar >= to) { setPhase('recall'); sfx.patternHush() } else if (bar - from !== look) setLook(bar - from) }
    else if (phase === 'lock' && pos >= nextAt.current) {
      if (at + 1 < parts.length) { openPart(parts, at + 1); return }
      setPhase('song'); setSongs(songs + 1); blast(0.6); react('party'); sfx.tada()
      if (!slips) setHearts(h => Math.min(HEARTS, h + 1))
    }
  }
  const tickRef = useRef(tick)
  useEffect(() => { tickRef.current = tick })
  useEffect(() => {
    let id = requestAnimationFrame(function go() { tickRef.current(); id = requestAnimationFrame(go) })
    return () => cancelAnimationFrame(id)
  }, [])

  const tap = (x: number) => {
    if (phase !== 'recall' || out.includes(x)) return
    loop.wake()
    const res = tapResult(part, found, x)
    if (res === 'again') return
    if (res === 'wrong') {
      sfx.bonk(); buzz(40); react('oops'); markTried('pattern')
      const marks = { found, out: [...out, x] }
      setOut(marks.out); setSlips(slips + 1); setHearts(hearts - 1)
      if (hearts > 1) return
      // The song goes on without that part while the missed pads are shown.
      playing.current = { ...playing.current, cur: null }
      setPhase('over'); later(() => sfx.womp(), 150)
      if (joined) later(() => finish(true, marks), 2600)
      else later(() => { save(true); loop.stop(2); setNone(true) }, 1400)
      return
    }
    buzz(8); loop.play(VOICES[part.voice].lines[rowOf(x)])
    if (!loop.heard) sfx.plink(part.rows - 1 - rowOf(x))
    const got = [...found, x]
    setFound(got)
    playing.current = { ...playing.current, found: got }
    if (res !== 'clear') return
    playing.current = { ...playing.current, locked: parts.slice(0, at + 1), cur: null }
    nextAt.current = loop.slot() + ENJOY
    setJoined(joined + 1); setPads(pads + got.length); setPhase('lock'); sfx.found(); react(got.length >= 7 ? 'impressed' : 'cheer')
  }
  const hearAgain = () => { if (phase !== 'recall' || !again) return; loop.wake(); setAgain(false); cue(part, 1) }

  const msg = phase === 'ready' || phase === 'count' ? (twist ? twist.rule : `${name} next. Watch and listen.`)
    : phase === 'show' ? (part.twist === 'ears' ? 'Listen! The beat tells you when, the note tells you which line.' : part.twist === 'grump' ? 'Remember the friendly pads. Skip the grump.' : 'Remember where they light.')
    : phase === 'recall' ? (out.length && !found.length ? 'Not that one. Try another.' : `${part.twist === 'back' ? 'Backwards, in' : 'Tap them back in'} any order: ${found.length} of ${part.answer.length}.`)
    : phase === 'lock' ? TRICK_LINE[part.trick]
    : phase === 'song' ? (slips ? 'The whole band is in!' : `A perfect song! ${hearts < HEARTS ? '' : 'All hearts full.'}`)
    : `${joined ? 'The song goes on without that part. ' : ''}The dashed pads are the ones you missed.`
  return (
    <div className="mx-auto max-w-xl" onPointerDown={() => loop.wake()}>
      <div className="flex items-center justify-between gap-2 rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="flex gap-1" role="img" aria-label={`${hearts} of ${HEARTS} hearts left`}>
          {Array.from({ length: HEARTS }, (_, i) => (
            <motion.span key={i} initial={false} animate={i < hearts ? { scale: 1, opacity: 1 } : { scale: 0.7, opacity: 0.25 }} transition={{ type: 'spring', stiffness: 500, damping: 14 }} className="inline-flex text-coral">
              <Icon name="heart" size={22} fill={i < hearts ? 'currentColor' : 'none'} />
            </motion.span>
          ))}
        </span>
        <span className="text-sm font-extrabold text-muted">Song <b className="num font-display text-lg text-ink">{song + 1}</b></span>
        <span className="text-sm font-extrabold text-muted">Parts <motion.b key={joined} initial={{ scale: 1.6 }} animate={{ scale: 1 }} className="num inline-block font-display text-lg text-ink">{joined}</motion.b></span>
      </div>

      <div className="mt-3"><Stage parts={parts} at={at} phase={phase} col={col} /></div>
      <Panel>
        <Board part={part} phase={phase} look={look} col={col} found={found} out={out} line={line} onTap={tap} onHear={r => { loop.wake(); loop.play(VOICES[part.voice].lines[r]) }} />
        <AnimatePresence>
          {phase === 'count' && (
            <motion.div key={`${song}:${at}`} initial={{ opacity: 0, scale: 0.7, rotate: -4 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} exit={{ opacity: 0, scale: 1.15 }} transition={{ type: 'spring', stiffness: 480, damping: 22 }}
              className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className="rounded-3xl px-5 py-3 text-center text-deep" style={{ background: PALETTE[twist ? 'orange' : 'sun'][0], boxShadow: `0 5px 0 ${PALETTE[twist ? 'orange' : 'sun'][1]}` }}>
                <div className="font-display text-2xl font-bold">{twist ? twist.name : name}</div>
                <div className="text-sm font-extrabold">{twist ? `${name}: ` : ''}{part.answer.length} pads</div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </Panel>

      <div className="mt-3 flex items-center gap-3">
        <Mascot {...pi} size={56} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">{msg}</p>
      </div>
      {phase === 'recall' && <Btn tone="white" depth={4} className="mt-3 w-full text-base" disabled={!again} onClick={hearAgain}>{again ? 'Hear it once more (one a song)' : 'No more replays this song'}</Btn>}
      {phase === 'song' && (
        <div className="mt-3 grid grid-cols-[1fr_auto] gap-3">
          <Btn tone="violet" silent onClick={nextSong}>Next song</Btn>
          <Btn tone="white" onClick={() => finish(false, { found, out })}>Finish here</Btn>
        </div>
      )}
      {phase !== 'over' && phase !== 'song' && <button type="button" onClick={() => { sfx.tap(); if (joined) finish(false, { found, out }); else onQuit() }} className="mt-5 w-full text-center text-sm font-extrabold text-muted underline decoration-2 underline-offset-4">Stop the music</button>}
      <AnimatePresence>
        {none && (
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }} className="mt-4">
            <Card className="text-center">
              <p className="font-bold">{TRICK_LINE[part.trick]}</p>
              <p className="mt-1 font-semibold text-muted">Take your time: there's no clock on the tapping.</p>
              <Btn tone="violet" className="mt-3 w-full" silent onClick={onAgain}>Play again</Btn>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
