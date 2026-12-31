import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import Mascot, { type Mood } from '../components/Mascot'
import { ALL_PUZZLES } from '../components/games'
import { useShow } from '../components/show/stage'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { GROUPS, WHY } from '../lib/home'
import { useTheme } from '../lib/theme'
import { castPainter, loadCast } from './blender/paint'
import type { Eyes, Feel } from './blender/piBody'
import { GuideShow, PiShow } from './blender/piShow'
import piUrl from './blender/pi.bin?url'

/** Step C7 of docs/characters: Pi in a cosy hood, who shows you round and gets up to things. */
const MOODS: { title: string; list: { v: Feel; label: string; now: Mood }[] }[] = [
  { title: 'Mischief', list: [{ v: 'cheeky', label: 'Cheeky', now: 'smug' }, { v: 'plot', label: 'Plotting', now: 'focus' }, { v: 'giggle', label: 'Giggle', now: 'giggle' }, { v: 'tease', label: 'Teasing', now: 'greet' }] },
  { title: 'Joy', list: [{ v: 'happy', label: 'Happy', now: 'correct' }, { v: 'party', label: 'Party', now: 'party' }, { v: 'star', label: 'Amazed', now: 'starstruck' }, { v: 'love', label: 'Love', now: 'encourage' }, { v: 'aha', label: 'Aha!', now: 'aha' }, { v: 'proud', label: 'Proud', now: 'proud' }, { v: 'hello', label: 'Hello', now: 'greet' }] },
  { title: 'Trouble', list: [{ v: 'shock', label: 'Shocked', now: 'impressed' }, { v: 'oops', label: 'Oops', now: 'oops' }, { v: 'sulk', label: 'Sulky', now: 'worried' }, { v: 'sad', label: 'Sad', now: 'deflated' }, { v: 'dizzy', label: 'Dizzy', now: 'dizzy' }] },
  { title: 'Quiet', list: [{ v: 'wait', label: 'Waiting', now: 'idle' }, { v: 'think', label: 'Thinking', now: 'think' }, { v: 'shy', label: 'Shy', now: 'nervous' }, { v: 'sleep', label: 'Sleepy', now: 'sleepy' }] },
]
/** What Pi says on landing, and while it's being cheeky there. */
const HERE = ['Plan Ahead! Think first, then move.', 'Shh, Detective Island. Every clue counts here, so no guessing!', 'My own island! Come and beat me here. If you can.', 'Listen… this is where we watch and play it back.', 'Shapes and numbers! Drag them, fold them, add them up.', 'Word Island! The same fair puzzles, only with letters.']
const TRICKS = ['This block? What block? I see no block.', 'Let me have a closer look at… oh! It’s YOU!', 'All hail King Pi! Best crown on the island.', 'DING DONG! Ooh… now everything is wobbly.', 'Look, no hands! Don’t blink… whoops.', 'You can’t see me. …Can you still see me?']
/** Keep poking Pi and it stops being so patient. */
const POKES: { feel: Feel; line: string }[] = [{ feel: 'giggle', line: 'Hehe, that tickles!' }, { feel: 'tease', line: 'Missed me! Bleh!' }, { feel: 'sulk', line: 'Hmph. I’m not talking to you.' }, { feel: 'cheeky', line: '…Okay, that was a bit funny.' }, { feel: 'dizzy', line: 'Wooaah, stop spinning me!' }]
const WAITING: { feel: Feel; line: string }[] = [{ feel: 'plot', line: 'I have an idea. A very good, very bad idea.' }, { feel: 'think', line: 'Shall we try the next island?' }, { feel: 'cheeky', line: 'I know which game you’ll like. Not telling.' }]
const nameOf = (m: string) => ALL_PUZZLES.find(g => g.mode === m)?.title ?? m

export default function PiBlender() {
  const [ready, setReady] = useState<boolean | string>(false), [eyes, setEyes] = useState<Eyes>('dark')
  useEffect(() => { Promise.all([loadCast(), loadCast(piUrl)]).then(() => setReady(castPainter() ? true : 'this browser has no WebGL 2'), (e: Error) => setReady(e.message)) }, [])
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Cheeky Pi" sub="Let Pi show you round. Poke it, too." back="/lab" />
      {ready !== true ? <p className="font-semibold text-muted" role="status">{ready ? `Pi can't be shown (${ready}).` : 'Fetching Pi…'}</p> : (
        <div className="space-y-4">
          <Segmented value={eyes} onChange={setEyes} options={[{ v: 'dark', label: 'Dark eyes' }, { v: 'white', label: "Today's white eyes" }]} />
          <Guide eyes={eyes} />
          <Acting eyes={eyes} />
        </div>
      )}
    </div>
  )
}

/** Pi flies from island to island, one for each kind of game on Home, and can't leave anything alone. */
function Guide({ eyes }: { eyes: Eyes }) {
  const [show] = useState(() => new GuideShow()), ref = useRef(show), cv = useShow(ref), dark = useTheme() === 'dark', calm = !!useReducedMotion()
  const [place, setPlace] = useState(0), [line, setLine] = useState("Hi, I'm Pi! Come on, I'll show you round."), pokes = useRef(0), idle = useRef(0), quiet = useRef(0), next = useRef(0)
  useEffect(() => { show.dark = dark; show.pi.calm = calm; show.pi.eyes = eyes }, [show, dark, calm, eyes])
  useEffect(() => { show.say('hello'); show.onTrick = i => setLine(TRICKS[i]) }, [show])
  // Left alone for a while Pi says something, and after that has a nap.
  const rest = useCallback(() => {
    clearTimeout(quiet.current)
    quiet.current = window.setTimeout(() => { const w = WAITING[idle.current++ % WAITING.length]; setLine(w.line); show.say(w.feel); quiet.current = window.setTimeout(() => { setLine('Zzz… wake me when you’re ready.'); show.say('sleep') }, 14000) }, 12000)
  }, [show])
  useEffect(() => { rest(); return () => { clearTimeout(quiet.current); clearTimeout(next.current) } }, [rest])
  const act = (feel: Feel, text: string) => { rest(); clearTimeout(next.current); show.say(feel); setLine(text) }
  const go = (i: number) => {
    act('point', HERE[i]); setPlace(i); if (i !== place) { pokes.current = 0; show.fly(i) }
    // Once it has said its bit, Pi spots something to play with.
    if (!calm) next.current = window.setTimeout(() => show.cheek(), 4200)
  }
  const spot = (e: PointerEvent<HTMLCanvasElement>) => { const r = e.currentTarget.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, r.width / r.height] as const }
  const tap = (e: PointerEvent<HTMLCanvasElement>) => {
    const [x, y, a] = spot(e)
    if (show.hits(x, y, a)) { const p = POKES[pokes.current++ % POKES.length]; act(p.feel, p.line) }
    else if (x > 0.82 && place < GROUPS.length - 1) go(place + 1); else if (x < 0.12 && place > 0) go(place - 1); else { rest(); clearTimeout(next.current); if (calm) act('cheeky', TRICKS[place]); else show.cheek() }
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
              className="mx-auto w-fit max-w-md origin-bottom-left rounded-3xl rounded-bl-md bg-white px-4 py-2.5 font-display text-[17px] leading-snug font-bold text-[#2a1f5c] shadow-[0_4px_0_#00000018]">{line}</motion.p>
          </AnimatePresence>
        </div>
      </div>
      <div className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <Btn tone="white" depth={4} className="!px-4 !py-2" aria-label="Island before" disabled={place === 0} onClick={() => go(place - 1)}>←</Btn>
          <h2 className="text-center font-display text-xl font-bold">{g.title}</h2>
          <Btn tone="sun" depth={4} className="!px-4 !py-2" aria-label="Next island" disabled={place === GROUPS.length - 1} onClick={() => go(place + 1)}>→</Btn>
        </div>
        <p className="text-center font-semibold text-muted">Ask Pi about a game, poke Pi, or tap the island:</p>
        <div className="flex flex-wrap justify-center gap-2">
          {g.modes.slice(0, 3).map(m => <Btn key={m} tone="lilac" depth={4} className="!px-4 !py-2 text-sm" onClick={() => act('point', WHY[m] ?? nameOf(m))}>{nameOf(m)}</Btn>)}
        </div>
      </div>
    </Card>
  )
}

/** Every feeling, with today's Pi doing its nearest one. */
function Acting({ eyes }: { eyes: Eyes }) {
  const [feel, setFeel] = useState<Feel>('cheeky'), [play, setPlay] = useState(0), all = MOODS.flatMap(m => m.list), now = all.find(f => f.v === feel)!
  const [show] = useState(() => new PiShow()), ref = useRef(show), cv = useShow(ref), dark = useTheme() === 'dark', calm = !!useReducedMotion(), from = useRef<{ x: number; yaw: number } | null>(null)
  useEffect(() => { show.dark = dark; show.pi.calm = calm; show.pi.eyes = eyes }, [show, dark, calm, eyes])
  useEffect(() => { show.pi.set(feel) }, [show, feel, play])
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    show.at = [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2]
    if (from.current) show.pi.yaw = from.current.yaw + ((e.clientX - from.current.x) / r.width) * 5
  }
  const stop = () => { from.current = null }
  return (
    <Card>
      <h2 className="font-display text-lg font-bold">Pi the actor</h2>
      <p className="font-semibold text-muted">Twenty feelings. Drag Pi to turn it round.</p>
      <div className="relative mt-3 overflow-hidden rounded-3xl">
        <canvas ref={cv} role="img" aria-label={`Pi, ${now.label.toLowerCase()}`} className="block aspect-[4/3] w-full cursor-grab" style={{ touchAction: 'pan-y' }}
          onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, yaw: show.pi.yaw } }} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onPointerLeave={() => { show.at = null }} />
        <div className="pointer-events-none absolute bottom-2 left-2 rounded-2xl bg-card px-2 pt-4 pb-1 text-center"><Mascot key={feel} mood={now.now} play={play} loop size={62} /><p className="font-display text-xs font-bold">Today</p></div>
      </div>
      {MOODS.map(m => (
        <div key={m.title} className="mt-3" role="group" aria-label={m.title}>
          <h3 className="mb-1.5 font-display text-sm font-bold text-muted">{m.title}</h3>
          <div className="grid grid-cols-4 gap-2">
            {m.list.map(f => <Btn key={f.v} tone={feel === f.v ? 'sun' : 'white'} depth={4} aria-pressed={feel === f.v} className="!px-1 !py-2 text-sm" onClick={() => { setFeel(f.v); setPlay(n => n + 1) }}>{f.label}</Btn>)}
          </div>
        </div>
      ))}
    </Card>
  )
}
