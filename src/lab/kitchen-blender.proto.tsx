import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import { Ticket } from '../components/KitchenPieces'
import { KitchenScene, type Tell } from '../components/kitchenScene'
import KitchenStage from '../components/KitchenStage'
import { makeCanvas, useShow } from '../components/show/stage'
import { Btn, PageTitle, Segmented } from '../components/ui'
import { busyAt, canSend, clock, generate, START, wait, type Board, type State } from '../lib/kitchen'
import { useTheme } from '../lib/theme'
import { loadModels } from '../components/buddies/painter'
import castUrl from './blender/cast.bin?url'
import { CastScene, comeClose, weigh, type Close } from './blender/scene'

/**
 * Kitchen as it is, next to the same kitchen with models made in Blender
 * (src/lab/blender). Both run the real rules and the real scene; nothing is
 * saved. The food is today's in both.
 */
type How = 'best' | 'late'
type Look = 'now' | 'blender' | 'both'

const make = (look: Look, board: Board, state: State, dark: boolean, calm: boolean) => new (look === 'now' ? KitchenScene : CastScene)({ kitchen: board, state, dark, calm, make: makeCanvas })

export default function KitchenBlender() {
  const [ready, setReady] = useState<boolean | string>(false)
  useEffect(() => { loadModels(castUrl).then(() => setReady(true), (e: Error) => setReady(e.message)) }, [])
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Kitchen, by Blender" sub="The same game with sculpted cooks, guests, table and island." back="/lab" />
      {ready === true ? <Compare /> : <p className="font-semibold text-muted" role="status">{ready ? `The models didn't load (${ready}).` : 'Fetching the models…'}</p>}
    </div>
  )
}

function Compare() {
  const dark = useTheme() === 'dark', calm = !!useReducedMotion()
  const [look, setLook] = useState<Look>('blender'), [close, setClose] = useState<Close>('table'), [board, setBoard] = useState(() => generate('Medium', Math.random, true)), [deal, setDeal] = useState(0)
  const [state, setState] = useState<State>(START), [now, setNow] = useState(0), [msg, setMsg] = useState('')
  const show = useRef<KitchenScene | null>(null), old = useRef<KitchenScene | null>(null), key = `${look === 'now' ? 'now' : 'cast'}-${deal}`, was = useRef('')
  // The new kitchen takes over exactly where the other one is.
  if (was.current !== key) { was.current = key; show.current = make(look, board, state, dark, calm) }
  useEffect(() => { for (const s of [show.current, old.current]) if (s) comeClose(s, close) }, [close, key, look])
  const both = (f: (s: KitchenScene) => void) => { if (show.current) f(show.current); if (look === 'both' && old.current) f(old.current) }
  const again = (b = board) => { setBoard(b); setState(START); setNow(0); setMsg(''); setDeal(n => n + 1) }
  const end = (how: How) => both(s => { if (!s['act']) s['hear']({ k: 'served', how }) })
  const onTell = (e: Tell) => {
    const s = show.current!
    if (e.k === 'send' || e.k === 'wait' || e.k === 'undo') { setState(s.state); setMsg('') } else if (e.k === 'minute') setNow(e.t); else if (e.k === 'rest') setNow(s.now); else if (e.k === 'done') setMsg('Tap New kitchen to play again.')
    if (e.k === 'busy') setMsg('That cook is busy.')
  }
  const cost = useMemo(() => ({ now: weigh(make('now', board, START, dark, true)), cast: weigh(make('blender', board, START, dark, true)) }), [board, dark])
  const w = look === 'now' ? cost.now : cost.cast, idle = !show.current?.moving
  return (
    <div>
      <Segmented value={look} onChange={v => setLook(v)} options={[{ v: 'now', label: 'Today' }, { v: 'blender', label: 'Blender' }, { v: 'both', label: 'Both' }]} />
      <div className="mt-2"><Segmented value={close} onChange={setClose} options={[{ v: 'table', label: 'All' }, { v: 'knife', label: 'Knife' }, { v: 'stove', label: 'Pan' }, { v: 'oven', label: 'Oven' }, { v: 'guests', label: 'Guests' }]} /></div>
      <div className={look === 'both' ? 'grid gap-2 sm:grid-cols-2' : ''}>
        <div>
          <KitchenStage key={key} show={show} board={board} state={state} now={now} held={false} glow={null} said={msg} onTell={onTell} onStation={m => setMsg(busyAt(state.log, m, state.t) ? 'Cooking.' : 'Free.')} />
          {look === 'both' && <p className="mt-2 text-center font-display font-bold">Blender</p>}
        </div>
        {look === 'both' && <div><Watch key={deal} show={old} board={board} state={state} dark={dark} calm={calm} /><p className="mt-2 text-center font-display font-bold">Today</p></div>}
      </div>
      <div className="mx-auto mt-2.5 grid max-w-[440px] gap-1.5" style={{ gridTemplateColumns: `repeat(${board.dishes.length}, 1fr)` }}>
        {board.dishes.map((f, d) => <Ticket key={f} kitchen={board} d={d} log={state.log} now={now} ready={canSend(board, state, d)} lit={null} onClick={() => show.current?.tap(d)} />)}
      </div>
      <p className="mt-2 min-h-6 text-center font-bold" aria-live="polite">{msg || `${clock(board, now)}. Tap a dish, throw it at a cook, poke a cook, or drag to look round.`}</p>
      <div className="mx-auto mt-2 grid max-w-[440px] grid-cols-2 gap-3">
        <Btn tone="sun" disabled={!wait(board, state) || !idle} onClick={() => show.current?.wait()}>Wait</Btn>
        <Btn tone="white" onClick={() => show.current?.undo()}>Undo</Btn>
        <Btn tone="mint" onClick={() => end('best')}>Perfect!</Btn>
        <Btn tone="coral" onClick={() => end('late')}>Too late!</Btn>
        <Btn tone="lilac" onClick={() => both(s => { for (const m of [0, 1, 2]) s['heads'][m].no = 0.6 })}>Too much!</Btn>
        <Btn tone="pink" onClick={() => both(s => s.proof())}>Tower</Btn>
        <Btn tone="orange" className="col-span-2" onClick={() => again(generate('Medium', Math.random, true))}>New kitchen</Btn>
      </div>
      <p className="mt-4 text-center text-sm font-semibold text-muted">{look === 'now' ? 'Today' : 'Blender'}: {w.tris.toLocaleString('en')} triangles in {w.goes} draws a frame.{look !== 'now' && ` Today: ${cost.now.tris.toLocaleString('en')} in ${cost.now.goes}.`}</p>
    </div>
  )
}

/** Today's kitchen, copying whatever is played in the other one. It makes no sound. */
function Watch({ show, board, state, dark, calm }: { show: RefObject<KitchenScene | null>; board: Board; state: State; dark: boolean; calm: boolean }) {
  const [first] = useState(() => make('now', board, state, dark, calm)), at = useRef(state)
  if (!at.current) at.current = state
  useEffect(() => { show.current = first; return () => { show.current = null } }, [show, first])
  useEffect(() => {
    const s = show.current
    if (!s || at.current === state) return
    // Taking a step back starts the copy again from there.
    if (state.log.length < at.current.log.length || state.t < at.current.t) show.current = make('now', board, state, dark, calm); else s.follow(state)
    at.current = state
  }, [show, board, state, dark, calm])
  useEffect(() => { show.current?.setLook(dark, calm) }, [show, dark, calm])
  const cv = useShow(show)
  return <div className="mx-auto mt-2 w-full max-w-[min(440px,54svh)]"><canvas ref={cv} role="img" aria-label="Today's kitchen, playing along" className="block w-full rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: '1000 / 940' }} /></div>
}
