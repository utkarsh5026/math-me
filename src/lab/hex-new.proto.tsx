import { useState } from 'react'
import { PageTitle, Segmented } from '../components/ui'
import { useImmersive } from '../lib/immersive'
import { CrossGame } from './hex-cross'
import { GapGame } from './hex-gap'
import { RivalsGame } from './hex-rivals'

/**
 * Hex, three ways (hooks hex-1 to hex-3), on one new pond. Today's pieces are
 * flat tiles that never look joined, though joining is the whole game; the
 * dashes point at your next hex; and every board starts empty. Here the pieces
 * are a crew who hold hands, and each version gives a match something new to
 * think about. Nothing here is saved.
 */
const WAYS = { Rivals: 'Six rivals, each bends one rule. Win their tricks.', Crossing: 'One match against Pi, alive, and never the same start.', 'Last Gap': 'Exactly one hex still wins. Find it.' } as const
type Way = keyof typeof WAYS

export default function HexNew() {
  const [way, setWay] = useState<Way>('Rivals')
  useImmersive(true)
  return (
    <div className="mx-auto max-w-md select-none">
      <PageTitle title="Hex, three ways" sub={WAYS[way]} back="/lab" />
      <div className="mb-3 flex justify-center"><Segmented value={way} onChange={setWay} options={(Object.keys(WAYS) as Way[]).map(x => ({ v: x, label: x }))} /></div>
      {way === 'Rivals' ? <RivalsGame /> : way === 'Crossing' ? <CrossGame /> : <GapGame />}
    </div>
  )
}
