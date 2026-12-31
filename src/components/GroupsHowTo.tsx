import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Hearts } from './KeysPieces'
import { Bin, Chip, GROUP_TONES } from './GroupsPieces'
import type { Shot } from '../lib/howto'
import { HEARTS, RULES } from '../lib/groups'
import { GROUPS_HOWTO, type GroupsDemo, type GroupsStep, type GroupsTarget } from '../lib/groupsHowto'

/** Groups' How to play: the steps in src/lib/groupsHowto.ts, drawn with the game's own word tiles and bins. */
export default function GroupsHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<GroupsDemo, GroupsTarget, GroupsStep> title="Groups" steps={GROUPS_HOWTO} board={Board} onClose={onClose} />
}

const noop = () => {}

function Board(step: GroupsStep, { demo: d }: Shot<GroupsDemo, GroupsTarget>, aim: Aim<GroupsTarget>, still: boolean) {
  const b = step.board
  return (
    <div style={{ minHeight: 330 }} className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <Mascot mood={d.pi} size={44} />
        <Hearts n={d.hearts} of={HEARTS} />
      </div>
      <div className="flex min-h-14 flex-wrap items-center justify-center gap-2 rounded-3xl bg-soft p-2">
        {d.pile.map(w => (
          <span key={w} ref={aim(`w-${w}`)}><Chip w={w} still state={d.held === w ? 'held' : 'idle'} onClick={noop} /></span>
        ))}
      </div>
      <div className={`grid gap-3 ${d.bins.length > 1 ? 'grid-cols-2' : 'mx-auto w-1/2 grid-cols-1'}`}>
        {d.bins.map((bin, k) => {
          const named = bin.bin < b.shown || bin.done
          const rule = b.rules[bin.bin]
          return (
            <div key={k} ref={aim(`b${k}`)}>
              <Bin still={still} name={named ? RULES[rule].name : null} hint={named ? RULES[rule].hint : undefined} tone={GROUP_TONES[bin.bin]} who={bin.bin}
                state={d.bad === k ? 'bad' : bin.done ? 'done' : d.held ? 'open' : 'shut'} glow={!!d.held && !bin.done} solved={bin.done}
                onClick={noop} words={bin.words.map(w => ({ w, rule, lit: bin.done }))} />
            </div>
          )
        })}
      </div>
    </div>
  )
}
