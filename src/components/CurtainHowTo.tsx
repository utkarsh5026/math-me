import { useMemo } from 'react'
import HowTo, { type Aim } from './HowTo'
import { Btn } from './ui'
import { placesOf, RowMoves, Tape } from './CurtainPieces'
import CurtainStage from './CurtainStage'
import type { Scene } from './curtainScene'
import { solve } from '../lib/curtain'
import { call } from '../lib/curtainTalk'
import type { Shot } from '../lib/howto'
import { CURTAIN_HOWTO, type CurtainDemo, type CurtainStep, type CurtainTarget } from '../lib/curtainHowto'

/** Curtain's How to play: the steps in src/lib/curtainHowto.ts, played in the game's own theatre with its own buttons. */
export default function CurtainHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<CurtainDemo, CurtainTarget, CurtainStep> title="Curtain" steps={CURTAIN_HOWTO} board={Board} onClose={onClose} />
}

const noop = () => {}

function Board(step: CurtainStep, { demo }: Shot<CurtainDemo, CurtainTarget>, aim: Aim<CurtainTarget>, still: boolean) {
  return <Theatre key={step.caption} step={step} demo={demo} aim={aim} still={still} />
}

function Theatre({ step, demo, aim, still }: { step: CurtainStep; demo: CurtainDemo; aim: Aim<CurtainTarget>; still: boolean }) {
  const scene = useMemo<Scene>(() => ({
    opened: true, row: demo.row, act: demo.ok ? 'ok' : demo.stage ? 'trick' : demo.down ? 'blind' : demo.wave === 'reveal' ? 'roll' : 'study', up: demo.row.length, spot: demo.spot && placesOf(demo.spot, demo.row.length),
  }), [demo])
  const said = useMemo(() => demo.spot && { ...call(demo.spot), id: demo.trick.length, loud: true }, [demo])
  return (
    <div>
      <CurtainStage className="max-w-[min(300px,max(25svh,calc(100svh-560px)))]" scene={scene} said={said} label={`${step.caption}. ${step.sub.replace(/[*_]/g, '')}`} onSwap={step.handles && noop} open aim={i => aim(`swap${i}` as CurtainTarget)}>
        {step.hide && <span ref={aim('hide')} className="grid"><Btn tone="violet" depth={5} silent className="text-base">Hide the row</Btn></span>}
      </CurtainStage>
      <div className="mt-2 grid gap-2">
        {step.rowMoves && <RowMoves onMove={noop} aim={k => aim(k)} />}
        {step.reveal && <span ref={aim('reveal')} className="grid"><Btn tone="sun" depth={5} silent className="text-base">Reveal</Btn></span>}
        {(step.handles || step.rowMoves) && <div className={`rounded-2xl bg-soft px-3 py-1.5 ${step.reveal ? '[@media(max-height:700px)]:hidden' : ''}`}><Tape title={step.reveal ? `Moves, par ${solve(step.start.row).length}` : 'Moves'} moves={demo.moves} tone="lilac" still={still} /></div>}
      </div>
    </div>
  )
}
