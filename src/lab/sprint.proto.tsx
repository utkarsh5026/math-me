import html from './sprint.proto.html?raw'
import { PageTitle } from '../components/ui'

/**
 * Surprise Sprint prototype: one Sprint run where the level climbs with you (Ramp)
 * and every card can be a different kind (a sum, a missing number, true or false,
 * which is bigger, a sum to remember, a two-step boss), with short twists (time rush,
 * double points, a 3-second blitz) and a ghost of your best run.
 *
 * The playable page is a standalone HTML file so the same prototype can be shared on
 * its own; this lab page just shows it. Fake data only: nothing is saved.
 */
export default function SprintProto() {
  return (
    <div>
      <PageTitle title="Surprise Sprint" sub="Prototype: Ramp levels, mixed card kinds, twists and a ghost." back="/lab" />
      <iframe title="Surprise Sprint prototype" srcDoc={html} className="h-[calc(100dvh-170px)] min-h-[640px] w-full rounded-3xl border-0" />
    </div>
  )
}
