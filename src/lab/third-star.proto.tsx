import { useCallback, useState } from 'react'
import WinStage from '../components/buddies/WinStage'
import { blast, starRain } from '../components/Celebrate'
import { Btn, PageTitle } from '../components/ui'
import { sfx } from '../lib/sound'

/** A bench for the stars on the results screen: play one, two or three of them again and again, with the sounds and the confetti. */
export default function ThirdStar() {
  const [go, setGo] = useState({ stars: 3, n: 0 }), { stars, n } = go
  const done = useCallback(() => { blast(0.8); if (stars > 2) { starRain(); sfx.perfect() } else sfx.win() }, [stars])
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Third star" sub="The results screen's real star show. Play 2, then 3, to feel the difference." back="/lab" />
      <WinStage key={n} kind={stars > 2 ? 'perfect' : 'solved'} stars={stars} held={false} onDone={done} />
      <div className="mt-5 grid grid-cols-3 gap-3">
        {[1, 2, 3].map(k => <Btn key={k} tone={k === stars ? 'sun' : 'white'} onClick={() => setGo({ stars: k, n: n + 1 })}>{k} {k === 1 ? 'star' : 'stars'}</Btn>)}
      </div>
    </div>
  )
}
