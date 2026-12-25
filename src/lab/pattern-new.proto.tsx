import { useState } from 'react'
import { PageTitle, Segmented } from '../components/ui'
import { BandGame } from './pattern-band'
import { RiverGame } from './pattern-river'
import { WingsGame } from './pattern-wings'
import { CSS } from './pattern-kit'

/**
 * Pattern, three ways (hooks pattern-5, pattern-6 and pattern-7). Today's game
 * is the same round over and over: pads light, you tap them, one more pad.
 * Each of these keeps "remember it, bring it back", and gives it a reason, a
 * cast and rules that keep changing. The rules are in pattern-rules.ts.
 */
const VERSIONS = { Band: 'Remember each part, build the song.', River: 'Remember the path, hop it in the dark.', Wings: 'Remember half, paint the other half.' } as const
type Version = keyof typeof VERSIONS

export default function PatternNew() {
  const [v, setV] = useState<Version>('Band')
  return (
    <div className="mx-auto max-w-xl">
      <style>{CSS}</style>
      <PageTitle title="Pattern, three ways" sub={VERSIONS[v]} back="/lab" />
      <div className="mb-3 flex justify-center"><Segmented value={v} onChange={setV} options={(Object.keys(VERSIONS) as Version[]).map(x => ({ v: x, label: x }))} /></div>
      {v === 'Band' ? <BandGame /> : v === 'River' ? <RiverGame /> : <WingsGame />}
    </div>
  )
}
