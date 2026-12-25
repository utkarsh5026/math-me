import { useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Btn, BtnLink, PageTitle } from '../components/ui'
import Mascot from '../components/Mascot'
import SharedGame from '../components/SharedGame'
import { CalendarPage, Friend } from '../components/DailyPieces'
import { clock, planFor, starText, TITLE } from '../lib/dailyPuzzle'
import { codeOf, dailyBoard, fromLink } from '../lib/sharedBoard'
import { dayKey } from '../lib/dates'
import { sfx } from '../lib/sound'
import { preloadPage } from '../routes'

/** A friend's challenge link. If it holds today's Daily Puzzle, solving it here counts as today's too. */
export default function Challenge() {
  const { link = '' } = useParams()
  return <Opened key={link} link={link} />
}

function Opened({ link }: { link: string }) {
  const found = useMemo(() => fromLink(link), [link])
  const [day] = useState(() => {
    const today = dayKey()
    return found && planFor(today).mode === found.shared.mode && codeOf(dailyBoard(today)) === codeOf(found.shared) ? today : null
  })
  const [open, setOpen] = useState(false)
  if (!found) return (
    <div className="mx-auto max-w-md text-center">
      <div className="mt-10 flex justify-center"><Mascot mood="shrug" size={120} /></div>
      <h1 className="mt-3 font-display text-3xl font-bold">This link lost its board</h1>
      <p className="mt-1 mb-6 font-semibold text-muted">Part of it may be missing. Ask your friend to send it again, or try today's puzzle.</p>
      <div className="grid gap-3"><BtnLink to="/today">Play today's puzzle</BtnLink><BtnLink to="/" tone="white">See all games</BtnLink></div>
    </div>
  )
  const { shared, friend } = found, title = TITLE[shared.mode]
  if (open) return <SharedGame shared={shared} day={day} friend={friend} />
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title={title} sub="A challenge from a friend" />
      <CalendarPage left="CHALLENGE" right={title.toUpperCase()}>
        <div className="p-5 text-center">
          <div className="flex justify-center"><Friend size={88} /></div>
          <h2 className="mt-2 font-display text-2xl font-bold">A friend saved you this page</h2>
          <p className="mt-1 font-semibold text-muted">They got <b className="text-ink" role="img" aria-label={`${friend.stars} of 3 stars`}>{starText(friend.stars)}</b> in {clock(friend.ms)}. Can you do better?</p>
          <Btn className="mt-4 w-full" silent onClick={() => { sfx.tear(); setOpen(true) }} onPointerEnter={() => preloadPage(`/${shared.mode}`)}>Play their board</Btn>
        </div>
      </CalendarPage>
    </div>
  )
}
