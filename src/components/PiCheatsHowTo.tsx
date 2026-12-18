import { LayoutGroup, motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Bubble, Jar, Letters, NumChip, WordChip } from './PiCheatsPieces'
import type { Shot } from '../lib/howto'
import { count } from '../lib/picheats'
import { PICHEATS_HOWTO, TABLE, type PiCheatsDemo, type PiCheatsStep, type PiCheatsTarget } from '../lib/picheatsHowto'

/** Pi cheats' How to play: the steps in src/lib/picheatsHowto.ts, drawn with the game's own chips, jars and speech bubble. */
export default function PiCheatsHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<PiCheatsDemo, PiCheatsTarget, PiCheatsStep> title="Pi cheats" steps={PICHEATS_HOWTO} board={Board} onClose={onClose} />
}

const W: string[] = [...TABLE]

function Board(_step: PiCheatsStep, { demo }: Shot<PiCheatsDemo, PiCheatsTarget>, aim: Aim<PiCheatsTarget>, still: boolean) {
  const inJars = new Set(demo.jars?.flatMap(j => W.filter((_, i) => j.mask & (1 << i))) ?? [])
  const hot = demo.pair && W[demo.pair[0]].split('').map((c, i) => c === W[demo.pair![1]][i])
  return (
    <div style={{ minHeight: 330 }}>
      <div className="flex items-center gap-2">
        <Mascot mood={demo.pi} size={56} />
        <Bubble>{demo.say}</Bubble>
      </div>
      <LayoutGroup>
        <div className="mt-4 flex min-h-9 flex-wrap justify-center gap-2">
          {W.map((w, i) => inJars.has(w) ? null : (
            <motion.span key={w} ref={aim(`w${i}`)} animate={{ y: demo.lift === i ? -10 : 0, scale: demo.lift === i ? 1.08 : 1 }} transition={still ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 20 }} className="relative">
              <WordChip w={w} out={!(demo.mask & (1 << i))} id={still ? undefined : `pch-${w}`} />
              {demo.lift === i && <span className="absolute -right-2 -top-3 grid size-6 place-items-center rounded-full bg-pink font-display text-sm font-bold text-deep">?</span>}
            </motion.span>
          ))}
        </div>
        {demo.jars && (
          <div className="mt-4 flex items-end justify-center gap-2">
            {demo.jars.map(j => (
              <Jar key={j.f} f={j.f} n={count(j.mask)} kept={demo.kept === j.f} dumped={demo.kept !== null && demo.kept !== j.f} still={still}>
                {W.filter((_, i) => j.mask & (1 << i)).map(w => <WordChip key={w} w={w} id={still ? undefined : `pch-${w}`} tiny />)}
              </Jar>
            ))}
          </div>
        )}
      </LayoutGroup>
      {demo.pair && hot && (
        <div className="mt-5 grid justify-center gap-2">
          <div className="flex items-center gap-3"><span className="w-16 text-right text-xs font-extrabold uppercase tracking-wider text-muted">You</span><Letters w={W[demo.pair[0]]} hot={demo.f !== null ? hot : undefined} /></div>
          <div className="flex items-center gap-3"><span className="w-16 text-right text-xs font-extrabold uppercase tracking-wider text-muted">Pi's word</span><Letters w={W[demo.pair[1]]} hot={demo.f !== null ? hot : undefined} /></div>
          {demo.f !== null && <div className="flex justify-center"><NumChip f={demo.f} full={demo.f === W[0].length} big /></div>}
        </div>
      )}
    </div>
  )
}
