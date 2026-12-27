import { useState } from 'react'
import { Segmented } from '../components/ui'
import { PlaceContext, PLACES, type Place } from '../components/HexScenery'
import HexPage from '../pages/Hex'

/** Hex's rivals with a switch for where the pond is. Change it any time, also mid-match. This is the real page, so it does save. */
export default function HexThemes() {
  const [place, setPlace] = useState<Place | 'mix'>('mix')
  return (
    <PlaceContext value={place}>
      <div className="mx-auto mb-4 max-w-md"><Segmented<Place | 'mix'> tight value={place} onChange={setPlace} options={[{ v: 'mix' as const, label: 'Mix' }, ...PLACES.map(p => ({ v: p.id, label: p.name }))]} /></div>
      <HexPage />
    </PlaceContext>
  )
}
