import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { PageTitle, PALETTE, type Tone } from './ui'
import Mascot, { usePi } from './Mascot'
import { HowToBtn } from './HowTo'
import UntangleFreeHowTo from './UntangleFreeHowTo'
import { BallArt, BandArt, CANDY, set, setBand, type BallDom } from './UntangleBalls'
import { SIZE, type Pt } from '../lib/untangle'
import {
  addBall, B, bandAt, bandReach, dropBall, isOut, MOST, nearest, reachOf, release, roomAt, speedOf, stepAt, STEP, strummed, tick, world,
  type Bump, type FreeNet, type World,
} from '../lib/untangleFree'
import { CHARACTERS, draw, feeling, MOODS, PARTS as FACE, toward, type Look } from '../lib/untangleFaces'
import { PARTS } from '../lib/untangleGroove'
import { Player } from '../lib/untangleMusic'
import { getData } from '../lib/storage'
import { buzz } from '../lib/sound'

/**
 * Untangle's free play: balls with faces on rubber bands, with no goal, no
 * clock and nothing to wait for. Tap an empty spot to add a ball, put balls
 * anywhere or throw them, drag one off the board to pop it. Every ball plays
 * one instrument in the groove, so the band grows with the network.
 *
 * The moving parts live outside React: one frame loop moves the world
 * (src/lib/untangleFree.ts), works out how every ball feels (untangleFaces.ts)
 * and writes straight to the SVG, so it stays smooth on a phone. React only
 * knows which balls and bands there are, and draws the notes and hearts that
 * float off. With reduced motion there is no loop: a ball goes where it is
 * dragged and stays, and each touch draws one frame.
 */

/** Where the first tap is suggested, when there is room. */
const HINT: Pt = { x: 800, y: 800 }
/** Seconds without a touch until the balls yawn, and until they are asleep. */
const YAWN = 84, SLEEP = 88
/** How lively the balls dance: a little on their own, more while someone plays. */
const DANCE = { idle: 0.55, play: 1 }
/** A place on the board as a place between the ears, −1 left to 1 right. */
const pan = (x: number) => (x / SIZE - 0.5) * 2
/** Everything about a ball that isn't where it is: its face, and what it remembers. */
interface Head {
  look: Look; gx: number; gy: number; tx: number; ty: number; gazeAt: number; blinkAt: number
  poke: number; pokes: number; hitAt: number; hit: number; nearAt: number; loud: number
  /** Squash (above 0 is flat and wide), how fast it changes, and when the ball was born. */
  sq: number; sv: number; born: number; loveAt: number
  /** Whether it was playing a note in the last frame. */
  sang: boolean
}
const newHead = (id: number, now: number): Head => ({ look: { ...MOODS[CHARACTERS[id % CHARACTERS.length]] }, gx: 0, gy: 0, tx: 0, ty: 0, gazeAt: 0, blinkAt: now + 1 + Math.random() * 3, poke: -9, pokes: 0, hitAt: -9, hit: 0, nearAt: -1, loud: 0, sq: 0, sv: 0, born: now, loveAt: 0, sang: false })

interface Finger { ball: number | null; grip: Pt; at: Pt; from: Pt; t: number; moved: boolean; step: number; last: Pt }
type FloatKind = 'note' | 'heart' | 'zzz' | 'spark'
interface Float { id: number; kind: FloatKind; at: Pt; tone: Tone }

const ballLabel = (i: number, part: number) => `Ball ${i + 1}, on ${PARTS[part]}. Drag or throw it, arrow keys push it, Enter tickles it, N adds a ball, Delete pops it.`
/** What a new ball says it plays. */
const joins = (part: number) => { const p = PARTS[part]; return `${p[0].toUpperCase()}${p.slice(1)} ${p.endsWith('s') && !p.endsWith('ss') ? 'join' : 'joins'} the band!` }

/** Free play. `deal` changes with each new network; the music plays on through it. */
export default function UntangleFree({ net, deal, picker }: { net: FreeNet; deal: number; picker: ReactNode }) {
  const [music] = useState(() => new Player(() => { try { return getData().sound } catch { return false } }))
  const [help, setHelp] = useState(false)
  useEffect(() => () => music.close(), [music])
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Untangle" sub="Free play: build a band." action={<HowToBtn onClick={() => setHelp(true)} />} />
      {picker}
      <Toy key={deal} net={net} music={music} />
      <p className="mt-3 hidden text-center text-xs font-bold text-muted sm:block">Keys: Tab to a ball, arrows push it (Shift pushes harder), Enter tickles it, N adds one, Delete pops one</p>
      <AnimatePresence>{help && <UntangleFreeHowTo onClose={() => setHelp(false)} />}</AnimatePresence>
    </div>
  )
}

function Toy({ net, music }: { net: FreeNet; music: Player }) {
  const reduce = !!useReducedMotion()
  const [w] = useState<World>(() => world(net))
  const [, redraw] = useState(0)
  const [floats, setFloats] = useState<Float[]>([])
  const [ghost, setGhost] = useState(() => roomAt(w, HINT))
  const [msg, setMsg] = useState('Tap an empty spot to add a ball. Each one plays something new!')
  const [pi, react] = usePi('idle')
  const svg = useRef<SVGSVGElement>(null)
  const live = useRef({
    fingers: new Map<number, Finger>(), held: new Map<number, Pt>(), heads: new Map<number, Head>(), wob: new Map<number, { t: number; amp: number }>(),
    trail: [] as Pt[][], raf: 0, last: 0, owed: 0, frame: 0, touched: 0, beat: -1, look: null as Pt | null, lookAt: 0, floatId: 0, floatAt: 0,
  })
  const doms = useRef(new Map<number, BallDom>()), bands = useRef(new Map<number, SVGGElement>())
  const secs = () => performance.now() / 1000
  const head = (id: number) => { const l = live.current; let h = l.heads.get(id); if (!h) { h = newHead(id, l.last ? secs() : -9); l.heads.set(id, h) } return h }
  const stepOf = (i: number) => stepAt(reachOf(w, i))

  const float = (kind: FloatKind, at: Pt, id: number) => {
    if (reduce) return
    const f = { id: live.current.floatId++, kind, at: { x: at.x, y: at.y - B }, tone: CANDY[id % CANDY.length] }
    setFloats(fs => [...fs, f].slice(-9))
  }
  const gone = useCallback((id: number) => setFloats(fs => fs.filter(f => f.id !== id)), [])

  // ---------------------------------------------------------------- one frame

  /** Plucks bands: they wobble and ring. */
  const pluck = (which: readonly number[], loud: number, x: number) => {
    if (!which.length) return
    const now = secs()
    for (const i of which) live.current.wob.set(w.bands[i].id, { t: now, amp: 14 + 26 * loud })
    const steps = which.map(i => stepAt(bandReach(w, i)))
    music.play(m => m.strum(steps, loud, pan(x)))
  }
  const landed = (bumps: Bump[], now: number) => {
    const l = live.current
    let loudest: Bump | null = null
    for (const b of bumps) {
      for (const i of [b.i, b.j]) {
        if (i < 0 || b.force < 180) continue
        const h = head(w.balls[i].id)
        if (now - h.hitAt < 0.14 && b.force <= h.hit) continue
        h.hit = b.force; h.hitAt = now
        h.sv += Math.min(9, b.force / 260)
      }
      if (b.force > 220 && (!loudest || b.force > loudest.force)) loudest = b
    }
    if (loudest && now - l.floatAt > 0.07) {
      const b = loudest, p = w.balls[b.i]
      l.floatAt = now
      music.play(m => m.bonk(p.part, b.force, pan(p.x)))
      if (b.force > 900) { buzz(12); float('spark', { x: p.x - b.x * B, y: p.y - b.y * B + B }, w.balls[b.i].id) }
    }
  }

  /** The band as it stands: every ball's part, its place from left to right, and a held ball a little louder. */
  const line = () => w.balls.map((b, i) => ({ part: b.part, x: pan(b.x), loud: live.current.held.has(i) ? 1.35 : 1 }))

  /** Works out every face and writes the frame to the SVG. `dt` 0 draws the same moment again. */
  const paint = (now: number, dt: number) => {
    const l = live.current, ear = music.hear(), idle = now - l.touched, n = w.balls.length
    const lively = l.held.size || idle < 2.5 ? DANCE.play : DANCE.idle
    const asleep = !reduce && idle > SLEEP && !l.held.size, yawning = !reduce && idle > YAWN && !asleep
    const beat = !!ear && ear.n !== l.beat
    if (ear) l.beat = ear.n
    if (now - l.lookAt > 1.6 && !l.held.size) l.look = null
    w.balls.forEach((p, i) => {
      const h = head(p.id), dom = doms.current.get(p.id), held = l.held.has(i), v = speedOf(p)
      const touching = w.balls.some((q, j) => j !== i && Math.hypot(q.x - p.x, q.y - p.y) < 2.12 * B) && v < 200
      if (!touching) h.nearAt = -1
      else if (h.nearAt < 0) h.nearAt = now
      const finger = held ? [...l.fingers.values()].find(f => f.ball === p.id) : undefined
      const outside = !!finger && isOut(finger.at)
      h.loud = held ? Math.max(h.loud * Math.exp(-dt * 5), Math.min(1, v / 1100)) : 0
      const joined = w.bands.some(s => (s.a === i && l.held.has(s.b)) || (s.b === i && l.held.has(s.a)))
      const sings = !!ear?.plays.has(p.part), hits = sings && !h.sang
      h.sang = sings
      const mood = feeling({
        held, outside, reach: reachOf(w, i), speed: reduce ? 0 : v, sincePoke: now - h.poke, pokes: h.pokes, sinceHit: now - h.hitAt, hit: h.hit,
        near: h.nearAt < 0 ? 0 : now - h.nearAt, watching: l.held.size > 0 && !held, joined, yawning: yawning && idle > YAWN + (p.id % 4) * 0.5, asleep: asleep && idle > SLEEP + (p.id % 4) * 0.4, sings, music: !!ear, loud: h.loud,
      }, CHARACTERS[p.id % CHARACTERS.length])
      const to: Look = { ...MOODS[mood] }
      if (mood === 'sing') to.mouth = 0.25 + 0.75 * Math.min(1, h.loud * 1.4) * (0.75 + 0.25 * Math.sin(now * 26))
      else if (sings && !held && (mood === 'hum' || mood === 'watch')) { to.mouth = 0.7; to.wide = 0.65; to.smile = 0.3 }
      if (mood === 'love' && now - h.loveAt > 1.5) { h.loveAt = now + (p.id % 3) * 0.3; float('heart', p, 3) }
      if (mood === 'asleep' && now - h.loveAt > 3.4) { h.loveAt = now + (p.id % 5) * 0.3; if (p.id % 2 === 0) float('zzz', p, 4) }
      if (dt) toward(h.look, to, 1 - Math.exp(-dt * 17))
      else toward(h.look, to, 1)

      // Eyes: on the finger, else on the ball being held, else wandering, sometimes to a friend.
      const at = held ? { x: p.x + p.vx, y: p.y + p.vy } : l.held.size ? [...l.held.values()][0] : l.look
      if (at) { const dx = at.x - p.x, dy = at.y - p.y, d = Math.hypot(dx, dy) || 1, k = held ? Math.min(1, d / 700) : 1; h.tx = (dx / d) * k; h.ty = (dy / d) * k }
      else if (now > h.gazeAt) {
        h.gazeAt = now + 0.8 + Math.random() * 2.4
        const q = Math.random() < 0.45 ? w.balls[Math.floor(Math.random() * n)] : null, a = Math.random() * 7, d = q ? Math.hypot(q.x - p.x, q.y - p.y) : 0
        h.tx = q && d ? (q.x - p.x) / d : Math.random() < 0.4 ? 0 : Math.cos(a) * 0.8; h.ty = q && d ? (q.y - p.y) / d : Math.sin(a) * 0.4
      }
      const g = dt ? 1 - Math.exp(-dt * 14) : 1
      h.gx += (h.tx - h.gx) * g; h.gy += (h.ty - h.gy) * g
      let shown = h.look
      if (now > h.blinkAt) { if (now > h.blinkAt + 0.13) h.blinkAt = now + (Math.random() < 0.2 ? 0.2 : 1.6 + Math.random() * 3.4); else if (!reduce) shown = { ...h.look, open: 0.17 } }

      // Body: squash springs back, dances to the beat, and stretches along the way it flies.
      // It bobs on the beat, and pops up for each note it plays.
      if (beat && !held && ear) h.sv += 1.4 * lively
      if (hits && !held) h.sv -= 2.2 * lively
      if (dt) for (let k = 0, s = dt / 4; k < 4; k++) { h.sv += (-520 * h.sq - 13 * h.sv) * s; h.sq += h.sv * s }
      h.sq = Math.max(-0.28, Math.min(0.32, h.sq))
      const pulse = ear && !held && !reduce ? ear : null, sway = pulse ? Math.sin((pulse.n + pulse.at) * Math.PI) * (i % 2 ? 1 : -1) * 7 * lively : 0, hop = pulse ? Math.sin(pulse.at * Math.PI) * 9 * lively : 0
      const breathe = asleep ? Math.sin(now * 1.9 + p.id) * 0.03 : 0
      const age = reduce ? 1 : Math.min(1, (now - h.born) / 0.38), grow = age < 1 ? 1 + 2.7 * (age - 1) ** 3 + 1.7 * (age - 1) ** 2 : 1
      const fly = reduce || held ? 0 : Math.min(0.24, v / 7000), way = (Math.atan2(p.vy, p.vx) * 180) / Math.PI, q = h.sq + breathe, big = grow * (held ? 1.12 : 1)
      if (!dom) return
      set(dom, dom.g, 'g', { transform: `translate(${p.x.toFixed(1)} ${(p.y - hop).toFixed(1)})` })
      set(dom, dom.shadow, 'shadow', { cy: (B + (held ? 24 : 8) + hop).toFixed(1), rx: (B * (held ? 0.72 : 0.86 - hop / 120)).toFixed(1) })
      set(dom, dom.body, 'body', { transform: `rotate(${sway.toFixed(1)}) rotate(${way.toFixed(0)}) scale(${(big * (1 + fly)).toFixed(3)} ${(big * (1 - fly * 0.8)).toFixed(3)}) rotate(${(-way).toFixed(0)}) translate(0 ${(q * B * 0.8).toFixed(1)}) scale(${(1 + q).toFixed(3)} ${(1 - q).toFixed(3)})` })
      // Half the faces each frame: nobody can tell, and it halves the work.
      if (dt && (l.frame + i) % 2) return
      set(dom, dom.face, 'face', { transform: `translate(${(h.gx * 5).toFixed(1)} ${(h.gy * 4 + 1).toFixed(1)})` })
      const a = draw(shown, h.gx, h.gy, reduce ? 0 : now)
      for (const { part } of FACE) set(dom, dom.parts[part], part, a[part])
    })
    for (const s of w.bands) {
      const g = bands.current.get(s.id), a = w.balls[s.a], b = w.balls[s.b]
      if (!g || !a || !b) continue
      const d = Math.hypot(b.x - a.x, b.y - a.y), wob = l.wob.get(s.id), age = wob ? now - wob.t : 9
      const off = wob && age < 0.7 && !reduce ? wob.amp * Math.exp(-age / 0.17) * Math.sin(age * 58) : 0
      if (age > 0.7) l.wob.delete(s.id)
      setBand(g, a, b, (d / s.rest - 1) * 1.1 + (age < 0.3 ? 0.3 - age : 0), off)
    }
    // Who is in the band, and where they stand. The one being held steps up.
    if (l.held.size && l.frame % 6 === 0) music.line(line())
    if (yawning) music.rest(4)
    return asleep
  }

  /** Which balls are under which fingers, by place in the list. */
  const grip = () => {
    const l = live.current
    l.held.clear()
    for (const f of l.fingers.values()) if (f.ball !== null) { const i = w.balls.findIndex(b => b.id === f.ball); if (i >= 0) l.held.set(i, { x: f.at.x + f.grip.x, y: f.at.y + f.grip.y }) }
  }

  /** The loop runs until everyone is asleep. With reduced motion there is none: each touch draws one frame. */
  const run = () => {
    const l = live.current
    if (reduce) { paint(secs(), 0); return }
    if (l.raf) return
    l.last = secs(); l.owed = 0
    const frame = () => {
      const now = secs(), dt = Math.min(0.1, now - l.last)
      l.last = now; l.owed += dt; l.frame++
      const bumps: Bump[] = []
      grip()
      for (; l.owed >= STEP; l.owed -= STEP) tick(w, l.held, bumps)
      landed(bumps, now)
      l.trail.push(w.balls.map(b => ({ x: b.x, y: b.y })))
      if (l.trail.length > 7) l.trail.shift()
      for (const [id, f] of l.fingers) {
        if (f.ball === null) continue
        const i = w.balls.findIndex(b => b.id === f.ball)
        if (i < 0) continue
        const step = stepOf(i), loud = Math.min(1, speedOf(w.balls[i]) / 1100)
        music.play(m => m.hold(id, step, loud, pan(w.balls[i].x)))
        if (step !== f.step && loud > 0.1) { f.step = step; if (now - l.lookAt > 0.13) { l.lookAt = now; float('note', w.balls[i], step) } }
      }
      // Asleep and still: keep only a slow breath going.
      const asleep = paint(now, dt)
      l.raf = asleep && now - l.touched > SLEEP + 60 ? 0 : requestAnimationFrame(frame)
    }
    l.raf = requestAnimationFrame(frame)
  }

  useLayoutEffect(() => { paint(secs(), 0) })
  useEffect(() => {
    const l = live.current
    l.touched = secs()
    run()
    music.line(line())
    const seen = () => { if (document.hidden) { music.pause(); l.fingers.clear() } else { l.last = secs(); l.touched = secs() } }
    document.addEventListener('visibilitychange', seen)
    return () => { cancelAnimationFrame(l.raf); l.raf = 0; document.removeEventListener('visibilitychange', seen); music.play(m => m.hush()) }
  }, [])
  // ---------------------------------------------------------------- touches

  const toBoard = (e: { clientX: number; clientY: number }): Pt => {
    const box = svg.current!.getBoundingClientRect()
    return { x: ((e.clientX - box.left) / box.width) * SIZE, y: ((e.clientY - box.top) / box.height) * SIZE }
  }
  const stir = () => { live.current.touched = secs(); music.line(line()); music.start(); run() }

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    svg.current?.setPointerCapture?.(e.pointerId)
    const l = live.current, p = toBoard(e)
    grip()
    const i = nearest(w, p, l.trail[0] ?? [], l.held), b = w.balls[i], now = secs()
    stir()
    l.look = p; l.lookAt = now
    l.fingers.set(e.pointerId, { ball: b ? b.id : null, grip: b ? { x: b.x - p.x, y: b.y - p.y } : { x: 0, y: 0 }, at: p, from: p, last: p, t: now, moved: false, step: -1 })
    if (!b) return
    buzz(8)
    const h = head(b.id)
    h.sv -= 5; h.loud = 0.3
    music.play(m => m.hold(e.pointerId, stepOf(i), 0.35, pan(b.x)))
    if (reduce) { grip(); paint(now, 0) }
  }
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const l = live.current, f = l.fingers.get(e.pointerId)
    if (!f) return
    const p = toBoard(e), now = secs()
    f.at = p; l.touched = now
    if (Math.hypot(p.x - f.from.x, p.y - f.from.y) > 22) f.moved = true
    if (f.ball === null) {
      l.look = p; l.lookAt = now
      const hit = strummed(w, f.last, p)
      if (hit.length) { pluck(hit, Math.min(1, Math.hypot(p.x - f.last.x, p.y - f.last.y) / 90), p.x); f.moved = true; buzz(4) }
    } else if (reduce) {
      // No motion: the ball simply goes where the finger is.
      grip()
      const i = w.balls.findIndex(b => b.id === f.ball)
      tick(w, l.held, []); for (const b of w.balls) b.vx = b.vy = 0
      music.play(m => m.hold(e.pointerId, stepOf(i), 0.5, pan(w.balls[i].x)))
      paint(now, 0)
    } else f.grip = { x: f.grip.x * 0.9, y: f.grip.y * 0.9 }
    f.last = p
  }
  const up = (e: PointerEvent<SVGSVGElement>, lost = false) => {
    const l = live.current, f = l.fingers.get(e.pointerId), now = secs()
    if (!f) return
    l.fingers.delete(e.pointerId)
    music.play(m => m.free(e.pointerId))
    // A phone lets sound start only once a first touch ends.
    stir()
    if (f.ball === null) {
      if (lost || f.moved || now - f.t > 0.5) return
      const s = bandAt(w, f.at)
      if (s >= 0) pluck([s], 0.6, f.at.x)
      else add(f.at)
      return
    }
    const i = w.balls.findIndex(b => b.id === f.ball), b = w.balls[i]
    if (!b) return
    if (!lost && isOut(f.at)) { pop(i); return }
    if (!f.moved && now - f.t < 0.3) { b.vx = b.vy = 0; tickle(i); if (reduce) paint(now, 0); return }
    const thrown = release(w, i), h = head(b.id)
    if (reduce) { b.vx = b.vy = 0; grip(); paint(now, 0) }
    h.sv += 4
    const mine = w.bands.flatMap((s, k) => (s.a === i || s.b === i ? [k] : []))
    if (thrown) pluck(mine, Math.min(1, thrown / 2600), b.x)
    if (thrown > 1900) { react('impressed'); setMsg('Wheee! What a throw.'); buzz(20) }
    else setMsg(thrown ? 'Wheee!' : 'Nice spot. It stays right there.')
  }

  const tickle = (i: number) => {
    const b = w.balls[i], h = head(b.id), now = secs()
    h.pokes = now - h.poke < 1.1 ? h.pokes + 1 : 1; h.poke = now
    h.sv += 7
    music.play(m => m.giggle(b.part, h.pokes, pan(b.x)))
    // With no motion there is no loop to end the giggle, so draw once more when it is over.
    if (reduce) window.setTimeout(() => { if (svg.current) paint(secs(), 0) }, 850)
    if (h.pokes > 3) { setMsg('Hee hee, that tickles!'); float('heart', b, b.id) }
  }
  const add = (p: Pt) => {
    if (w.balls.length >= MOST) { setMsg('Full house! Drag a ball off the board to pop it.'); react('shrug'); return }
    const i = addBall(w, p), b = w.balls[i]
    head(b.id).sv = -3
    setGhost(false); redraw(k => k + 1); buzz(12)
    music.line(line())
    music.play(m => m.arrive(b.part, pan(b.x)))
    setMsg(w.balls.length === MOST ? `${joins(b.part)} That's everyone.` : joins(b.part))
    if (w.balls.length === MOST) react('party')
  }
  const pop = (i: number) => {
    const b = w.balls[i]
    if (w.balls.length <= 2) { b.vx = b.vy = 0; setMsg('Keep at least two!'); return }
    float('spark', b, b.id); float('spark', { x: b.x - 40, y: b.y + 30 }, b.id + 1); float('spark', { x: b.x + 40, y: b.y + 30 }, b.id + 2)
    dropBall(w, i); live.current.heads.delete(b.id); grip()
    music.line(line())
    music.play(m => m.pop(pan(b.x))); buzz(20)
    setMsg(`Pop! No more ${PARTS[b.part]}.`); redraw(k => k + 1)
  }
  const keys = (e: KeyboardEvent<SVGGElement>, id: number) => {
    const i = w.balls.findIndex(b => b.id === id), b = w.balls[i], way = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key]
    if (!b) return
    if (way) {
      const hard = e.shiftKey ? 2 : 1
      if (reduce) { const at = new Map([[i, { x: b.x + way[0] * 40 * hard, y: b.y + way[1] * 40 * hard }]]); tick(w, at, []); for (const x of w.balls) x.vx = x.vy = 0 }
      else { b.vx += way[0] * 1100 * hard; b.vy += way[1] * 1100 * hard }
      stir()
      pluck(w.bands.flatMap((s, k) => (s.a === i || s.b === i ? [k] : [])), 0.3 * hard, b.x)
    } else if (e.key === 'Enter' || e.key === ' ') { stir(); tickle(i) }
    else if (e.key === 'Delete' || e.key === 'Backspace') { stir(); pop(i) }
    else if (e.key.toLowerCase() === 'n') { stir(); add({ x: 150 + Math.random() * 700, y: 150 + Math.random() * 700 }) }
    else return
    e.preventDefault()
    if (reduce) paint(secs(), 0)
  }
  const keyed = useRef(keys)
  keyed.current = keys
  const onKey = useCallback((e: KeyboardEvent<SVGGElement>, id: number) => keyed.current(e, id), [])

  return (
    <>
      <div className="rounded-3xl bg-card p-2 shadow-[0_5px_0_var(--color-side)]">
        <div className="relative aspect-square w-full">
          <svg ref={svg} viewBox={`0 0 ${SIZE} ${SIZE}`} className="block size-full touch-none select-none overflow-visible"
            onPointerDown={down} onPointerMove={move} onPointerUp={e => up(e)} onPointerCancel={e => up(e, true)} onContextMenu={e => e.preventDefault()}>
            <rect width={SIZE} height={SIZE} fill="transparent" />
            {w.bands.map(s => <BandArt key={s.id} id={s.id} doms={bands.current} />)}
            {ghost && !reduce && <GhostTap at={HINT} />}
            {w.balls.map((b, i) => <BallArt key={b.id} id={b.id} doms={doms.current} label={ballLabel(i, b.part)} onKey={onKey} x={b.x} y={b.y} />)}
          </svg>
          <AnimatePresence>{floats.map(f => <Floating key={f.id} float={f} onDone={gone} />)}</AnimatePresence>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Mascot {...pi} size={60} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">{msg}</p>
      </div>
    </>
  )
}

// -------------------------------------------------------------------- art

/** Shows where a tap makes a ball, until the first one. */
function GhostTap({ at }: { at: Pt }) {
  return (
    <g transform={`translate(${at.x} ${at.y})`} pointerEvents="none">
      <motion.circle r={B} fill="none" stroke={PALETTE.violet[0]} strokeWidth={6} strokeDasharray="16 13" initial={{ scale: 0.9, opacity: 0.5 }} animate={{ scale: [0.9, 1.08, 0.9], opacity: [0.5, 0.9, 0.5] }} transition={{ duration: 1.6, repeat: Infinity }} />
      <path d="M0-20V20M-20 0H20" stroke={PALETTE.violet[0]} strokeWidth={9} strokeLinecap="round" />
    </g>
  )
}

/** Something small that floats up off a ball and fades. */
function Floating({ float: { id, kind, at, tone }, onDone }: { float: Float; onDone: (id: number) => void }) {
  const [face, side] = PALETTE[tone], lean = id % 2 ? 1 : -1, slow = kind === 'zzz', fast = kind === 'spark'
  return (
    <motion.svg viewBox="0 0 28 28" className="pointer-events-none absolute -ml-3.5 -mt-3.5 size-7" style={{ left: `${(at.x / SIZE) * 100}%`, top: `${(at.y / SIZE) * 100}%` }} aria-hidden="true"
      initial={{ opacity: 0, scale: 0.3, x: lean * 8, y: 0 }} animate={{ opacity: [0, 1, 1, 0], scale: fast ? 1.7 : 1, x: lean * (fast ? 4 : 24), y: fast ? 0 : -48, rotate: lean * (fast ? 60 : 14) }}
      transition={{ duration: slow ? 2.4 : fast ? 0.4 : 1, ease: 'easeOut' }} onAnimationComplete={() => onDone(id)}>
      {kind === 'note' && <g stroke={side}><path d="M10 22V6l10-2.5v16" fill="none" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" /><ellipse cx={7.2} cy={22.4} rx={4.4} ry={3.4} fill={face} strokeWidth={1.6} /><ellipse cx={17.2} cy={19} rx={4.4} ry={3.4} fill={face} strokeWidth={1.6} /></g>}
      {kind === 'heart' && <path d="M14 24C2 15 2 6 8.500 5 12 4.500 14 8 14 9.500 14 8 16 4.500 19.500 5 26 6 26 15 14 24Z" fill={PALETTE.coral[0]} stroke={PALETTE.coral[1]} strokeWidth={1.6} />}
      {kind === 'zzz' && <path d="M5 13h8L5 23h8M16 5h6l-6 8h6" fill="none" stroke={PALETTE.lilac[1]} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />}
      {kind === 'spark' && <path d="M14 1l3 10 10 3-10 3-3 10-3-10L1 14l10-3Z" fill={PALETTE.sun[0]} />}
    </motion.svg>
  )
}
