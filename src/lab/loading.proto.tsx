import { useState } from 'react'
import { PageTitle, Btn, Chip } from '../components/ui'

/**
 * Loading screen ideas (prototype, dev only: /lab/loading).
 *
 * Every idea here is plain HTML + CSS keyframes on purpose: a real loading
 * screen has to live in index.html and paint before the JS bundle has even
 * downloaded, so it can't use React, motion/react or the app's fonts. What you
 * see here is what could be pasted into index.html almost as-is.
 */

const CSS = `
.ld{position:relative;display:grid;place-items:center;height:440px;border-radius:28px;background:var(--color-bg);overflow:hidden;border:2px solid var(--color-line)}
.ld-word{font-family:var(--font-display);font-weight:700;font-size:44px;letter-spacing:.5px;display:flex;gap:2px;color:var(--color-ink)}
.ld-word span{display:inline-block}
.ld-sub{font-family:var(--font-sans);font-weight:700;color:var(--color-muted);font-size:14px;margin-top:6px;text-align:center}
@media (prefers-reduced-motion: reduce){.ld *{animation-duration:0s!important;animation-iteration-count:1!important}}

/* A. Pi wakes up */
@keyframes a-hop{0%{transform:translateY(40px) scale(.6);opacity:0}35%{transform:translateY(-18px) scale(1.06,.94);opacity:1}50%{transform:translateY(0) scale(.94,1.06)}62%,100%{transform:translateY(0) scale(1)}}
@keyframes a-lid{0%,55%{transform:scaleY(1)}62%{transform:scaleY(0)}70%{transform:scaleY(1)}78%{transform:scaleY(0)}100%{transform:scaleY(0)}}
@keyframes a-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
@keyframes a-drop{0%{transform:translateY(-60px) rotate(-12deg);opacity:0}60%{transform:translateY(6px) rotate(4deg);opacity:1}80%{transform:translateY(-3px)}100%{transform:translateY(0) rotate(0);opacity:1}}
@keyframes a-dot{0%,80%,100%{transform:scale(.4);opacity:.3}40%{transform:scale(1);opacity:1}}
.a-pi{animation:a-hop 1.2s cubic-bezier(.3,.8,.4,1) both}
.a-pi svg{animation:a-bob 1.6s 1.2s ease-in-out infinite}
.a-lid{transform-origin:52px 56px;animation:a-lid 1.6s ease-in-out both}
.a-word span{opacity:0;animation:a-drop .55s cubic-bezier(.3,1.5,.5,1) both}
.a-dots{display:flex;gap:8px;justify-content:center;margin-top:14px}
.a-dots i{width:10px;height:10px;border-radius:99px;animation:a-dot 1.2s ease-in-out infinite}

/* B. Slide into place */
@keyframes b-in{0%{transform:translate(var(--x),var(--y)) rotate(var(--r))}70%{transform:translate(0,0) rotate(0) scale(1.08)}85%{transform:translate(0,-6px) scale(.97)}100%{transform:none}}
@keyframes b-home{0%,100%{box-shadow:0 6px 0 var(--s)}50%{box-shadow:0 2px 0 var(--s);transform:translateY(4px)}}
.b-row{display:flex;gap:8px}
.b-t{width:54px;height:62px;border-radius:16px;display:grid;place-items:center;font-family:var(--font-display);font-weight:700;font-size:32px;color:#2a1f5c;box-shadow:0 6px 0 var(--s);animation:b-in .7s var(--d) cubic-bezier(.3,.8,.4,1) both}
.b-t.home{animation:b-in .7s var(--d) cubic-bezier(.3,.8,.4,1) both, b-home .25s calc(var(--d) + .7s) ease-out}
.b-bar{width:220px;height:12px;border-radius:99px;background:var(--color-soft);border:2px solid var(--color-line);margin:22px auto 0;overflow:hidden}
.b-bar i{display:block;height:100%;width:100%;background:#22c493;border-radius:99px;transform-origin:left;animation:b-fill 2.2s ease-out both}
@keyframes b-fill{from{transform:scaleX(0)}to{transform:scaleX(1)}}

/* C. Glow ripple */
@keyframes c-glow{0%,100%{background:var(--color-card);box-shadow:0 4px 0 var(--color-side);transform:translateY(0)}18%{background:var(--c);box-shadow:0 0 22px var(--c),0 2px 0 var(--color-side);transform:translateY(2px)}40%{background:var(--color-card);box-shadow:0 4px 0 var(--color-side);transform:translateY(0)}}
.c-grid{display:grid;grid-template-columns:repeat(5,40px);gap:8px}
.c-grid i{width:40px;height:40px;border-radius:12px;background:var(--color-card);box-shadow:0 4px 0 var(--color-side);animation:c-glow 2s var(--d) ease-in-out infinite}

/* D. Counting pi */
@keyframes d-spin{to{transform:rotate(360deg)}}
@keyframes d-digit{from{opacity:0;transform:translateY(10px) scale(.5)}to{opacity:1;transform:none}}
.d-ring{width:150px;height:150px;border-radius:99px;border:10px solid var(--color-line);border-top-color:#7b61ff;border-right-color:#ff8fb8;animation:d-spin 1.1s cubic-bezier(.6,.1,.4,.9) infinite;position:absolute}
.d-core{width:150px;height:150px;display:grid;place-items:center;position:relative}
.d-num{font-family:var(--font-display);font-weight:700;font-size:30px;color:var(--color-ink);margin-top:22px;font-variant-numeric:tabular-nums;height:40px}
.d-num span{display:inline-block;animation:d-digit .25s var(--d) cubic-bezier(.3,1.5,.5,1) both}

/* E. Fact card */
@keyframes e-card{from{opacity:0;transform:translateY(16px) scale(.96)}to{opacity:1;transform:none}}
.e-card{max-width:300px;margin-top:22px;padding:14px 16px;border-radius:20px;background:var(--color-card);box-shadow:0 5px 0 var(--color-side);font-family:var(--font-sans);font-weight:700;color:var(--color-body);font-size:15px;line-height:1.35;animation:e-card .5s .4s cubic-bezier(.3,1.3,.5,1) both}
.e-card b{display:block;font-family:var(--font-display);color:#7b61ff;font-size:12px;letter-spacing:1px;text-transform:uppercase;margin-bottom:4px}
`

const PI_BODY = 'M20 54c-8-22 10-42 32-42s40 20 32 42c-4 14-16 24-32 24S24 68 20 54z'

function Pi({ size = 120, eyesClosedFirst = false }: { size?: number; eyesClosedFirst?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 104 104" aria-hidden>
      <path d={PI_BODY} fill="#ff8fb8" />
      <circle cx="40" cy="56" r="9" fill="#fff" /><circle cx="64" cy="56" r="9" fill="#fff" />
      <circle cx="42" cy="57" r="4.5" fill="#2a1f5c" /><circle cx="66" cy="57" r="4.5" fill="#2a1f5c" />
      {eyesClosedFirst && <g className="a-lid"><rect x="30" y="46" width="20" height="19" rx="9" fill="#ff8fb8" /><rect x="54" y="46" width="20" height="19" rx="9" fill="#ff8fb8" /></g>}
      <path d="M44 68q8 7 16 0" fill="none" stroke="#2a1f5c" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  )
}

const WORD = 'MathMe'.split('')
const CANDY = ['#7b61ff', '#ff8fb8', '#ffc83d', '#22c493', '#6fd3ff', '#ffa76b']
const SIDE = ['#4a2fc4', '#d65a8a', '#d99a00', '#138a66', '#2a9fd6', '#d6702e']

function WakeUp() {
  return (
    <div className="text-center">
      <div className="a-pi"><Pi eyesClosedFirst /></div>
      <div className="ld-word a-word justify-center">
        {WORD.map((c, i) => <span key={i} style={{ animationDelay: `${1 + i * 0.07}s`, color: i >= 4 ? '#7b61ff' : undefined }}>{c}</span>)}
      </div>
      <div className="a-dots">{CANDY.slice(0, 3).map((c, i) => <i key={i} style={{ background: c, animationDelay: `${1.5 + i * 0.15}s` }} />)}</div>
    </div>
  )
}

// Where each letter starts, in tile widths/heights: a scrambled board that slides home.
const FROM = [[3, 1, 8], [-1, -1, -10], [2, 0, 6], [-3, 1, -6], [1, -1, 10], [-2, 0, -4]]
function SlideHome() {
  return (
    <div className="text-center">
      <div className="b-row">
        {WORD.map((c, i) => (
          <div key={i} className="b-t home" style={{ background: CANDY[i], ['--s' as string]: SIDE[i], ['--x' as string]: `${FROM[i][0] * 62}px`, ['--y' as string]: `${FROM[i][1] * 70}px`, ['--r' as string]: `${FROM[i][2]}deg`, ['--d' as string]: `${0.15 + i * 0.12}s` }}>{c}</div>
        ))}
      </div>
      <div className="b-bar"><i /></div>
      <p className="ld-sub">Shuffling the tiles…</p>
    </div>
  )
}

function GlowRipple() {
  // Delay grows with the Manhattan distance from the centre, so the light spreads like a pressed Glow cell.
  return (
    <div className="text-center">
      <div className="c-grid">
        {Array.from({ length: 25 }, (_, k) => {
          const r = Math.floor(k / 5), c = k % 5, d = Math.abs(r - 2) + Math.abs(c - 2)
          return <i key={k} style={{ ['--d' as string]: `${d * 0.12}s`, ['--c' as string]: CANDY[d % CANDY.length] }} />
        })}
      </div>
      <div className="ld-word mt-6 justify-center" style={{ fontSize: 34 }}>Math<span style={{ color: '#7b61ff' }}>Me</span></div>
    </div>
  )
}

const PI_DIGITS = '3.14159265'.split('')
function CountingPi() {
  return (
    <div className="grid place-items-center">
      <div className="d-core"><div className="d-ring" /><Pi size={96} /></div>
      <div className="d-num">{PI_DIGITS.map((c, i) => <span key={i} style={{ ['--d' as string]: `${0.2 + i * 0.18}s` }}>{c}</span>)}</div>
      <p className="ld-sub">Counting to π…</p>
    </div>
  )
}

function FactCard() {
  return (
    <div className="grid place-items-center">
      <div className="a-pi"><Pi size={92} eyesClosedFirst /></div>
      <div className="ld-word" style={{ fontSize: 34 }}>Math<span style={{ color: '#7b61ff' }}>Me</span></div>
      <div className="e-card"><b>While you wait</b>Add any two odd numbers and you always get an even one. Can you see why?</div>
    </div>
  )
}

const IDEAS = [
  { id: 'wake', label: 'A. Pi wakes up', C: WakeUp, note: 'Pi hops in eyes-closed, blinks awake, the wordmark drops in letter by letter with a bounce, three candy dots pulse. Friendly, on-brand, ~1.2s to the "awake" beat.' },
  { id: 'slide', label: 'B. Slide home', C: SlideHome, note: 'Scrambled candy tiles slide back into M-a-t-h-M-e, each pressing down as it lands (like a solved Slide board). A mint bar fills underneath. Says "puzzles" before the app even loads.' },
  { id: 'glow', label: 'C. Glow ripple', C: GlowRipple, note: 'A 5×5 Glow board where light spreads from the centre by Manhattan distance, in candy colours. Loops cleanly, so it suits slow networks best.' },
  { id: 'pi', label: 'D. Counting π', C: CountingPi, note: 'Pi sits inside a violet/pink spinner while the digits of π tick in one by one: the progress readout is itself a bit of maths.' },
  { id: 'fact', label: 'E. Fact card', C: FactCard, note: 'Pi + wordmark with a "While you wait" card holding a one-line maths curiosity (rotating from a small list). Can be layered on any of the others.' },
] as const

export default function LoadingProto() {
  const [id, setId] = useState<string>('wake')
  const [run, setRun] = useState(0)
  const idea = IDEAS.find(i => i.id === id)!
  return (
    <div>
      <style>{CSS}</style>
      <PageTitle title="Loading screen" sub="Ideas for the first paint, before the app has loaded." back="/lab" />
      <div className="mb-4 flex flex-wrap gap-2">
        {IDEAS.map(i => <Chip key={i.id} on={i.id === id} onClick={() => { setId(i.id); setRun(r => r + 1) }}>{i.label}</Chip>)}
      </div>
      <div className="ld" key={`${id}-${run}`} data-testid="stage"><idea.C /></div>
      <p className="mt-3 font-semibold text-body">{idea.note}</p>
      <Btn tone="white" className="mt-4" onClick={() => setRun(r => r + 1)}>Replay</Btn>
    </div>
  )
}
