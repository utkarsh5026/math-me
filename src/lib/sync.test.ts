import { beforeEach, describe, expect, it } from 'vitest'
import { applyReply, erased, forget, join, leave, prepare, toBody, type Reply, type SyncBody, type Totals } from './sync'
import { empty, exportData, getData, importData, lowerIsBetter, reload, resetAll, setBest, setUpdateHook, update, type Card, type Data, type Session } from './storage'

const session = (at: string, over: Partial<Session> = {}): Session =>
  ({ mode: 'glow', at: `2026-01-${at}T10:00:00.000Z`, day: `2026-01-${at}`, durationMs: 1, attempted: 1, correct: 1, score: 1, ...over })
const card = (box: number): Card => ({ text: '7 × 8', answer: 56, op: '×', box, due: 1, lapses: 0 })

/** Enough of the real server to answer: counters per device, lists joined, the latest stamp wins, an epoch. */
class Server {
  epoch = 1
  counters: Record<string, Totals & { seq: number }> = {}
  saved: SyncBody['progress'] | null = null
  sync(b: SyncBody): Reply {
    const stale = b.epoch !== null && b.epoch < this.epoch
    if (!stale) {
      const c = this.counters[b.deviceId]
      if (!c || b.counter.seq > c.seq) this.counters[b.deviceId] = b.counter
      const s = this.saved, p = structuredClone(b.progress)
      const latest = <T extends { at: number }>(x: Record<string, T>, y: Record<string, T>) => {
        const out = { ...x }
        for (const [k, v] of Object.entries(y)) if (!out[k] || v.at > out[k].at) out[k] = v
        return out
      }
      this.saved = !s ? p : {
        ...p, best: { ...s.best, ...p.best }, sessions: [...new Map([...s.sessions, ...p.sessions].map(x => [x.at, x])).values()].sort((x, y) => (x.at < y.at ? -1 : 1)),
        cards: latest(s.cards, p.cards), levels: latest(s.levels, p.levels),
        dailyGoal: !s.dailyGoal || (p.dailyGoal && p.dailyGoal.at > s.dailyGoal.at) ? p.dailyGoal : s.dailyGoal,
      }
    }
    const others = { xp: 0, gems: 0, freezes: 0 }
    for (const [id, c] of Object.entries(this.counters)) if (id !== b.deviceId) { others.xp += c.xp; others.gems += c.gems; others.freezes += c.freezes }
    return structuredClone({ epoch: this.epoch, stale, others, progress: this.saved! })
  }
  erase() { this.epoch++; this.counters = {}; this.saved = toBody(prepare(join(empty(), 'u', 'x'), 0)).progress; return this.epoch }
}

class Device {
  d: Data
  constructor(private server: Server, id: string, start: Partial<Data> = {}) { this.d = join({ ...empty(), ...start }, 'u', id) }
  sync(now: number, { loseReply = false } = {}) {
    this.d = prepare(this.d, now)
    const r = this.server.sync(toBody(this.d))
    if (!loseReply) this.d = applyReply(this.d, r)
  }
  play(f: (d: Data) => void) { f(this.d) }
  get money() { return [this.d.xp, this.d.gems, this.d.freezes] }
}

describe('syncing two devices', () => {
  let server: Server, phone: Device, laptop: Device
  beforeEach(() => {
    server = new Server()
    phone = new Device(server, 'phone', { xp: 100, gems: 20, freezes: 1 })
    laptop = new Device(server, 'laptop')
  })

  it('brings guest progress along and shares it', () => {
    phone.play(d => { d.best = { 'glow:4': 7, pop: 3 } })
    phone.sync(1); laptop.sync(2)
    expect(laptop.money).toEqual([100, 20, 1])
    expect(laptop.d.best).toEqual({ 'glow:4': 7, pop: 3 })
  })

  it('counts nothing twice, however many replies are lost', () => {
    phone.sync(1, { loseReply: true }); phone.sync(2, { loseReply: true })
    phone.play(d => { d.xp += 10 })
    phone.sync(3); laptop.sync(4); phone.sync(5); phone.sync(6)
    expect(phone.money).toEqual([110, 20, 1])
    expect(laptop.money).toEqual([110, 20, 1])
  })

  it('adds up what both earned and spent apart', () => {
    phone.sync(1); laptop.sync(2)
    phone.play(d => { d.xp += 5; d.gems -= 20 })
    laptop.play(d => { d.xp += 7; d.gems += 3 })
    phone.sync(3); laptop.sync(4); phone.sync(5)
    expect(phone.money).toEqual([112, 3, 1])
    expect(laptop.money).toEqual([112, 3, 1])
  })

  it('shows zero, not less, when both spent the same gems, and later gems pay it back', () => {
    phone.sync(1); laptop.sync(2)
    phone.play(d => { d.gems -= 20 }); laptop.play(d => { d.gems -= 20 })
    phone.sync(3); laptop.sync(4)
    expect(laptop.d.gems).toBe(0)
    laptop.sync(5) // looking again must not forgive the debt
    laptop.play(d => { d.gems += 25 })
    laptop.sync(6)
    expect(laptop.d.gems).toBe(5)
  })

  it('raises seq only when something was earned or spent', () => {
    phone.sync(1)
    const seq = phone.d.sync!.seq
    phone.sync(2)
    expect(phone.d.sync!.seq).toBe(seq)
    phone.play(d => { d.xp++ }); phone.sync(3)
    expect(phone.d.sync!.seq).toBe(seq + 1)
  })

  it('keeps a mastered card out of both decks, and a reset level reset', () => {
    phone.play(d => { d.cards.a = card(5); d.levels.add = 4 })
    phone.sync(1); laptop.sync(2)
    expect(laptop.d.cards.a).toEqual(card(5))
    phone.play(d => { delete d.cards.a; d.levels = {} })
    phone.sync(3); laptop.sync(4); phone.sync(5)
    for (const x of [phone, laptop]) { expect(x.d.cards).toEqual({}); expect(x.d.levels).toEqual({}) }
    phone.sync(6) // an old removal keeps its old time
    expect(phone.d.sync!.stamps!.cards.a).toEqual({ at: 3, value: null })
    laptop.play(d => { d.cards.a = card(1) }) // missed again
    laptop.sync(7); phone.sync(8)
    expect(phone.d.cards.a).toEqual(card(1))
  })

  it('lets the account win over an old card on a device that joins later', () => {
    phone.sync(1); phone.play(d => { d.cards.a = card(4) }); phone.sync(2)
    const old = new Device(server, 'old', { cards: { a: card(1) } })
    old.sync(99)
    expect(old.d.cards.a.box).toBe(4)
  })

  it('does not let a new device reset the daily goal', () => {
    phone.play(d => { d.dailyGoal = 5 }); phone.sync(1)
    laptop.sync(2); phone.sync(3)
    expect([phone.d.dailyGoal, laptop.d.dailyGoal]).toEqual([5, 5])
    laptop.play(d => { d.dailyGoal = 3 }); laptop.sync(4); phone.sync(5)
    expect(phone.d.dailyGoal).toBe(3)
  })

  it('does not bring erased progress back', () => {
    phone.play(d => { d.sessions.push(session('01')) })
    phone.sync(1); laptop.sync(2)
    phone.d = erased(phone.d, server.erase())
    laptop.play(d => { d.xp += 9 })
    laptop.sync(3); phone.sync(4)
    for (const x of [phone, laptop]) { expect(x.money).toEqual([0, 0, 0]); expect(x.d.sessions).toEqual([]) }
    laptop.play(d => { d.xp += 9 }); laptop.sync(5); phone.sync(6)
    expect(phone.d.xp).toBe(9)
  })
})

describe('signing in and out', () => {
  const signedIn = () => prepare(join({ ...empty(), xp: 50, sound: false }, 'ann', 'd1'), 1)

  it('clears the device on the way out, but not its sound setting', () => {
    const d = leave(signedIn())
    expect([d.xp, d.sound, d.sync!.active]).toEqual([0, false, false])
    expect(leave(empty()).sync).toBeUndefined()
  })

  it('counts a guest’s games between two visits once', () => {
    let d = leave(signedIn())
    d.xp += 8
    d = prepare(join(d, 'ann', 'd2'), 2)
    expect(d.sync).toMatchObject({ deviceId: 'd1', active: true, own: { xp: 58 } })
  })

  it('never hands one player’s progress to another', () => {
    const d = join(signedIn(), 'bob', 'd2')
    expect([d.xp, d.sync!.userId, d.sync!.deviceId]).toEqual([0, 'bob', 'd2'])
    expect(join(leave(signedIn()), 'bob', 'd2').xp).toBe(0)
  })

  it('changes nothing when already signed in', () => { const d = signedIn(); expect(join(d, 'ann', 'x')).toBe(d) })

  it('keeps the progress when the account is deleted', () => {
    const d = forget(signedIn())
    expect([d.xp, d.sync]).toEqual([50, undefined])
  })

  it('erasing without an account is just clearing', () => expect(erased({ ...empty(), xp: 5 }, 2)).toMatchObject({ xp: 0, sync: undefined }))
})

describe('what is sent', () => {
  it('says which way each record is better', () => {
    const b = toBody(prepare(join({ ...empty(), best: { 'slide:3:numbers': 20, pop: 7 } }, 'u', 'd'), 1))
    expect(b.progress.best).toEqual({ 'slide:3:numbers': [20, 'min'], pop: [7, 'max'] })
  })

  it('leaves out broken values the server would refuse, which would block every sync', () => {
    const d = { ...empty(), xp: 10.4, sessions: [session('01'), session('02', { durationMs: NaN }), session('03', { score: Infinity }), session('04', { correct: -1 })], best: { pop: NaN }, daily: { '2026-01-01': Infinity } }
    const b = toBody(prepare(join(d, 'u', 'd'), 1))
    expect(b.progress.sessions).toHaveLength(1)
    expect([b.progress.best, b.progress.daily, b.counter.xp]).toEqual([{}, {}, 10])
  })

  it('never claims less than zero XP', () => {
    const d = prepare(join({ ...empty(), xp: 10 }, 'u', 'd'), 1)
    expect(prepare({ ...d, xp: 0, sync: { ...d.sync!, own: { xp: 4, gems: 0, freezes: 0 } } }, 2).sync!.own.xp).toBe(0)
  })
})

describe('storage', () => {
  beforeEach(() => resetAll())

  it('knows the records where lower is better', () => {
    for (const k of ['slide:4:maths', 'glow:5', 'untangle:time:Hard', 'liars:flawless:Easy', 'dots:Hard', 'dominoes:time:Easy', 'trick:x11', 'gates:Easy:time']) expect(lowerIsBetter(k), k).toBe(true)
    for (const k of ['pop', 'pour:3-5-4', 'gates:Easy:streak', 'liars:Easy', 'untangle:Easy', 'dominoes:Easy', 'glow:x', 'sprint:60:+', 'compare', 'nim:Hard']) expect(lowerIsBetter(k), k).toBe(false)
  })

  it('setBest keeps the better one either way', () => {
    expect([setBest('glow:4', 9), setBest('glow:4', 11), setBest('glow:4', 7)]).toEqual([true, false, true])
    expect([setBest('pop', 9), setBest('pop', 7), setBest('pop', 11)]).toEqual([true, false, true])
    expect(getData().best).toEqual({ 'glow:4': 7, pop: 11 })
  })

  it('keeps the bookkeeping out of backups', () => {
    update(d => join({ ...d, xp: 5 }, 'u', 'd'))
    const file = exportData()
    expect(JSON.parse(file)).not.toHaveProperty('sync')
    importData(JSON.stringify({ ...JSON.parse(file), sync: { userId: 'someone' } }))
    expect(getData()).toMatchObject({ xp: 5, sync: undefined })
  })

  it('tells the hook about changes here', () => {
    let n = 0
    setUpdateHook(() => { n++ })
    update(d => { d.xp++ }); reload()
    setUpdateHook(() => {})
    expect(n).toBe(1)
  })
})
