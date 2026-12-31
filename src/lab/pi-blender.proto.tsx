import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import Mascot, { type Mood } from '../components/Mascot'
import { ALL_PUZZLES } from '../components/games'
import { useShow } from '../components/show/stage'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { GROUPS, WHY } from '../lib/home'
import { useTheme } from '../lib/theme'
import { castPainter, loadCast } from './blender/paint'
import type { Feel, Kind } from './blender/piBody'
import { GuideShow, PiShow } from './blender/piShow'
import piUrl from './blender/pi.bin?url'

/** Step C7 of docs/characters: Pi as a round, smooth companion who floats beside you and shows you round. */
const KINDS: { v: Kind; label: string; note: string }[] = [
  { v: 'round', label: 'Round Pi', note: 'One soft ball with a curl on top and a fluffy tail behind.' },
  { v: 'little', label: 'Little Pi', note: 'A big round head on a tiny body, with a cape and a star.' },
  { v: 'hood', label: 'Cosy Pi', note: 'The same little body in a soft hood with round ears.' },
]
const FEELS: { v: Feel; label: string; now: Mood }[] = [
  { v: 'wait', label: 'Waiting', now: 'idle' }, { v: 'hello', label: 'Hello', now: 'greet' }, { v: 'point', label: 'Showing', now: 'explain' }, { v: 'think', label: 'Thinking', now: 'think' },
  { v: 'happy', label: 'Happy', now: 'correct' }, { v: 'oops', label: 'Oops', now: 'oops' }, { v: 'party', label: 'Party', now: 'party' }, { v: 'sleep', label: 'Sleepy', now: 'sleepy' },
]
/** What Pi says on landing: one thing about the place, and what to do there. */
const HERE = ['Plan Ahead! Think first, then move. I like the tippy blocks.', 'Shh, Detective Island. Every clue counts here, so no guessing!', 'My own island! Come and beat me here. If you can, hehe.', 'Listen… this is where we watch and play it back.', 'Shapes and numbers! Drag them, fold them, add them up.', 'Word Island! The same fair puzzles, only with letters.']
const POKES = ['Hehe, that tickles!', 'Hi hi! Where to next?', 'Boop! Got you back.'], WAITING = ['Shall we try the next island?', 'No rush. I like it here.', 'Tap a game and I’ll tell you about it.']
const nameOf = (m: string) => ALL_PUZZLES.find(g => g.mode === m)?.title ?? m

export default function PiBlender() {
  const [ready, setReady] = useState<boolean | string>(false), [kind, setKind] = useState<Kind>('little')
  useEffect(() => { Promise.all([loadCast(), loadCast(piUrl)]).then(() => setReady(castPainter() ? true : 'this browser has no WebGL 2'), (e: Error) => setReady(e.message)) }, [])
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Pi, your guide" sub="Pick a Pi, then let it show you round." back="/lab" />
      {ready !== true ? <p className="font-semibold text-muted" role="status">{ready ? `Pi can't be shown (${ready}).` : 'Fetching Pi…'}</p> : (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Version">
            {KINDS.map(k => (
              <button key={k.v} type="button" aria-pressed={kind === k.v} onClick={() => setKind(k.v)} className={`overflow-hidden rounded-3xl bg-card pb-2 font-display font-bold shadow-[0_4px_0_var(--color-side)] ${kind === k.v ? 'outline-4 outline-violet' : ''}`}>
                <Live kind={k.v} feel="hello" play={0} className="aspect-square" />{k.label}
              </button>
            ))}
          </div>
          <p className="text-center font-semibold text-muted">{KINDS.find(k => k.v === kind)!.note}</p>
          <Guide key={kind} kind={kind} />
          <CloseUp kind={kind} />
        </div>
      )}
    </div>
  )
}

/** Pi flies from island to island, one for each kind of game on Home, and talks you through them. */
function Guide({ kind }: { kind: Kind }) {
  const [show] = useState(() => new GuideShow(kind)), ref = useRef(show), cv = useShow(ref), dark = useTheme() === 'dark', calm = !!useReducedMotion()
  const [place, setPlace] = useState(0), [line, setLine] = useState("Hi, I'm Pi! Come on, I'll show you round."), count = useRef(0), quiet = useRef(0)
  useEffect(() => { show.dark = dark; show.pi.calm = calm }, [show, dark, calm])
  useEffect(() => { show.say('hello') }, [show])
  // Left alone for a while, Pi says something small, and after that has a nap.
  const rest = useCallback(() => {
    clearTimeout(quiet.current)
    quiet.current = window.setTimeout(() => { setLine(WAITING[count.current++ % WAITING.length]); show.say('think'); quiet.current = window.setTimeout(() => { setLine('Zzz… wake me when you’re ready.'); show.say('sleep') }, 14000) }, 11000)
  }, [show])
  useEffect(() => { rest(); return () => clearTimeout(quiet.current) }, [rest])
  const go = (i: number) => { rest(); setLine(HERE[i]); setPlace(i); if (i === place) show.say('point'); else show.fly(i) }
  const spot = (e: PointerEvent<HTMLCanvasElement>) => { const r = e.currentTarget.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, r.width / r.height] as const }
  const tap = (e: PointerEvent<HTMLCanvasElement>) => {
    const [x, y, a] = spot(e)
    if (show.hits(x, y, a)) { rest(); show.say('happy'); setLine(POKES[count.current++ % POKES.length]) }
    else if (x > 0.82 && place < GROUPS.length - 1) go(place + 1); else if (x < 0.12 && place > 0) go(place - 1); else go(place)
  }
  const g = GROUPS[place]
  return (
    <Card className="!p-0 overflow-hidden">
      <div className="relative">
        <canvas ref={cv} role="img" aria-label={`Pi floating beside an island: ${g.title}`} className="block aspect-[1/1] w-full cursor-pointer sm:aspect-[4/3]" onPointerUp={tap}
          onPointerMove={e => { const [x, y] = spot(e); show.at = [x * 2 - 1, 1 - y * 2] }} onPointerLeave={() => { show.at = null }} />
        <div className="pointer-events-none absolute inset-x-3 top-3" aria-live="polite">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.p key={line} initial={{ opacity: 0, scale: 0.8, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 480, damping: 26 }}
              className="mx-auto w-fit max-w-md origin-bottom-left rounded-3xl rounded-bl-md bg-white px-4 py-2.5 font-display text-[17px] leading-snug font-bold text-deep shadow-[0_4px_0_#00000018]">{line}</motion.p>
          </AnimatePresence>
        </div>
      </div>
      <div className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <Btn tone="white" depth={4} className="!px-4 !py-2" aria-label="Island before" disabled={place === 0} onClick={() => go(place - 1)}>←</Btn>
          <h2 className="text-center font-display text-xl font-bold">{g.title}</h2>
          <Btn tone="sun" depth={4} className="!px-4 !py-2" aria-label="Next island" disabled={place === GROUPS.length - 1} onClick={() => go(place + 1)}>→</Btn>
        </div>
        <p className="text-center font-semibold text-muted">Ask Pi about a game:</p>
        <div className="flex flex-wrap justify-center gap-2">
          {g.modes.slice(0, 3).map(m => <Btn key={m} tone="lilac" depth={4} className="!px-4 !py-2 text-sm" onClick={() => { rest(); show.say('point'); setLine(WHY[m] ?? nameOf(m)) }}>{nameOf(m)}</Btn>)}
        </div>
      </div>
    </Card>
  )
}

/** One Pi on its own canvas. */
function Live({ kind, feel, play, turns, className = '' }: { kind: Kind; feel: Feel; play: number; turns?: boolean; className?: string }) {
  const show = useRef<PiShow | null>(null), dark = useTheme() === 'dark', calm = !!useReducedMotion(), from = useRef<{ x: number; yaw: number } | null>(null)
  if (show.current?.pi.kind !== kind) show.current = new PiShow(kind)
  const cv = useShow(show)
  useEffect(() => { const s = show.current!; s.dark = dark; s.pi.calm = calm }, [kind, dark, calm])
  useEffect(() => { show.current!.pi.set(feel) }, [kind, feel, play])
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), s = show.current!
    s.at = [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2]
    if (from.current) s.pi.yaw = from.current.yaw + ((e.clientX - from.current.x) / r.width) * 5
  }
  const stop = () => { from.current = null }
  return <canvas ref={cv} role="img" aria-label={`${KINDS.find(k => k.v === kind)!.label}, ${FEELS.find(f => f.v === feel)!.label.toLowerCase()}`} className={`block w-full ${turns ? 'cursor-grab' : ''} ${className}`} style={{ touchAction: turns ? 'pan-y' : undefined }}
    onPointerDown={turns ? e => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, yaw: show.current!.pi.yaw } } : undefined} onPointerMove={turns ? move : undefined} onPointerUp={turns ? stop : undefined} onPointerCancel={turns ? stop : undefined} onPointerLeave={turns ? () => { show.current!.at = null } : undefined} />
}

function CloseUp({ kind }: { kind: Kind }) {
  const [feel, setFeel] = useState<Feel>('wait'), [play, setPlay] = useState(0), [side, setSide] = useState<'now' | 'new'>('new'), now = FEELS.find(f => f.v === feel)!.now
  return (
    <Card>
      <h2 className="font-display text-lg font-bold">Up close</h2>
      <p className="font-semibold text-muted">Drag Pi to see it from every side, and tap a mood.</p>
      <div className="mt-3 overflow-hidden rounded-3xl">{side === 'new' ? <Live kind={kind} feel={feel} play={play} turns className="aspect-[4/3]" /> : <div className="flex aspect-[4/3] items-center justify-center"><Mascot key={feel} mood={now} play={play} loop size={170} /></div>}</div>
      <div className="my-3"><Segmented value={side} onChange={setSide} options={[{ v: 'new', label: 'New Pi' }, { v: 'now', label: "Today's Pi" }]} /></div>
      <div className="grid grid-cols-4 gap-2" role="group" aria-label="Mood">
        {FEELS.map(f => <Btn key={f.v} tone={feel === f.v ? 'sun' : 'white'} depth={4} aria-pressed={feel === f.v} className="!px-1 !py-2 text-sm" onClick={() => { setFeel(f.v); setPlay(n => n + 1) }}>{f.label}</Btn>)}
      </div>
    </Card>
  )
}
