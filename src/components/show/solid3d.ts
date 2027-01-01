/**
 * Real 3D with nothing installed (route E in docs/feel/kit.md): solids, one
 * sun, real shadows and a true camera, on WebGL 2. x goes right, y up, z
 * towards you. A scene draws every solid each frame through a Brush; the
 * Painter keeps the list and paints it all at once.
 *
 * One painter serves the whole app. It paints out of sight and the picture is
 * copied to the canvas on the page, so any number of stages share one graphics
 * context, and words and rings can be drawn on top as usual.
 */
export type V3 = readonly [number, number, number]
export type Mat = Float32Array
export const I: Mat = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
export function mul(a: Mat, b: Mat): Mat { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o }
export const move = (x: number, y: number, z: number): Mat => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1])
export const size = (x: number, y = x, z = x): Mat => new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1])
export const turnX = (a: number): Mat => { const s = Math.sin(a), c = Math.cos(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]) }
export const turnY = (a: number): Mat => { const s = Math.sin(a), c = Math.cos(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]) }
export const turnZ = (a: number): Mat => { const s = Math.sin(a), c = Math.cos(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]) }
/** A place inside another: moved, then turned (y, x, z), then sized. */
export function put(p: Mat, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx): Mat {
  let m = mul(p, move(x, y, z))
  if (ry) m = mul(m, turnY(ry)); if (rx) m = mul(m, turnX(rx)); if (rz) m = mul(m, turnZ(rz))
  return sx === 1 && sy === 1 && sz === 1 ? m : mul(m, size(sx, sy, sz))
}
export const spotOf = (m: Mat, x = 0, y = 0, z = 0): V3 => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }

// ---------- solids ----------

interface Geo { v: number[]; i: number[] }
/** Turns every triangle to face the way its corners say is out. */
function outward(g: Geo): Geo {
  const at = (k: number): V3 => [g.v[k * 6], g.v[k * 6 + 1], g.v[k * 6 + 2]], way = (k: number): V3 => [g.v[k * 6 + 3], g.v[k * 6 + 4], g.v[k * 6 + 5]]
  for (let t = 0; t < g.i.length; t += 3) {
    const [a, b, c] = [g.i[t], g.i[t + 1], g.i[t + 2]], n = cross(sub(at(b), at(a)), sub(at(c), at(a))), o = way(a).map((x, k) => x + way(b)[k] + way(c)[k]) as unknown as V3
    if (dot(n, o) < 0) { g.i[t + 1] = c; g.i[t + 2] = b }
  }
  return g
}
function grid(g: Geo, nu: number, nv: number, f: (u: number, v: number) => readonly [V3, V3]) {
  const s = g.v.length / 6
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [p, n] = f(i, j); g.v.push(...p, ...n) }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = s + j * (nu + 1) + i, b = a + 1, c = a + nu + 1; g.i.push(a, b, c, b, c + 1, c) }
}
/** A box with round edges, half sizes given. */
function boxGeo(hx: number, hy: number, hz: number, r: number): Geo {
  const g: Geo = { v: [], i: [] }, N = 5, k: [number, number][] = []
  for (let i = N; i >= 0; i--) k.push([-Math.tan((i / N) * (Math.PI / 4)), -1]); for (let i = 0; i <= N; i++) k.push([Math.tan((i / N) * (Math.PI / 4)), 1])
  const c = [hx - r, hy - r, hz - r]
  for (const ax of [0, 1, 2]) for (const s of [-1, 1]) grid(g, k.length - 1, k.length - 1, (u, v) => {
    const d = [0, 0, 0], q = [0, 0, 0], b = (ax + 1) % 3, e = (ax + 2) % 3
    d[ax] = s; d[b] = k[u][0]; d[e] = k[v][0]; q[ax] = s; q[b] = k[u][1]; q[e] = k[v][1]
    const n = unit(d as unknown as V3)
    return [[q[0] * c[0] + n[0] * r, q[1] * c[1] + n[1] * r, q[2] * c[2] + n[2] * r], n]
  })
  return outward(g)
}
/** A line of [radius, height] points spun round the y axis. `sharp` keeps its corners. */
function spunGeo(pts: readonly (readonly [number, number])[], sharp = false, seg = 28): Geo {
  const g: Geo = { v: [], i: [] }, way = (a: readonly [number, number], b: readonly [number, number]) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l] as const }
  for (let k = 0; k + 1 < pts.length; k++) {
    const mid = way(pts[k], pts[k + 1]), a = sharp || !k ? mid : way(pts[k - 1], pts[k]), b = sharp || k + 2 >= pts.length ? mid : way(pts[k + 1], pts[k + 2])
    grid(g, seg, 1, (u, v) => { const t = (u / seg) * Math.PI * 2, [r, y] = pts[k + v], w = v ? b : a, n = unit([(mid[0] + w[0]) * Math.cos(t), mid[1] + w[1], (mid[0] + w[0]) * Math.sin(t)]); return [[r * Math.cos(t), y, r * Math.sin(t)], n] })
  }
  return outward(g)
}
/** A flat shape with a thickness, seen from its middle. */
function cutGeo(pts: readonly (readonly [number, number])[], h: number): Geo {
  const g: Geo = { v: [], i: [] }
  for (const s of [-1, 1]) { const o = g.v.length / 6; g.v.push(0, 0, s * h, 0, 0, s); pts.forEach(([x, y]) => g.v.push(x, y, s * h, 0, 0, s)); pts.forEach((_, i) => g.i.push(o, o + 1 + i, o + 1 + ((i + 1) % pts.length))) }
  pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length], n = unit([b[1] - a[1], a[0] - b[0], 0]), out = n[0] * (a[0] + b[0]) + n[1] * (a[1] + b[1]) < 0 ? [-n[0], -n[1], 0] : n, o = g.v.length / 6; for (const [q, z] of [[a, -h], [b, -h], [b, h], [a, h]] as const) g.v.push(q[0], q[1], z, ...out); g.i.push(o, o + 1, o + 2, o, o + 2, o + 3) })
  return outward(g)
}
/** A bent rod: part of a ring of radius 1, `a` radians to each side of straight down. */
function rodGeo(a: number, r: number): Geo {
  const g: Geo = { v: [], i: [] }
  grid(g, 14, 8, (u, v) => { const t = -Math.PI / 2 + ((u / 14) * 2 - 1) * a, q = (v / 8) * Math.PI * 2, n: V3 = [Math.cos(t) * Math.cos(q), Math.sin(t) * Math.cos(q), Math.sin(q)]; return [[Math.cos(t) + n[0] * r, Math.sin(t) + n[1] * r, n[2] * r], n] })
  return outward(g)
}
const arc = (from: number, to: number, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return [Math.max(0, Math.cos(a)), Math.sin(a)] as const })
const STAR = Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.5 : 1; return [Math.cos(a) * r, Math.sin(a) * r] as const })

/** The name of a solid. The same name is only ever built once. */
export type Solid = string
const made = new Map<Solid, () => Geo>([
  ['ball', () => spunGeo(arc(-Math.PI / 2, Math.PI / 2, 16))], ['lid', () => spunGeo(arc(0, Math.PI / 2, 9))],
  ['cone', () => spunGeo([[1, 0], [0.62, 0.45], [0.22, 0.9], [0, 1]])], ['can', () => spunGeo([[0, 0], [0.94, 0], [1, 0.06], [1, 0.94], [0.94, 1], [0, 1]], true)],
  ['star', () => cutGeo(STAR, 0.22)], ['smile', () => rodGeo(1, 0.16)],
])
export const box = (hx: number, hy: number, hz: number, r = 0.1): Solid => { const k = `b${hx},${hy},${hz},${r}`; if (!made.has(k)) made.set(k, () => boxGeo(hx, hy, hz, Math.min(r, hx, hy, hz))); return k }
export const spun = (name: string, pts: readonly (readonly [number, number])[], sharp = false): Solid => { if (!made.has(name)) made.set(name, () => spunGeo(pts, sharp)); return name }
export const cut = (name: string, pts: readonly (readonly [number, number])[], h: number): Solid => { if (!made.has(name)) made.set(name, () => cutGeo(pts, h)); return name }

// ---------- painting ----------

const VS = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 q; uniform mat4 M,VP,LP; uniform vec4 K; out vec3 w,n; out vec4 l; out float k;
void main(){ vec4 a=M*vec4(p,1.); w=a.xyz; k=dot(K,vec4(p,1.)); vec3 x=M[0].xyz,y=M[1].xyz,z=M[2].xyz; n=mat3(cross(y,z),cross(z,x),cross(x,y))*q; l=LP*vec4(w+normalize(n)*.03,1.); gl_Position=VP*a; }`
const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow; in vec3 w,n; in vec4 l; in float k; out vec4 o;
uniform vec3 C,E,L,SUN,SKY,FLOOR,FOG,IN; uniform vec4 U; uniform vec2 R; uniform sampler2DShadow D;
void main(){
  if(k<R.x||k>R.y) discard;
  bool in_=!gl_FrontFacing; vec3 N=normalize(n), c=C; vec3 V=normalize(E-w);
  if(in_){ if(U.w>.5){ c=IN; N=normalize(vec3(.35,.45,.8)); } else N=-N; }
  vec3 s=l.xyz/l.w*.5+.5; float sh=0.; for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++) sh+=texture(D,vec3(s.xy+vec2(i,j)*.0011,s.z-.0012)); sh/=9.; if(s.x<0.||s.x>1.||s.y<0.||s.y>1.||s.z>1.) sh=1.;
  float d=dot(N,L), lit=smoothstep(-.12,.75,d)*mix(.12,1.,sh);
  c=c*c*(c*.3+.7); vec3 r=c*(mix(FLOOR,SKY,N.y*.5+.5)+SUN*lit);
  float g=pow(max(dot(N,normalize(L+V)),0.),46.)*U.x*sh; r+=SUN*g*.55+c*pow(1.-max(dot(N,V),0.),3.)*.5*SKY;
  r=mix(r,c*1.35,U.y); r=mix(r,FOG*FOG,smoothstep(15.,34.,length(E-w))*(1.-U.y)); o=vec4(sqrt(min(r,vec3(1.))),1.)*U.z;
}`
const SV = `#version 300 es
layout(location=0) in vec3 p; uniform mat4 M,LP; uniform vec4 K; out float k; void main(){ k=dot(K,vec4(p,1.)); gl_Position=LP*M*vec4(p,1.); }`
const SF = `#version 300 es
precision mediump float; in float k; uniform vec2 R; out vec4 o; void main(){ if(k<R.x||k>R.y) discard; o=vec4(1.); }`
const BV = `#version 300 es
out float y; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); y=p.y*.5+.5; gl_Position=vec4(p,.9999,1.); }`
const BF = `#version 300 es
precision mediump float; in float y; uniform vec3 A,B; out vec4 o; void main(){ o=vec4(mix(B,A,smoothstep(.35,1.,y)),1.); }`

const seenRgb = new Map<string, V3>()
export function rgb(hex: string): V3 { let v = seenRgb.get(hex); if (!v) { const n = parseInt(hex.slice(1), 16); v = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; seenRgb.set(hex, v) } return v }
export const mix = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
/** How many places from the middle to the edge a bend is given at. */
export const BENDS = 12
export interface Finish { /** Frosted glass, like glass from the beach: a light behind it shines through. The models' painter only. */ glass?: boolean; /** Water, lying flat: the time in seconds moves its waves, and it mirrors the sky and the sun. The models' painter only. */ sea?: number; /** Paper or a shade: a lamp behind it shines through. */ thin?: boolean; /** Hangs the flat model `drape` as a curtain: how wide (1 is flat out), how far the hem trails, the time, how tightly it's tied. */ hang?: readonly [number, number, number, number]; /** 0 matt to 1 wet. */ shine?: number; /** 0 lit by the sun, 1 lit from inside. */ glow?: number; shadow?: boolean; alpha?: number; /** A picture laid over it (loadPicture in buddies/painter.ts): which one, how many units it covers, where it starts, and whether only what faces up shows it. */ pic?: { name: string; size: number; at: readonly [number, number]; top?: boolean }; /** Bends a round, soft model whose middle is at 0 and edge at 1: how far it hangs at BENDS even steps outwards and one past them, and which way (x, z) its ends trail and how far. The models' painter only (buddies/painter.ts). */ bend?: { hang: Float32Array; trail: V3 }; /** Shows only what lies between two distances along `by` (a row over the solid's own space). */ slice?: { by: readonly [number, number, number, number]; from: number; to: number; inside: V3 } }
interface Item extends Finish { s: Solid; m: Mat; c: V3 }
/** The light. `spot` keeps the sun to one cone, `wide` radians from its middle to its edge; up to eight `lamps` light what is within their reach. Only models made in Blender show either (buddies/painter.ts). */
export interface Mood { sun: V3; sky: V3; floor: V3; top: V3; low: V3; light: V3; spot?: { at: V3; to: V3; wide: number }; /** A picture the sun shines through on its way down, such as leaves or a window (loadPicture): how wide it is, where on the ground it starts (in pictures), and how dark its shadow is, 0 to 1. The models' painter only. */ gobo?: { name: string; size: number; at: readonly [number, number]; strong: number }; /** How far from the camera things begin to fade into `low`, and where they are gone. The models' painter only. */ haze?: readonly [number, number]; lamps?: readonly { at: V3; colour: V3; reach: number }[]; /** No backdrop: whatever the page has behind the canvas shows through (the cast's painter only). */ clear?: boolean }

/** The camera: where a point of the scene is on the picture, and back again for a finger. */
export class Lens {
  vp: Mat = I
  private inv = { eye: [0, 0, 0] as V3, right: [1, 0, 0] as V3, up: [0, 1, 0] as V3, way: [0, 0, -1] as V3, k: 1, aspect: 1 }
  get eye() { return this.inv.eye }
  /** Looks at a point from a distance, turned by yaw and raised by pitch. */
  look(at: V3, yaw: number, pitch: number, far: number, fov: number, aspect: number, roll = 0) {
    const back: V3 = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], eye: V3 = [at[0] + back[0] * far, at[1] + back[1] * far, at[2] + back[2] * far]
    const r0 = unit(cross([0, 1, 0], back)), u0 = cross(back, r0), c = Math.cos(roll), s = Math.sin(roll), right = r0.map((x, i) => x * c + u0[i] * s) as unknown as V3, up = u0.map((x, i) => x * c - r0[i] * s) as unknown as V3
    const k = 1 / Math.tan(fov / 2), n = 1, f = 60, view = new Float32Array([right[0], up[0], back[0], 0, right[1], up[1], back[1], 0, right[2], up[2], back[2], 0, -dot(right, eye), -dot(up, eye), -dot(back, eye), 1])
    this.vp = mul(new Float32Array([k / aspect, 0, 0, 0, 0, k, 0, 0, 0, 0, -(f + n) / (f - n), -1, 0, 0, (-2 * f * n) / (f - n), 0]), view)
    this.inv = { eye, right, up, way: [-back[0], -back[1], -back[2]], k, aspect }
  }
  /** Where a point of the scene is on the canvas, from 0 to 1, and how big one unit is there as a share of its height. */
  see(p: V3) { const m = this.vp, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return { x: ((m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w) * 0.5 + 0.5, y: 0.5 - ((m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w) * 0.5, s: this.inv.k / w / 2 } }
  /** The point under a finger, on the plane through `p` that faces the camera. */
  under(x: number, y: number, p: V3): V3 {
    const { eye, right, up, way, k, aspect } = this.inv, a = ((x * 2 - 1) * aspect) / k, b = (1 - y * 2) / k, t = dot(sub(p, eye), way)
    return [0, 1, 2].map(i => eye[i] + (way[i] + right[i] * a + up[i] * b) * t) as unknown as V3
  }
}

/** What a scene draws with. The Painter is one; a test can be another. */
export interface Brush { draw(s: Solid, m: Mat, c: V3 | string, f?: Finish): void }

export class Painter implements Brush {
  readonly cv: HTMLCanvasElement
  private readonly gl: WebGL2RenderingContext
  private readonly main: WebGLProgram; private readonly dark: WebGLProgram; private readonly sky: WebGLProgram
  private readonly fb: WebGLFramebuffer; private readonly tex: WebGLTexture
  private readonly meshes = new Map<Solid, { a: WebGLVertexArrayObject; n: number }>()
  private readonly locs = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>()
  private list: Item[] = []
  private readonly SIZE = 1536
  constructor(cv: HTMLCanvasElement) {
    const gl = cv.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' })
    if (!gl) throw new Error('no WebGL 2')
    this.gl = gl; this.cv = cv
    const prog = (v: string, f: string) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) { const h = gl.createShader(t)!; gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(h) ?? 'shader'); gl.attachShader(p, h) } gl.linkProgram(p); this.locs.set(p, new Map()); return p }
    this.main = prog(VS, FS); this.dark = prog(SV, SF); this.sky = prog(BV, BF)
    this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, this.SIZE, this.SIZE)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    this.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.tex, 0); gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }
  private u(p: WebGLProgram, name: string) { const m = this.locs.get(p)!; if (!m.has(name)) m.set(name, this.gl.getUniformLocation(p, name)); return m.get(name)! }
  private mesh(s: Solid) {
    let m = this.meshes.get(s)
    if (!m) {
      const gl = this.gl, g = made.get(s)!(), a = gl.createVertexArray()
      gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(g.v), gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(g.i), gl.STATIC_DRAW)
      for (const k of [0, 1]) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 24, k * 12) }
      m = { a, n: g.i.length }; this.meshes.set(s, m)
    }
    return m
  }
  draw(s: Solid, m: Mat, c: V3 | string, f?: Finish) { this.list.push({ s, m, c: typeof c === 'string' ? rgb(c) : c, ...f }) }
  flush(lens: Lens, w: number, h: number, mood: Mood) {
    // The picture only ever grows: two stages of different sizes would otherwise make a new one every frame.
    if (this.cv.width < w) this.cv.width = w
    if (this.cv.height < h) this.cv.height = h
    const gl = this.gl, L = unit(mood.light), r = unit(cross([0, 1, 0], L)), up = cross(L, r), S = 1 / 6.4, Z = 1 / 14, c: V3 = [0, 0.8, -0.6]
    const LP = new Float32Array([r[0] * S, up[0] * S, -L[0] * Z, 0, r[1] * S, up[1] * S, -L[1] * Z, 0, r[2] * S, up[2] * S, -L[2] * Z, 0, -dot(r, c) * S, -dot(up, c) * S, dot(L, c) * Z, 1])
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, this.SIZE, this.SIZE); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(this.dark); gl.uniformMatrix4fv(this.u(this.dark, 'LP'), false, LP)
    const one = (p: WebGLProgram, i: Item) => { const q = i.slice; gl.uniformMatrix4fv(this.u(p, 'M'), false, i.m); gl.uniform4fv(this.u(p, 'K'), q?.by ?? [0, 0, 0, 0]); gl.uniform2f(this.u(p, 'R'), q?.from ?? -1, q?.to ?? 1); const g = this.mesh(i.s); gl.bindVertexArray(g.a); return g.n }
    for (const i of this.list) if (i.shadow !== false) gl.drawElements(gl.TRIANGLES, one(this.dark, i), gl.UNSIGNED_SHORT, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.useProgram(this.sky); gl.depthMask(false); gl.uniform3fv(this.u(this.sky, 'A'), mood.top); gl.uniform3fv(this.u(this.sky, 'B'), mood.low); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true)
    const p = this.main
    gl.useProgram(p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform1i(this.u(p, 'D'), 0); gl.uniformMatrix4fv(this.u(p, 'VP'), false, lens.vp); gl.uniformMatrix4fv(this.u(p, 'LP'), false, LP)
    for (const [k, v] of [['E', lens.eye], ['L', L], ['SUN', mood.sun], ['SKY', mood.sky], ['FLOOR', mood.floor], ['FOG', mood.low]] as const) gl.uniform3fv(this.u(p, k), v)
    const paint = (i: Item) => { gl.uniform3fv(this.u(p, 'C'), i.c); gl.uniform4f(this.u(p, 'U'), i.shine ?? 0.35, i.glow ?? 0, i.alpha ?? 1, i.slice ? 1 : 0); gl.uniform3fv(this.u(p, 'IN'), i.slice?.inside ?? i.c); gl.drawElements(gl.TRIANGLES, one(p, i), gl.UNSIGNED_SHORT, 0) }
    for (const i of this.list) if (i.alpha === undefined) paint(i)
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false)
    for (const i of this.list) if (i.alpha !== undefined) paint(i)
    gl.depthMask(true); this.list = []
  }
}

let one: Painter | null | undefined
/** The app's painter, or null where there is no WebGL 2. Made on first use, and again if the graphics card dropped it. */
export function painter(): Painter | null {
  if (one !== undefined) return one
  if (typeof document === 'undefined') return null
  try {
    const cv = document.createElement('canvas')
    one = new Painter(cv)
    cv.addEventListener('webglcontextlost', () => { one = undefined }, { once: true })
  } catch { one = null }
  return one
}
/** Copies what was just painted onto a canvas on the page. */
export function copyTo(c: CanvasRenderingContext2D, P: Painter, W: number, H: number, w: number, h: number) { c.clearRect(0, 0, w, h); c.drawImage(P.cv, 0, P.cv.height - H, W, H, 0, 0, w, h) }
/** The triangles of a solid, for tests: six numbers a corner (place, then the way out). */
export const shapeOf = (s: Solid) => made.get(s)?.()
