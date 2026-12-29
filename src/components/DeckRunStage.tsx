import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import { DeckShow, showHeight, type Tell } from './deckrunShow'
import { makeCanvas, mayPlay, useShow } from './show/stage'
import { GLYPH, lineState, lineText, type Hand, type PerkId, type Placed } from '../lib/deckrun'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'

/** Deck Run on a page: the canvas the card table runs on, a real button over every card in the hand, and the sound of every moment. */

/** What each moment sounds and feels like. */
function play(e: Tell) {
  if (!mayPlay()) return
  switch (e.k) {
    case 'flick': sfx.deckDeal(e.i); break
    case 'lay': sfx.deckLay(); break
    case 'land': sfx.deckLand(e.kind === 'num'); buzz(8); break
    case 'order': case 'used': sfx.deckOrder(); break
    case 'no': sfx.deckNo(); buzz(40); break
    case 'back': sfx.deckBack(); break
    case 'exact': sfx.deckExact(); buzz(12); break
    case 'score': sfx.deckScore(e.i, e.perks.length > 0); buzz(e.perks.length ? 15 : 8); break
    case 'bonus': sfx.deckBonus(); buzz(15); break
    case 'par': sfx.deckPar(); buzz(60); break
    case 'short': sfx.deckShort(); break
    case 'pass': sfx.deckPass(); break
    case 'slide': sfx.deckSlide(); break
    case 'turn': sfx.deckTurn(e.i); break
    case 'yawn': sfx.rollYawn(); break
    case 'hat': case 'done': break
  }
}

const said = (hand: Hand, line: readonly Placed[], perks: ReadonlySet<PerkId>) => {
  const st = lineState(hand, line, perks)
  if (!st.vals.length) return 'Your line is empty'
  return `Your line: ${lineText(st.vals, st.ops)}${st.wantsNum ? ` ${GLYPH[st.ops[st.ops.length - 1]]}` : ''}, ${st.value} so far, worth ${st.points}`
}

export default function DeckRunStage({ show, hand, perks, line, state, turned, onTell, onLay, onTap }: {
  /** Filled with the running show, so the page can lay, undo and bank. */
  show: RefObject<DeckShow | null>
  hand: Hand; perks: ReadonlySet<PerkId>
  /** The line, where the round is and whether Pi's line has been turned, as the page knows them. */
  line: readonly Placed[]; state: DeckShow['state']; turned: boolean
  onTell: (e: Tell) => void
  onLay: (kind: 'num' | 'op', i: number) => void
  /** A tap on the table itself: finish the count, or turn Pi's line over. */
  onTap: () => void
}) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark'
  // Settled when the hand comes up: a later render must never deal it again.
  const [first] = useState(() => ({ calm, dark }))
  const tell = useRef(onTell)
  useEffect(() => { tell.current = onTell })
  const cv = useShow(show)

  useEffect(() => {
    const s = new DeckShow({ hand, perks, calm: first.calm, dark: first.dark, make: makeCanvas, tell: e => { play(e); tell.current(e) } })
    show.current = s
    return () => { if (show.current === s) show.current = null }
  }, [hand, perks, show, first])
  useEffect(() => { show.current?.setLook(dark, calm) }, [show, dark, calm])

  const spots = useMemo(() => ({ num: hand.nums.map((_, i) => DeckShow.spot('num', i)), op: hand.ops.map((_, i) => DeckShow.spot('op', i)) }), [hand])
  const used = (kind: 'num' | 'op', i: number) => line.some(c => c.kind === kind && c.i === i)

  return (
    // As wide as the screen allows with the header, the note and the buttons still in view.
    <div className="relative mx-auto w-full select-none" style={{ maxWidth: 'min(430px, calc((100svh - 250px) / 1.2))' }}>
      <canvas ref={cv} role="img" aria-label={`A card table. Make ${hand.target}. ${said(hand, line, perks)}`} onClick={onTap}
        className="block w-full cursor-pointer rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `1000 / ${showHeight(1000)}`, touchAction: 'manipulation' }} />
      {state === 'play' && (['num', 'op'] as const).map(kind => spots[kind].map((at, i) => !used(kind, i) && (
        <button key={`${kind}${i}`} type="button" onClick={() => onLay(kind, i)} className="absolute rounded-xl" style={at}
          aria-label={kind === 'num' ? `Number ${hand.nums[i]}` : `Operator ${GLYPH[hand.ops[i]]}`} />
      )))}
      {state === 'done' && !turned && <button type="button" onClick={onTap} aria-label="Turn Pi’s line over" className="absolute inset-x-0 bottom-0 h-[30%] rounded-3xl" />}
      <p className="sr-only" aria-live="polite">{said(hand, line, perks)}</p>
    </div>
  )
}
