import { useEffect, useRef, useState, type RefObject } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, PALETTE, type Tone } from '../components/ui'
import { Pal } from '../components/Pal'
import { Icon } from '../components/icons'
import { usePi } from '../components/Mascot'
import { blast } from '../components/Celebrate'
import { ROW_TONES } from '../components/PatternPieces'
import { getData } from '../lib/storage'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'
import { BAR, type Note } from '../lib/untangleGroove'
import { COLS, colOf, HEARTS, makeSong, rowOf, songAt, TRICK_LINE, TWISTS, VOICES, type Line, type Part, type Start } from './pattern-rules'
import { Coach, Hud, Over, Ready } from './pattern-kit'
import { Loop } from './pattern-loop'

/**
 * Version 1, the Band. The board is a bar of music: left to right is time, up
 * and down is pitch. A part plays and lights its pads as the beat sweeps past;
 * tap it back and it stays in the song, its player hops on stage, and the next
 * part plays on top. A song is three to five parts.
 */

type Phase = 'ready' | 'count' | 'show' | 'recall' | 'lock' | 'song' | 'over'
/** Slots to read the banner before a part starts, and to enjoy one that has just joined. */
const READ = { plain: 5, twist: 13 }, ENJOY = 13
const STAGE_TONES: Tone[] = ['coral', 'violet', 'orange', 'sky', 'sun', 'pink', 'mint', 'lime']

const noteOf = (l: Line, soft = 1): Note => ({ part: l.part, hit: l.hit, pitches: l.pitches, len: l.len, loud: l.loud * soft })
const toneFor = (voice: number, row: number): Tone => ROW_TONES[(row * 2 + voice * 3) % ROW_TONES.length]
const soundOn = () => { try { return getData().sound } catch { return false } }

/** What the loop plays, read about a fifth of a second ahead of the ear. */
interface Live { locked: Part[]; cur: Part | null; from: number; to: number; found: number[] }

export function BandGame() {
  const reduce = !!useReducedMotion()
  const [phase, setPhase] = useState<Phase>('ready')
  const [song, setSong] = useState(0)
  const [begun, setBegun] = useState(0)
  const [parts, setParts] = useState<Part[]>([])
  const [at, setAt] = useState(0)
  const [found, setFound] = useState<number[]>([])
  const [out, setOut] = useState<number[]>([])
  const [hearts, setHearts] = useState(HEARTS)
  const [slips, setSlips] = useState(0)
  const [score, setScore] = useState(0)
  const [joined, setJoined] = useState(0)
  const [again, setAgain] = useState(true)
  /** Which look at the part this is (0 the first), and the column the beat is on. */
  const [look, setLook] = useState(0)
  const [col, setCol] = useState(0)
  const [pi, react] = usePi(phase === 'show' || phase === 'count' ? 'memorize' : phase === 'recall' ? 'focus' : 'idle')
  useImmersive(phase !== 'ready' && phase !== 'over')

  const live = useRef<Live>({ locked: [], cur: null, from: 0, to: 0, found: [] })
  const [loop] = useState(() => new Loop(soundOn, slot => {
    const { locked, cur, from, to, found: got } = live.current
    if (slot % 2) return []
    const bar = Math.floor(slot / BAR), c = (slot % BAR) / 2, notes: Note[] = []
    const add = (p: Part, pads: readonly number[], soft: number) => { for (const x of pads) if (colOf(x) === c) notes.push(noteOf(VOICES[p.voice].lines[rowOf(x)], soft)) }
    // While a part is being learned, the rest of the band plays softly behind it.
    const showing = cur !== null && bar >= from && bar < to
    for (const p of locked) add(p, p.answer, showing ? 0.45 : 0.8)
    if (cur && showing) add(cur, cur.shown, 1)
    if (cur && bar >= to) add(cur, got, 1)
    return notes
  }))
  useEffect(() => () => loop.close(), [loop])
  useEffect(() => {
    const seen = () => (document.hidden ? loop.sleep() : loop.wake())
    document.addEventListener('visibilitychange', seen)
    return () => document.removeEventListener('visibilitychange', seen)
  }, [loop])

  const part: Part | undefined = parts[at]
  const line = useRef<HTMLDivElement>(null)
  const nextAt = useRef(0)

  /** Books the part to play from the first bar that leaves time to read what's coming. */
  const cue = (p: Part, looks: number) => {
    const from = Math.max(1, Math.ceil((loop.slot() + (p.twist === 'plain' ? READ.plain : READ.twist)) / BAR))
    live.current = { ...live.current, cur: p, from, to: from + looks }
    setPhase('count')
  }
  const looksFor = (p: Part) => (p.twist === 'once' ? 1 : 2)
  const openPart = (list: Part[], i: number) => {
    live.current = { ...live.current, locked: list.slice(0, i), found: [] }
    setAt(i); setFound([]); setOut([])
    cue(list[i], looksFor(list[i]))
  }
  const openSong = (n: number) => {
    const list = makeSong(n)
    setSong(n); setParts(list); setSlips(0); setAgain(true)
    openPart(list, 0)
  }
  const start = (s: Start) => {
    sfx.pick()
    loop.start()
    setHearts(HEARTS); setScore(0); setJoined(0); setBegun(songAt(s))
    openSong(songAt(s))
  }

  const tick = () => {
    const pos = Math.max(0, loop.slot()), bar = Math.floor(pos / BAR), c = Math.floor((pos % BAR) / 2)
    if (line.current) line.current.style.transform = `translateX(${(((pos % BAR) / BAR) * COLS - 0.6) * 100}%)`
    if (c !== col) setCol(c)
    const { from, to } = live.current
    if (phase === 'count' && bar >= from) { setLook(0); setPhase('show') }
    if (phase === 'show') { if (bar >= to) { setPhase('recall'); sfx.patternHush() } else if (bar - from !== look) setLook(bar - from) }
    if (phase === 'lock' && pos >= nextAt.current) {
      if (at + 1 < parts.length) openPart(parts, at + 1)
      else {
        setPhase('song'); blast(0.6); react('party'); sfx.tada()
        if (!slips) setHearts(h => Math.min(HEARTS, h + 1))
      }
    }
  }
  const tickRef = useRef(tick)
  useEffect(() => { tickRef.current = tick })
  const running = phase !== 'ready'
  useEffect(() => {
    if (!running) return
    let id = requestAnimationFrame(function go() { tickRef.current(); id = requestAnimationFrame(go) })
    return () => cancelAnimationFrame(id)
  }, [running])

  const tap = (x: number) => {
    if (phase !== 'recall' || !part || found.includes(x) || out.includes(x)) return
    loop.wake()
    const l = VOICES[part.voice].lines[rowOf(x)]
    if (!part.answer.includes(x)) {
      sfx.bonk(); buzz(40); react('oops')
      setOut([...out, x]); setSlips(n => n + 1); setHearts(hearts - 1)
      if (hearts <= 1) { setPhase('over'); live.current = { ...live.current, cur: null }; sfx.womp() }
      return
    }
    buzz(8); loop.play(noteOf(l))
    const got = [...found, x]
    setFound(got); setScore(n => n + 1)
    live.current = { ...live.current, found: got }
    if (got.length < part.answer.length) return
    live.current = { ...live.current, locked: parts.slice(0, at + 1), cur: null }
    nextAt.current = loop.slot() + ENJOY
    setJoined(n => n + 1); setPhase('lock'); sfx.found(); react(part.answer.length >= 7 ? 'impressed' : 'cheer')
  }
  const listenAgain = () => { if (phase !== 'recall' || !part || !again) return; setAgain(false); cue(part, 1) }

  const how = part ? VOICES[part.voice] : null
  const twist = part && part.twist !== 'plain' ? TWISTS[part.twist] : null
  const msg = phase === 'count' ? (twist ? twist.rule : `${how?.name} next. Watch and listen.`)
    : phase === 'show' ? (part?.twist === 'ears' ? 'Listen! The beat tells you when, the note tells you which line.' : part?.twist === 'grump' ? 'Remember the friendly pads. Skip the grump.' : 'Remember where they light.')
    : phase === 'recall' && part ? (out.length && !found.length ? 'Not that one. Try another.' : part.twist === 'back' ? `Backwards, in any order: ${found.length} of ${part.answer.length}.` : `Tap them back in any order: ${found.length} of ${part.answer.length}.`)
    : phase === 'lock' && part ? TRICK_LINE[part.trick]
    : phase === 'song' ? (slips ? 'The whole band is in!' : `A perfect song${hearts < HEARTS ? ', and a heart back' : ''}!`)
    : 'The song goes on without that part. The dashed pads are the ones you missed.'

  if (phase === 'ready') return (
    <Ready go="Start the band" onGo={start}
      note={{ 'Warm-up': 'From the first song: 4 pads a part.', Normal: 'Straight to 5 and 6 pads, with a twist.', Tough: 'Up to 8 pads, and every twist there is.' }}
      steps={[
        [<Dots key="a" n={3} lit={[0, 4, 8]} />, 'Watch a part play', 'Pads light up as the beat goes past.'],
        [<Icon key="b" name="pads" size={30} className="text-sun" />, 'Tap it back, any order', 'Three wrong pads end the run.'],
        [<Pal key="c" to="/chime" tone="pink" mood="found" size={46} />, 'Your part joins the song', 'Then the next one plays on top. Fill the stage!'],
      ]} />
  )
  if (!part || !how) return null
  const over = phase === 'over'
  return (
    <div onPointerDown={() => loop.wake()}>
      <Hud hearts={hearts} items={[['Song', song + 1], ['Parts', joined], ['Pads', score]]} />
      <Stage parts={parts} at={at} phase={phase} col={col} reduce={reduce} />
      <div className="relative rounded-b-3xl p-2 pt-3" style={{ background: '#2a1f5c', boxShadow: '0 5px 0 #1a1240' }}>
        <Board part={part} phase={phase} look={look} col={col} found={found} out={out} line={line} reduce={reduce} onTap={tap} parts={parts}
          onHear={r => { loop.wake(); loop.play(noteOf(how.lines[r])) }} />
        <AnimatePresence>
          {phase === 'count' && (
            <motion.div key={`${song}:${at}`} initial={{ opacity: 0, scale: 0.7, rotate: -4 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} exit={{ opacity: 0, scale: 1.15 }} transition={{ type: 'spring', stiffness: 480, damping: 22 }}
              className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className="rounded-3xl px-5 py-3 text-center text-deep" style={{ background: twist ? PALETTE.orange[0] : PALETTE.sun[0], boxShadow: `0 5px 0 ${twist ? PALETTE.orange[1] : PALETTE.sun[1]}` }}>
                <div className="font-display text-2xl font-bold">{twist ? twist.name : how.name}</div>
                <div className="text-sm font-extrabold">{twist ? `${how.name}: ${part.answer.length} pads` : `${part.answer.length} pads`}</div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <Coach pi={pi}>{msg}</Coach>
      {phase === 'recall' && <Btn tone="white" depth={4} className="mt-3 w-full text-base" disabled={!again} onClick={listenAgain}>{again ? 'Hear it once more (one a song)' : 'No more replays this song'}</Btn>}
      {phase === 'song' && <Btn tone="violet" className="mt-3 w-full" silent onClick={() => { sfx.pick(); loop.wake(); live.current = { ...live.current, locked: [] }; openSong(song + 1) }}>Next song</Btn>}
      <Over show={over} big={joined} unit={joined === 1 ? 'part in the song' : 'parts recorded'} onAgain={() => { loop.stop(); setPhase('ready') }}
        line={song > begun ? `You finished ${song - begun} ${song - begun === 1 ? 'song' : 'songs'} and ${score} pads.` : `You got ${score} pads back. ${TRICK_LINE[part.trick]}`} />
    </div>
  )
}

// ------------------------------------------------------------ the stage

/** The band. Whoever is still to come is a shadow; the one being learned stands in the light; everyone else hops on their own notes. */
function Stage({ parts, at, phase, col, reduce }: { parts: Part[]; at: number; phase: Phase; col: number; reduce: boolean }) {
  const done = phase === 'lock' || phase === 'song', size = parts.length > 4 ? 52 : 58
  return (
    <div className="relative mt-3 overflow-hidden rounded-t-3xl px-1 pt-3" style={{ background: 'linear-gradient(#1a1240,#4a2fc4)' }}>
      <svg aria-hidden className="absolute inset-0 h-full w-full" viewBox="0 0 360 120" preserveAspectRatio="none">
        {[60, 180, 300].map((x, i) => (
          <g key={x} transform={`translate(${x} -6)`}><path className="pt-beam" style={{ animationDelay: `${-i * 1.7}s` }} d="M0 0L-38 130H38z" fill={['#ff8fb8', '#ffc83d', '#6fd3ff'][i]} opacity={phase === 'song' ? 0.42 : done ? 0.32 : 0.16} /></g>
        ))}
      </svg>
      <div className="relative flex items-end justify-around">
        {parts.map((p, i) => {
          const here = i < at || (i === at && done), now = i === at && !done
          const hit = here && p.answer.some(x => colOf(x) === col)
          return (
            <div key={`${p.voice}`} className="flex flex-col items-center">
              <motion.div initial={false}
                animate={reduce ? { opacity: here || now ? 1 : 0.35 } : { y: hit ? -9 : 0, scaleY: hit ? 1.05 : here ? 0.97 : 1, opacity: here || now ? 1 : 0.35 }}
                transition={{ type: 'spring', stiffness: 700, damping: 16 }} style={{ filter: here ? 'none' : now ? 'brightness(.55)' : 'brightness(0)', transformOrigin: '50% 100%' }}>
                <motion.div key={here ? 'in' : 'out'} initial={here && !reduce ? { y: -90, rotate: -20 } : false} animate={{ y: 0, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}>
                  <Pal to={`/${VOICES[p.voice].id}-player`} tone={STAGE_TONES[p.voice]} size={size} mood={phase === 'over' && i === at ? 'fall' : hit ? 'found' : now ? 'look' : 'awake'} />
                </motion.div>
              </motion.div>
              <div className="mt-1 mb-2 rounded-lg px-1.5 py-1" style={{ background: '#1a1240cc' }}>
                <MiniPart part={p} on={here} col={col} />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** A part's pattern, tiny, under its player: what you have built so far. */
function MiniPart({ part, on, col }: { part: Part; on: boolean; col: number }) {
  return (
    <svg aria-hidden width={48} height={part.rows * 6} viewBox={`0 0 ${COLS * 6} ${part.rows * 6}`} className="block">
      {Array.from({ length: COLS * part.rows }, (_, x) => {
        const lit = on && part.answer.includes(x)
        return <rect key={x} x={colOf(x) * 6 + 0.7} y={rowOf(x) * 6 + 0.7} width={4.6} height={4.6} rx={1.4} fill={lit ? (colOf(x) === col ? '#fff' : PALETTE[toneFor(part.voice, rowOf(x))][0]) : '#ffffff1f'} />
      })}
    </svg>
  )
}

// ------------------------------------------------------------ the board

function Board({ part, parts, phase, look, col, found, out, line, reduce, onTap, onHear }: {
  part: Part; parts: Part[]; phase: Phase; look: number; col: number; found: number[]; out: number[]
  line: RefObject<HTMLDivElement | null>; reduce: boolean; onTap: (x: number) => void; onHear: (row: number) => void
}) {
  const ears = part.twist === 'ears', party = phase === 'song', active = phase === 'recall'
  return (
    <div className="flex gap-1">
      {ears && (
        <div className="grid shrink-0" style={{ gridTemplateRows: `repeat(${part.rows}, 1fr)`, width: 30 }}>
          {Array.from({ length: part.rows }, (_, r) => (
            <button key={r} type="button" aria-label={`Hear line ${r + 1}`} onClick={() => onHear(r)} className="grid place-items-center" style={{ color: PALETTE[toneFor(part.voice, r)][0] }}><Icon name="volume" size={20} /></button>
          ))}
        </div>
      )}
      <div className="relative min-w-0 flex-1" role="group" aria-label={`${VOICES[part.voice].name}: ${part.rows} lines of ${COLS} beats`}>
        {/* The beat, sweeping left to right. */}
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
          <div ref={line} className="absolute inset-y-0 left-0" style={{ width: `${100 / COLS}%`, borderRight: '3px solid #ffffff8c', background: 'linear-gradient(90deg,#ffffff00,#ffffff33)' }} />
        </div>
        <div className="relative grid" style={{ gridTemplateColumns: `repeat(${COLS}, 1fr)` }}>
          {Array.from({ length: part.rows * COLS }, (_, x) => {
            const r = rowOf(x), c = colOf(x), [face, side] = PALETTE[toneFor(part.voice, r)]
            const showing = phase === 'show' && !ears && (look > 0 || c <= col)
            const grump = part.grumps.includes(x) && (showing || phase === 'lock' || phase === 'over')
            const mine = found.includes(x), lit = showing && part.shown.includes(x), missed = phase === 'over' && part.answer.includes(x) && !mine, bad = out.includes(x)
            // Between songs the whole board dances: a wave of light runs through it on the beat.
            const wave = party && (c + r + col) % 4 === 0
            const on = mine || lit || wave, sing = (on || grump) && c === col && phase !== 'over'
            const key = lit ? 'lit' : mine ? 'mine' : bad ? 'bad' : 'off'
            return (
              <div key={x} className="p-[5%]" style={{ aspectRatio: '1' }}>
                <motion.button type="button" disabled={!active} tabIndex={active ? 0 : -1} onClick={() => onTap(x)} aria-label={`Line ${r + 1}, beat ${c + 1}${mine ? ', found' : bad ? ', not in it' : ''}`}
                  className="relative block h-full w-full rounded-[26%] disabled:cursor-default" initial={false}
                  animate={reduce ? { opacity: on || grump || missed || bad ? 1 : 0.3 }
                    : bad ? { x: [0, -4, 4, -2, 0], opacity: 0.75, scale: 0.86 }
                    : { x: 0, opacity: on || grump || missed ? 1 : active ? 0.38 : 0.26, scale: sing ? 1.16 : on || grump ? 1 : 0.9, y: sing ? -3 : 0 }}
                  whileTap={active && !reduce ? { scale: 0.82 } : undefined}
                  transition={bad ? { duration: 0.3 } : { type: 'spring', stiffness: 700, damping: 18 }}
                  style={{ background: bad ? '#5b4a94' : grump ? '#8a7fb5' : face, boxShadow: on ? `0 3px 0 ${side}, 0 0 ${sing ? 24 : 12}px ${face}` : grump ? '0 3px 0 #5b4a94' : bad ? 'none' : `0 3px 0 ${side}` }}>
                  {/* Beats 1 and 5 carry a dot, so the eye has somewhere to hold on to. */}
                  {key === 'off' && !grump && !missed && !wave && c % 4 === 0 && <span aria-hidden className="absolute left-1/2 top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" />}
                  {(on || grump) && <PadFace open={sing} grump={grump} blink={(x * 7) % 5} />}
                  {bad && <svg aria-hidden viewBox="0 0 24 24" className="absolute inset-0 h-full w-full"><path d="M8 8l8 8M16 8l-8 8" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" /></svg>}
                  {missed && <span aria-hidden className="absolute inset-[6%] rounded-[24%] border-[2.5px] border-dashed border-white" />}
                </motion.button>
              </div>
            )
          })}
        </div>
      </div>
      {party && <span className="sr-only">{parts.length} parts playing</span>}
    </div>
  )
}

/** A pad that is awake has a face: it blinks, and sings when the beat reaches it. */
export function PadFace({ open, grump = false, blink = 0 }: { open: boolean; grump?: boolean; blink?: number }) {
  const ink = '#2a1f5c'
  return (
    <svg aria-hidden viewBox="0 0 40 40" className="absolute inset-0 h-full w-full">
      <g className="pt-blink" style={{ animationDelay: `${-blink * 0.8}s` }}><circle cx="13" cy="17" r="3.2" fill={ink} /><circle cx="27" cy="17" r="3.2" fill={ink} /></g>
      {grump ? <path d="M8 10l8 4M32 10l-8 4M14 29q6-6 12 0" stroke={ink} strokeWidth="2.8" strokeLinecap="round" fill="none" />
        : open ? <ellipse cx="20" cy="27" rx="4.6" ry="5.4" fill={ink} /> : <path d="M14 25q6 5.500 12 0" stroke={ink} strokeWidth="2.8" strokeLinecap="round" fill="none" />}
    </svg>
  )
}

function Dots({ n, lit }: { n: number; lit: number[] }) {
  return <svg width={42} height={42} viewBox={`0 0 ${n * 10} ${n * 10}`}>{Array.from({ length: n * n }, (_, i) => <rect key={i} x={(i % n) * 10 + 1} y={Math.floor(i / n) * 10 + 1} width={8} height={8} rx={2.4} fill={lit.includes(i) ? ['#ff8fb8', '#ffc83d', '#6fd3ff'][Math.floor(i / n)] : '#ffffff26'} />)}</svg>
}
