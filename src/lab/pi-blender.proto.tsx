import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ALL_PUZZLES } from '../components/games'
import { useShow } from '../components/show/stage'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { GROUPS, WHY } from '../lib/home'
import { deal, heapOf, isCold, isEmpty, LEVEL, piMove, taken, type Heaps } from '../lib/nim'
import { sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { castPainter, loadModels } from '../components/buddies/painter'
import type { Feel } from '../components/buddies/body'
import { GuideShow } from './blender/piShow'
import { StageShow, STORY, type Who } from './blender/stageShow'
import { DuelShow } from './blender/duelShow'
import castUrl from './blender/cast.bin?url'
import piUrl from './blender/pi.bin?url'

/** Step C7 of docs/characters: Pi in a cosy hood, who shows you round and gets up to things. */
const MOODS: { title: string; list: { v: Feel; label: string }[] }[] = [
  { title: 'Mischief', list: [{ v: 'cheeky', label: 'Cheeky' }, { v: 'plot', label: 'Plotting' }, { v: 'giggle', label: 'Giggle' }, { v: 'tease', label: 'Teasing' }] },
  { title: 'Joy', list: [{ v: 'happy', label: 'Happy' }, { v: 'party', label: 'Party' }, { v: 'star', label: 'Amazed' }, { v: 'love', label: 'Love' }, { v: 'aha', label: 'Aha!' }, { v: 'proud', label: 'Proud' }, { v: 'hello', label: 'Hello' }] },
  { title: 'Trouble', list: [{ v: 'shock', label: 'Shocked' }, { v: 'oops', label: 'Oops' }, { v: 'cross', label: 'Fed up' }, { v: 'sulk', label: 'Sulky' }, { v: 'sad', label: 'Sad' }, { v: 'dizzy', label: 'Dizzy' }, { v: 'fume', label: 'Tantrum' }, { v: 'gloat', label: 'Gloating' }] },
  { title: 'Quiet', list: [{ v: 'wait', label: 'Waiting' }, { v: 'think', label: 'Thinking' }, { v: 'shy', label: 'Shy' }, { v: 'sleep', label: 'Sleepy' }] },
]
const ALL = MOODS.flatMap(m => m.list)
/** What Pi says on landing, and while it's being cheeky there. */
const HERE = ['Plan Ahead! Think first, then move.', 'Shh, Detective Island. Every clue counts here, so no guessing!', 'My own island! Come and beat me here. If you can.', 'Listen… this is where we watch and play it back.', 'Shapes and numbers! Drag them, fold them, add them up.', 'Word Island! The same fair puzzles, only with letters.']
const TRICKS = ['This block? What block? I see no block.', 'Let me have a closer look at… oh! It’s YOU!', 'All hail King Pi! Best crown on the island.', 'DING DONG! Ooh… now everything is wobbly.', 'Look, no hands! Don’t blink… whoops.', 'You can’t see me. …Can you still see me?']
/** Keep poking Pi and it stops being so patient. */
const POKES: { feel: Feel; line: string }[] = [{ feel: 'giggle', line: 'Hehe, that tickles!' }, { feel: 'tease', line: 'Missed me! Bleh!' }, { feel: 'sulk', line: 'Hmph. I’m not talking to you.' }, { feel: 'cheeky', line: '…Okay, that was a bit funny.' }, { feel: 'dizzy', line: 'Wooaah, stop spinning me!' }]
const WAITING: { feel: Feel; line: string }[] = [{ feel: 'plot', line: 'I have an idea. A very good, very bad idea.' }, { feel: 'think', line: 'Shall we try the next island?' }, { feel: 'cheeky', line: 'I know which game you’ll like. Not telling.' }]
const nameOf = (m: string) => ALL_PUZZLES.find(g => g.mode === m)?.title ?? m

export default function PiBlender() {
  const [ready, setReady] = useState<boolean | string>(false)
  useEffect(() => { Promise.all([loadModels(castUrl), loadModels(piUrl)]).then(() => setReady(castPainter() ? true : 'this browser has no WebGL 2'), (e: Error) => setReady(e.message)) }, [])
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Pi and Ip" sub="Pi is on your side. Ip is its naughty twin. Now they act with their whole body." back="/lab" />
      {ready !== true ? <p className="font-semibold text-muted" role="status">{ready ? `Pi can't be shown (${ready}).` : 'Fetching Pi…'}</p> : (
        <div className="space-y-4">
          <Stage />
          <h2 className="pt-2 font-display text-xl font-bold">In a game against Ip</h2>
          <Duel />
          <h2 className="pt-2 font-display text-xl font-bold">Everywhere else, it's Pi</h2>
          <Guide />
        </div>
      )}
    </div>
  )
}

/** Pi flies from island to island, one for each kind of game on Home, and can't leave anything alone. */
function Guide() {
  const [show] = useState(() => new GuideShow()), ref = useRef(show), cv = useShow(ref), dark = useTheme() === 'dark', calm = !!useReducedMotion()
  const [place, setPlace] = useState(0), [line, setLine] = useState("Hi, I'm Pi! Come on, I'll show you round."), pokes = useRef(0), idle = useRef(0), quiet = useRef(0), next = useRef(0)
  useEffect(() => { show.dark = dark; show.pi.calm = calm }, [show, dark, calm])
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

type Lines = { ip: string; pi: string }
const pick = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)]
const HI: Lines = { ip: 'Hehehe. Nobody takes the last sweet but ME.', pi: 'Oh no, it’s Ip! Don’t worry, I’m with you.' }
/** After your move, by whether Ip is really in trouble; then after Ip's own, by whether you are. */
const SAY: Record<'goodMove' | 'slip' | 'ipGood' | 'ipSlip' | 'won' | 'lost', readonly Lines[]> = {
  goodMove: [{ ip: 'Wait. What? No no no…', pi: 'Ooh, Ip didn’t like that!' }, { ip: 'You weren’t meant to see that!', pi: 'Look at its ears! It’s worried.' }],
  slip: [{ ip: 'Hehe. Thank you very much.', pi: 'Hmm… keep your eyes open.' }, { ip: 'Just as I planned!', pi: 'It’s grinning. I don’t like that.' }],
  ipGood: [{ ip: 'Bleh! Beat that!', pi: 'Eek. That was a good one.' }, { ip: 'I’m so clever it hurts.', pi: 'Don’t give up yet!' }],
  ipSlip: [{ ip: 'Totally on purpose.', pi: 'Ip made a mistake! Can you see it?' }, { ip: 'What are you smiling at?', pi: 'There’s a chance here!' }],
  won: [{ ip: 'I LET you win! …I’ll be back!', pi: 'You beat Ip! You really did it!' }, { ip: 'No fair! No fair! NO FAIR!', pi: 'Bye bye, Ip! That was brilliant!' }],
  lost: [{ ip: 'ALL HAIL IP! Hahaha!', pi: 'So close. We’ll get it next time.' }],
}

/** A real game of Nim against the twin, with Pi cheering you on. */
function Duel() {
  const [show] = useState(() => new DuelShow()), ref = useRef(show), cv = useShow(ref), dark = useTheme() === 'dark', calm = !!useReducedMotion()
  const [heaps, setHeaps] = useState<Heaps>(() => deal('Easy', false)), [grab, setGrab] = useState<readonly [number, number]>([-1, 0]), [turn, setTurn] = useState<'you' | 'ip' | 'won' | 'lost'>('you'), [said, setSaid] = useState<Lines>(HI), timer = useRef(0)
  useEffect(() => { show.dark = dark; show.pi.calm = calm }, [show, dark, calm])
  const first = useRef(heaps)
  useEffect(() => { show.deal(first.current); return () => clearTimeout(timer.current) }, [show])
  const start = () => { clearTimeout(timer.current); const h = deal('Easy', false); setHeaps(h); setGrab([-1, 0]); setTurn('you'); setSaid(HI); show.deal(h); sfx.swish() }
  const lift = (h: number) => { if (turn !== 'you' || !heaps[h]) return; const n = grab[0] === h ? (grab[1] % heaps[h]) + 1 : 1; setGrab([h, n]); show.lift(h, n); sfx.tap() }
  const finish = (won: boolean) => { setTurn(won ? 'won' : 'lost'); setSaid(pick(SAY[won ? 'won' : 'lost'])); if (won) { sfx.gulp(); timer.current = window.setTimeout(() => sfx.win(), 2000) } else sfx.piWins() }
  const take = () => {
    const [h, n] = grab
    if (turn !== 'you' || h < 0) return
    const next = heaps.map((v, i) => (i === h ? v - n : v)); show.take(heaps, next, true); sfx.take(n); setHeaps(next); setGrab([-1, 0])
    if (isEmpty(next)) { finish(true); return }
    if (isCold(next)) sfx.gulp()
    setTurn('ip'); setSaid(pick(isCold(next) ? SAY.goodMove : SAY.slip))
    timer.current = window.setTimeout(() => {
      const after = piMove(next, LEVEL.Easy.slip)!; show.lift(heapOf(next, after), taken(next, after))
      timer.current = window.setTimeout(() => { show.take(next, after, false); sfx.take(taken(next, after)); setHeaps(after); if (isEmpty(after)) { finish(false); return } setTurn('you'); setSaid(pick(isCold(after) ? SAY.ipGood : SAY.ipSlip)) }, 550)
    }, 1500)
  }
  /** Straight to an ending, to see it without playing. */
  const skip = (won: boolean) => { clearTimeout(timer.current); const h: Heaps = [0, 1, 0]; setHeaps([0, 0, 0]); setGrab([-1, 0]); show.deal(h); show.take(h, [0, 0, 0], won); finish(won) }
  const over = turn === 'won' || turn === 'lost'
  return (
    <Card className="!p-0 overflow-hidden">
      <div className="relative">
        <canvas ref={cv} role="img" aria-label="Ip, the naughty twin, across a table with heaps of sweets, and Pi floating beside you" className="block aspect-square w-full" />
        {!over && heaps.map((n, h) => { const a = show.heapAt(h, 1); return n > 0 && <button key={h} type="button" aria-label={`Heap ${h + 1}, ${n} sweets${grab[0] === h ? `, taking ${grab[1]}` : ''}`} disabled={turn !== 'you'} onClick={() => lift(h)} className="absolute h-[27%] w-[21%] -translate-x-1/2 -translate-y-1/2 rounded-3xl" style={{ left: `${a.x * 100}%`, top: `${a.y * 100}%` }} /> })}
        <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-col items-end" aria-live="polite">
          <motion.p key={said.ip} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 480, damping: 24 }} className="max-w-[80%] rounded-3xl rounded-br-md bg-[#6b4596] px-4 py-2 font-display text-[16px] leading-snug font-bold text-white"><span className="sr-only">Ip: </span>{said.ip}</motion.p>
        </div>
        <div className="pointer-events-none absolute inset-x-3 bottom-3" aria-live="polite">
          <motion.p key={said.pi} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 480, damping: 24, delay: 0.25 }} className="w-fit max-w-[88%] rounded-3xl rounded-tl-md bg-white px-4 py-2 font-display text-[16px] leading-snug font-bold text-[#2a1f5c]"><span className="sr-only">Pi: </span>{said.pi}</motion.p>
        </div>
      </div>
      <div className="space-y-3 p-4 text-center">
        <p className="font-semibold text-muted">{over ? (turn === 'won' ? 'You took the last sweet!' : 'Ip took the last sweet.') : turn === 'ip' ? 'Ip is thinking…' : grab[0] < 0 ? 'Tap a heap to pick up sweets. Whoever takes the last sweet wins.' : 'Tap the heap again to pick up one more.'}</p>
        {over ? <Btn tone="sun" className="w-full" onClick={start}>{turn === 'won' ? 'Ip wants another go!' : 'Try again'}</Btn> : <Btn tone="sun" className="w-full" disabled={turn !== 'you' || grab[0] < 0} onClick={take}>{grab[0] < 0 ? 'Take' : `Take ${grab[1]}`}</Btn>}
        <div className="flex items-center justify-center gap-2 text-sm font-semibold text-muted">Just show me: <Btn tone="white" depth={3} className="!px-3 !py-1.5 text-sm" onClick={() => skip(true)}>You win</Btn><Btn tone="white" depth={3} className="!px-3 !py-1.5 text-sm" onClick={() => skip(false)}>Ip wins</Btn></div>
      </div>
    </Card>
  )
}

/** The stage: every feeling played with the whole body, by either twin or both, and a short play. */
function Stage() {
  const [show] = useState(() => new StageShow()), ref = useRef(show), cv = useShow(ref), dark = useTheme() === 'dark', calm = !!useReducedMotion(), from = useRef<{ x: number; turn: number } | null>(null)
  const [who, setWho] = useState<Who>('pi'), [feel, setFeel] = useState<Feel>('happy'), [mode, setMode] = useState<'one' | 'play' | 'tour'>('one'), [story, setStory] = useState(0)
  useEffect(() => { show.dark = dark; show.pi.calm = calm; show.who = who }, [show, dark, calm, who])
  useEffect(() => { show.act('happy'); show.onEnd = () => setMode('one') }, [show])
  useEffect(() => { if (mode !== 'play') return; const t = window.setInterval(() => setStory(STORY.filter(q => q[0] <= show.clock).length - 1), 200); return () => clearInterval(t) }, [mode, show])
  // One feeling after another, each for as long as it takes to see it through.
  useEffect(() => { if (mode !== 'tour') return; const t = window.setTimeout(() => { const at = ALL.findIndex(f => f.v === feel); const next = ALL[(at + 1) % ALL.length].v; setFeel(next); show.act(next) }, 4600); return () => clearTimeout(t) }, [mode, feel, show])
  const act = (f: Feel) => { setMode('one'); setFeel(f); show.act(f) }
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    show.at = [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2]
    if (from.current) show.orbit = from.current.turn - ((e.clientX - from.current.x) / r.width) * 5
  }
  const stop = () => { from.current = null }
  return (
    <Card className="!p-0 overflow-clip">
      <div className="sticky top-0 z-10">
        <canvas ref={cv} role="img" aria-label={mode === 'play' ? 'Pi and Ip in a short play' : `${who === 'both' ? 'Pi and Ip' : who === 'ip' ? 'Ip' : 'Pi'}, ${ALL.find(f => f.v === feel)!.label.toLowerCase()}`} className="block aspect-square w-full cursor-grab sm:aspect-[4/3]" style={{ touchAction: 'pan-y' }}
          onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, turn: show.orbit } }} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onPointerLeave={() => { show.at = null }} />
        {mode === 'play' && <p aria-live="polite" className="pointer-events-none absolute inset-x-3 bottom-3 mx-auto w-fit rounded-3xl bg-white px-4 py-2 text-center font-display text-[16px] font-bold text-[#2a1f5c]">{STORY[Math.max(0, story)][1]}</p>}
      </div>
      <div className="space-y-3 p-4">
        <div className="grid grid-cols-2 gap-2">
          <Btn tone="sun" className="!px-2" onClick={() => { setStory(0); setMode('play'); show.play() }}>▶ The play</Btn>
          <Btn tone={mode === 'tour' ? 'mint' : 'white'} className="!px-2" aria-pressed={mode === 'tour'} onClick={() => setMode(m => (m === 'tour' ? 'one' : 'tour'))}>{mode === 'tour' ? 'Stop' : 'All feelings'}</Btn>
        </div>
        <div className="flex justify-center"><Segmented value={who} onChange={setWho} options={[{ v: 'pi', label: 'Pi' }, { v: 'ip', label: 'Ip' }, { v: 'both', label: 'Both' }]} /></div>
        {MOODS.map(m => (
          <div key={m.title} role="group" aria-label={m.title}>
            <h3 className="mb-1.5 font-display text-sm font-bold text-muted">{m.title}</h3>
            <div className="grid grid-cols-4 gap-2">
              {m.list.map(f => <Btn key={f.v} tone={mode !== 'play' && feel === f.v ? 'sun' : 'white'} depth={4} aria-pressed={mode !== 'play' && feel === f.v} className="!px-1 !py-2 text-sm" onClick={() => act(f.v)}>{f.label}</Btn>)}
            </div>
          </div>
        ))}
        <p className="text-center text-sm font-semibold text-muted">Drag the picture to walk round them.</p>
      </div>
    </Card>
  )
}
