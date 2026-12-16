import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Card } from './ui'
import { CantBtn } from './PuzzleKit'
import { Board, ProofCard, Tray } from './CheckoutPieces'
import type { Shot } from '../lib/howto'
import { dartByLabel, par, spotOf } from '../lib/checkout'
import { CHECKOUT_HOWTO, dartsOf, type CheckoutDemo, type CheckoutStep, type CheckoutTarget } from '../lib/checkoutHowto'

/** Checkout's How to play: the steps in src/lib/checkoutHowto.ts, drawn with the game's own board. */
export default function CheckoutHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<CheckoutDemo, CheckoutTarget, CheckoutStep> title="Checkout" steps={CHECKOUT_HOWTO} board={Sheet} onClose={onClose} />
}

const SAY: Record<string, { head: string; tone: 'mint' | 'coral' | 'sky' | 'orange' }> = {
  par: { head: 'Checkout at par!', tone: 'mint' }, over: { head: 'Out, over par', tone: 'sky' },
  bust: { head: 'Bust!', tone: 'coral' }, noout: { head: 'No checkout', tone: 'orange' }, proof: { head: 'Proved!', tone: 'mint' },
}

function Sheet(step: CheckoutStep, { demo, hand, taps }: Shot<CheckoutDemo, CheckoutTarget>, aim: Aim<CheckoutTarget>, still: boolean) {
  const darts = dartsOf(demo)
  const left = demo.card - darts.reduce((s, d) => s + d.v, 0)
  const labels = [...new Set(step.frames.flatMap(f => (f.hand && f.hand.startsWith('d:') ? [f.hand.slice(2)] : [])))]
  const claims = step.frames.some(f => f.hand === 'cant')
  const lit = hand?.startsWith('d:') && !demo.verdict ? dartByLabel(hand.slice(2)) : null
  const say = demo.verdict ? SAY[demo.verdict] : null
  return (
    <div style={{ minHeight: 430 }} className="pt-1">
      <div className="flex items-center justify-center gap-3">
        <Mascot mood={demo.pi} rest="focus" play={taps} size={46} />
        <div className="text-center">
          <div className="text-[10px] font-extrabold tracking-widest text-muted">{darts.length ? `FROM ${demo.card} · LEFT` : 'LEFT'}</div>
          <div className="num font-display text-4xl font-bold leading-none">{demo.verdict === 'bust' ? demo.card : left}</div>
        </div>
        <div className="text-center">
          <div className="text-[10px] font-extrabold tracking-widest text-muted">PAR</div>
          <div className="num font-display text-xl font-bold">{par(demo.card) <= 3 ? par(demo.card) : '?'}</div>
        </div>
      </div>
      <div className="mt-2 scale-90"><Tray darts={darts} /></div>
      <div className="mt-1 h-9">
        {say && <Card tone={say.tone} className="!py-1 text-center font-display text-lg font-bold">{say.head}</Card>}
      </div>
      {demo.verdict === 'proof'
        ? <div className="mt-2"><ProofCard score={demo.card} still={still} compact /></div>
        : <Board small still={still} lit={lit} thrown={darts.map(d => { const [x, y] = spotOf(d); return { d, x, y } })}
            marks={labels.map(l => { const [x, y] = spotOf(dartByLabel(l)!); return { key: l, x, y, ref: aim(`d:${l}`) } })} />}
      {claims && (
        <div className="mt-2 flex justify-center">
          <span ref={aim('cant')} className="pointer-events-none inline-block"><CantBtn onClick={() => {}} disabled={demo.verdict === 'proof'} /></span>
        </div>
      )}
    </div>
  )
}
