/**
 * Draws the still pictures of Pi and Ip that the app shows before (or instead
 * of) the live ones: both face sheets, Home by day and by night, and the
 * opening. Needs `npm run dev` running and Playwright with Chromium.
 *
 *     node src/lab/blender/pictures.mjs
 */
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const { chromium } = createRequire(import.meta.url)('playwright')
const OUT = fileURLToPath(new URL('../../components/buddies/', import.meta.url)), URL_ = process.env.APP ?? 'http://localhost:5173'

const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage()
p.on('pageerror', e => { console.error(e); process.exitCode = 1 })
await p.goto(URL_ + '/stats')
const made = await p.evaluate(async () => {
  const at = '/src/components/buddies/'
  const { SoloShow, HomeShow, MeetShow } = await import(/* @vite-ignore */ at + 'shows.ts'), { FACES, COLS } = await import(/* @vite-ignore */ at + 'faces.ts'), { loadModels } = await import(/* @vite-ignore */ at + 'painter.ts')
  await loadModels(at + 'buddies.bin', true)
  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }), run = (s, t) => { for (let k = 0; k < t * 60; k++) s.update(1 / 60) }
  const shot = (s, w, h) => { const c = canvas(w, h), x = c.getContext('2d'); s.draw(x, w, h); return x }, out = {}, save = (name, x, q) => { out[name] = x.canvas.toDataURL('image/webp', q) }
  // Drawn at twice the size and halved, for smooth edges. The same picture on black and on white tells how see-through each dot is.
  const N = 224
  for (const who of ['pi', 'ip']) {
    const sheet = canvas(COLS * N, Math.ceil(FACES.length / COLS) * N).getContext('2d')
    FACES.forEach((f, i) => {
      const on = back => { const s = new SoloShow(who, back); s.pi.calm = true; s.feel(f); run(s, 0.5); return shot(s, N * 2, N * 2).getImageData(0, 0, N * 2, N * 2) }, k = on('#000000'), w = on('#ffffff'), d = k.data, e = w.data
      for (let j = 0; j < d.length; j += 4) { const a = 255 - (e[j] - d[j] + e[j + 1] - d[j + 1] + e[j + 2] - d[j + 2]) / 3; for (const c of [0, 1, 2]) d[j + c] = a > 3 ? Math.min(255, (d[j + c] * 255) / a) : 0; d[j + 3] = a > 3 ? a : 0 }
      const c = canvas(N * 2, N * 2); c.getContext('2d').putImageData(k, 0, 0); sheet.imageSmoothingQuality = 'high'; sheet.drawImage(c, (i % COLS) * N, Math.floor(i / COLS) * N, N, N)
    })
    save(`${who}-faces.webp`, sheet, 0.82)
  }
  for (const dark of [false, true]) { const s = new HomeShow('hello'); s.dark = dark; run(s, 1.1); save(`home-${dark ? 'night' : 'day'}.webp`, shot(s, 1080, 576), 0.78) }
  const m = new MeetShow(); run(m, 3); m.go(1); run(m, 5); m.go(2); run(m, 1.2); save('meet.webp', shot(m, 780, 1000), 0.75)
  return out
})
for (const [name, url] of Object.entries(made)) { const f = Buffer.from(url.split(',')[1], 'base64'); writeFileSync(OUT + name, f); console.log(name, Math.round(f.length / 1024), 'KB') }
await b.close()
