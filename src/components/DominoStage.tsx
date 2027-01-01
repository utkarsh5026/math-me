import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import type { Board } from '../lib/dominoes'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { DominoShow, showHeight, type Tell } from './dominoShow'
import { mayPlay, useShow } from './show/stage'

/**
 * Dominoes on a page: the canvas the tray runs on, fingers, and the sound of
 * every moment. A real (invisible until focused) button lies on every square,
 * so a keyboard and a screen reader play the same game.
 */

export type Now = ReturnType<DominoShow['now']>
export const FRESH: Now = { state: 'play', laid: [], held: null, marked: 0, stuck: false }

/** Two knocks closer than this are heard as one (ms). */
const APART = 45

/** What each moment sounds and feels like. The bell and the tips are remembered between them. */
export function player() {
  let tipped = 0, rang = false
  return (e: Tell, full: boolean) => {
    if (!mayPlay()) return
    switch (e.k) {
      case 'stand': sfx.dominoStand(); buzz(6); break
      case 'swing': sfx.dominoSwing(); break
      case 'block': sfx.dominoBlock(); buzz(18); break
      case 'hole': sfx.dominoHole(); break
      case 'lay': sfx.dominoPlace(e.n); buzz(12); break
      case 'lift': sfx.dominoLift(); break
      case 'stuck': case 'left': sfx.dominoStuck(); buzz(20); break
      case 'mark': sfx.dominoMark(e.n); break
      case 'wake': sfx.dominoWake(); break
      case 'up': sfx.dominoUp(e.n); break
      case 'tip': { const t = performance.now(); if (t - tipped < APART) break; tipped = t; sfx.dominoTip((e.n / e.of) * 14, 14); buzz(5); break }
      case 'bell': rang = true; sfx.dominoHome(e.full); sfx.dominoBell(e.full); buzz(60); break
      // Cut short, or with no run at all: the end is still heard.
      case 'paint': if (e.won && !rang) { sfx.dominoHome(full); buzz(40) } else sfx.dominoPaint(); break
      case 'count': sfx.dominoCount(e.n, e.over); break
      case 'pair': sfx.dominoPair(e.n); break
      case 'verdict': if (e.proves) { sfx.proved(); buzz(40) } else { sfx.wrong(); buzz(40) } break
    }
  }
}

export default function DominoStage({ show, board, line, held, now, full, onTell, onDone }: {
  /** Filled with the running show, so the page can clear, claim and prove. */
  show: RefObject<DominoShow | null>
  board: Board
  /** How many stand behind the tray from boards before. */
  line: number
  /** How to play is open on top. */
  held: boolean
  now: Now
  /** Whether covering it now is worth full marks. */
  full: boolean
  onTell: (e: Tell) => void
  /** A tap once it is all over. */
  onDone: () => void
}) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark', { w, h } = board
  const hold = useRef(held), tell = useRef(onTell), marks = useRef(full), box = useRef<HTMLDivElement>(null)
  useEffect(() => { hold.current = held; tell.current = onTell; marks.current = full })
  const cv = useShow(show, hold)
  const [at, setAt] = useState(() => board.hole.indexOf(false)), [said, say] = useState('')

  useEffect(() => {
    const play = player(), name = (i: number) => `row ${Math.floor(i / w) + 1}, column ${(i % w) + 1}`
    const s: DominoShow = new DominoShow({ board, line, calm, dark, full: () => marks.current, tell: e => {
      play(e, marks.current); tell.current(e)
      const last = s.tiles[s.tiles.length - 1], left = board.hole.filter(x => !x).length - s.covered
      if (e.k === 'stand' && s.held) say(`A domino stands on ${name(s.held.a)}`)
      if (e.k === 'drop' && last) say(`Laid on ${name(last.a)} and ${name(last.b)}. ${left} left`)
      if (e.k === 'lift') say(`Lifted. ${left} left`)
      if (e.k === 'hole') say('That is a hole')
      if (e.k === 'mark') say(`${s.marked.size} marked`)
    } })
    show.current = s
    return () => { if (show.current === s) show.current = null }
    // The theme and the motion setting are handed over below, so changing one never restarts a board.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, line, show])
  useEffect(() => { show.current?.setLook(dark, calm) }, [show, dark, calm])

  // One finger at a time: a second one resting on the tray never moves a domino.
  const finger = useRef<number | null>(null)
  const spot = (e: PointerEvent<HTMLCanvasElement>) => { const r = e.currentTarget.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const }
  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    if (finger.current !== null) return
    if (show.current?.state === 'done') { onDone(); return }
    finger.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); show.current?.down(...spot(e))
  }
  const key = (e: KeyboardEvent, i: number) => {
    const c = i % w, to = ({ ArrowUp: i - w, ArrowDown: i + w, ArrowLeft: c ? i - 1 : -1, ArrowRight: c < w - 1 ? i + 1 : -1 } as Record<string, number>)[e.key]
    if (to === undefined) return
    e.preventDefault()
    if (to >= 0 && to < w * h) { setAt(to); (box.current?.children[to] as HTMLElement).focus() }
  }
  const under = new Set(now.laid.flat()), top = now.state !== 'play'

  return (
    <div className="relative mx-auto mt-2 w-full max-w-[min(440px,48svh)] select-none">
      <canvas ref={cv} role="img" aria-label={`A tray of ${h} rows and ${w} columns, with ${board.hole.filter(x => !x).length - under.size} squares left to cover.`}
        onPointerDown={down} onPointerMove={e => { if (e.pointerId === finger.current) show.current?.move(...spot(e)) }}
        onPointerUp={e => { if (e.pointerId === finger.current) { finger.current = null; show.current?.up(...spot(e)) } }}
        onPointerCancel={e => { if (e.pointerId === finger.current) { finger.current = null; show.current?.drop() } }}
        className="block w-full cursor-pointer rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `1000 / ${showHeight(1000, board)}`, touchAction: 'none' }} />
      <div ref={box}>
        {board.hole.map((hole, i) => (
          <button key={i} type="button" tabIndex={i === at ? 0 : -1} onFocus={() => setAt(i)} onKeyDown={e => key(e, i)}
            onClick={() => { if (show.current?.state === 'done') onDone(); else show.current?.tap(i) }}
            aria-label={`Row ${Math.floor(i / w) + 1}, column ${(i % w) + 1}${hole ? ', a hole' : under.has(i) ? ', covered' : now.held === i ? ', a domino stands here' : ''}`}
            className={`pointer-events-none absolute rounded-xl opacity-0 outline-none focus-visible:outline-4 focus-visible:outline-ink ${now.state === 'play' || now.state === 'mark' ? 'focus-visible:opacity-100' : ''}`}
            style={DominoShow.spot(board, i, top)} />
        ))}
      </div>
      <div aria-live="polite" className="sr-only">{said}</div>
    </div>
  )
}
