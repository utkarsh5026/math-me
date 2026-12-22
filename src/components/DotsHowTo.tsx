import { AnimatePresence } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { PALETTE, Ring } from './ui'
import { Banner, CardSlot, ClockPill, DECK_EMPTY, DotsBoard, HintBulb, prismLine, Stack } from './DotsPieces'
import { isOver, xorOf } from '../lib/dots'
import type { Shot } from '../lib/howto'
import { asRun, DEMO_K, DOTS_HOWTO, type DotsDemo, type DotsStep, type DotsTarget } from '../lib/dotsHowto'

/** Dots' How to play: the steps in src/lib/dotsHowto.ts, drawn with the game's own board, prism and cards. */
export default function DotsHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<DotsDemo, DotsTarget, DotsStep> title="Dots" steps={DOTS_HOWTO} board={Board} onClose={onClose} />
}

const noop = () => {}

function Board(_step: DotsStep, { demo: d, taps }: Shot<DotsDemo, DotsTarget>, aim: Aim<DotsTarget>, still: boolean) {
  const k = DEMO_K, mask = xorOf(d.sel.map(s => d.table[s]!))
  const left = d.deck.length + d.table.filter(c => c !== null).length, deckSize = 2 ** k - 1
  // A burst per colour that just cancelled, new for every tap.
  const pops = still ? [] : d.pops.map(c => ({ id: taps * 8 + c, c }))

  return (
    <div style={{ minHeight: 372 }}>
      <div className="mb-2 flex items-center gap-2">
        <ClockPill ms={d.secs * 1000} />
        <div className="ml-auto flex items-center gap-2">
          <HintBulb onClick={noop} disabled={false} />
          <Ring value={1 - left / deckSize} size={52} stroke={5} color={PALETTE.lime[0]} track="rgba(123,97,255,0.2)"><Mascot mood={d.pi} size={36} /></Ring>
        </div>
      </div>
      <div className="relative">
        <DotsBoard>
          <Stack k={k} mask={mask} picked={d.sel.length} pops={pops} size={116} />
          <p className="mb-3 text-center font-display text-lg font-bold">{isOver(asRun(d)) ? 'Deck cleared!' : prismLine(d.sel.length, mask)}</p>
          <div className="flex w-full justify-center gap-2.5">
            {d.table.map((card, slot) => (
              <CardSlot key={slot} slot={slot} card={card} k={k} sel={d.sel.includes(slot)} size={60} still={still} onPress={noop} slotRef={aim(`c${slot}`)} />
            ))}
          </div>
        </DotsBoard>
        <AnimatePresence>{d.banner && <Banner still={still}>{DECK_EMPTY}</Banner>}</AnimatePresence>
      </div>
      <p className="mt-3 text-center text-sm font-bold text-muted"><span className="num">{left}</span> cards left · {d.groups} groups</p>
    </div>
  )
}
