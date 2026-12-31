import { mul, rgb, shapeOf, sub, type Brush, type Finish, type Lens, type Mat, type Mood, type Solid, type V3 } from '../show/solid3d'
import { unpack, type Model } from './pack'

/**
 * Paints models made in Blender: the app's painter (src/components/show/solid3d.ts)
 * with a colour, a shine and a share of light for every corner, so one solid
 * can have many colours and soft shadows in its creases. Solids made in code
 * are painted as before.
 */
interface Item extends Finish { s: Solid; m: Mat; c: V3 }
interface Mesh { a: WebGLVertexArrayObject; n: number; model?: Model }

const cast = new Map<string, Model & { v: number; i: number; bin: ArrayBuffer }>(), asked = new Map<string, Promise<void>>()
/** Hands over models: a list of them, then 16 bytes a corner and three numbers a triangle for each. */
export function addModels(bin: ArrayBuffer) {
  const size = new DataView(bin).getUint32(0, true)
  let at = 4 + size
  for (const m of JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, size))) as Model[]) { const i = at + m.verts * 16; cast.set(m.name, { ...m, v: at, i, bin }); at = i + Math.ceil((m.tris * 6) / 4) * 4 }
}
export const hasModel = (name: string) => cast.has(name)
async function load(url: string, packed: boolean) {
  const got = await fetch(url)
  if (!got.ok || !got.body) throw new Error(`models: ${got.status}`)
  addModels(packed ? unpack(await new Response(got.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : await got.arrayBuffer())
}
/** Fetches a file of models once. `packed` is what the app ships (pack.ts); the lab's own files come as they are. */
export function loadModels(url: string, packed = false) {
  if (!asked.has(url)) asked.set(url, load(url, packed).catch((e: Error) => { asked.delete(url); throw e }))
  return asked.get(url)!
}
/** The triangles in a list of solids, whoever made them. */
export const trianglesIn = (s: Solid) => cast.get(s)?.tris ?? (shapeOf(s)?.i.length ?? 0) / 3

const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }

const VS = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 q; layout(location=2) in vec4 col; layout(location=3) in float wet;
uniform mat4 M,VP,LP; uniform vec4 K; out vec3 w,n; out vec4 l,v; out float k,g;
void main(){ vec4 a=M*vec4(p,1.); w=a.xyz; k=dot(K,vec4(p,1.)); v=col; g=wet; vec3 x=M[0].xyz,y=M[1].xyz,z=M[2].xyz; n=mat3(cross(y,z),cross(z,x),cross(x,y))*q; l=LP*vec4(w+normalize(n)*.03,1.); gl_Position=VP*a; }`
const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow; in vec3 w,n; in vec4 l,v; in float k,g; out vec4 o;
uniform vec3 C,E,L,SUN,SKY,FLOOR,FOG,IN; uniform vec4 U; uniform vec2 R; uniform sampler2DShadow D;
void main(){
  if(k<R.x||k>R.y) discard;
  vec3 N=normalize(n), c=C*v.rgb, V=normalize(E-w);
  if(!gl_FrontFacing){ if(U.w>.5){ c=IN; N=normalize(vec3(.35,.45,.8)); } else N=-N; }
  vec3 s=l.xyz/l.w*.5+.5; float sh=0.; for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++) sh+=texture(D,vec3(s.xy+vec2(i,j)*.0011,s.z-.0012)); sh/=9.; if(s.x<0.||s.x>1.||s.y<0.||s.y>1.||s.z>1.) sh=1.;
  float d=dot(N,L), lit=smoothstep(-.3,.8,d)*mix(.3,1.,sh), soft1=U.x<0.?v.a:1., ao=U.x<0.?1.:mix(.5,1.,v.a);
  c=c*c*(c*.3+.7);
  // Light that finds its way into a crease has bounced off warm things first.
  vec3 soft=vec3(pow(ao,.8),pow(ao,1.15),pow(ao,1.05)), r=c*(mix(FLOOR,SKY,N.y*.5+.5)*soft+SUN*lit*mix(.55,1.,ao));
  // Skin and cloth let a little light through, so their dark side stays warm; cloth has a soft bloom at its edge.
  float dry=U.x<0.?0.:1.-smoothstep(.15,.4,U.x*g), edge=1.-max(dot(N,V),0.); r+=c*(vec3(.2,.07,.09)*(1.-lit)+SKY*edge*edge*.22)*dry*ao;
  // Gold (a shine over 1): it mirrors a bright sky, a dark horizon and the lamp.
  float metal=step(1.5,U.x)*smoothstep(.5,.8,g); vec3 Rf=reflect(-V,N); r=mix(r,c*(.5+smoothstep(-.3,.05,Rf.y)*.55+smoothstep(.35,.6,Rf.y)*.75)*mix(.6,1.,ao)+SUN*pow(max(dot(Rf,L),0.),14.)*.9,metal);
  float wet=clamp(U.x,0.,1.)*g, sp=pow(max(dot(N,normalize(L+V)),0.),46.)*wet*sh; r+=SUN*sp*.55*ao+c*pow(1.-max(dot(N,V),0.),3.)*.5*SKY*ao;
  r=mix(r,c*1.35,U.y); r=mix(r,FOG*FOG,smoothstep(15.,34.,length(E-w))*(1.-U.y)); o=vec4(sqrt(min(r,vec3(1.))),1.)*U.z*soft1;
}`
const SV = `#version 300 es
layout(location=0) in vec3 p; uniform mat4 M,LP; uniform vec4 K; out float k; void main(){ k=dot(K,vec4(p,1.)); gl_Position=LP*M*vec4(p,1.); }`
const SF = `#version 300 es
precision mediump float; in float k; uniform vec2 R; out vec4 o; void main(){ if(k<R.x||k>R.y) discard; o=vec4(1.); }`
const BV = `#version 300 es
out float y; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); y=p.y*.5+.5; gl_Position=vec4(p,.9999,1.); }`
const BF = `#version 300 es
precision mediump float; in float y; uniform vec3 A,B; out vec4 o; void main(){ o=vec4(mix(B,A,smoothstep(.35,1.,y)),1.); }`

export class CastPainter implements Brush {
  readonly cv = document.createElement('canvas')
  private readonly gl: WebGL2RenderingContext
  private readonly main: WebGLProgram; private readonly dark: WebGLProgram; private readonly sky: WebGLProgram
  private readonly fb: WebGLFramebuffer; private tex: WebGLTexture | null = null
  private readonly meshes = new Map<Solid, Mesh>()
  private readonly locs = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>()
  private list: Item[] = []
  private size = 0
  constructor() {
    const gl = this.cv.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'low-power' })
    if (!gl) throw new Error('no WebGL 2')
    this.gl = gl
    // Start all three before asking about any: a phone can build them side by side, and asking makes it wait.
    const prog = (v: string, f: string) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) { const h = gl.createShader(t)!; gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h) } gl.linkProgram(p); this.locs.set(p, new Map()); return p }
    this.main = prog(VS, FS); this.dark = prog(SV, SF); this.sky = prog(BV, BF)
    for (const p of [this.main, this.dark, this.sky]) if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) || 'shader')
    this.fb = gl.createFramebuffer(); this.shadows(1536)
    gl.vertexAttrib4f(2, 1, 1, 1, 1); gl.vertexAttrib1f(3, 1)
  }
  /** How fine the shadows are, in points across. Fewer is faster. */
  shadows(size: number) {
    if (size === this.size) return
    this.size = size; const gl = this.gl
    gl.deleteTexture(this.tex); this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.tex, 0); gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }
  private u(p: WebGLProgram, name: string) { const m = this.locs.get(p)!; if (!m.has(name)) m.set(name, this.gl.getUniformLocation(p, name)); return m.get(name)! }
  private mesh(s: Solid): Mesh {
    const old = this.meshes.get(s)
    if (old) return old
    const gl = this.gl, a = gl.createVertexArray(), model = cast.get(s), load = (v: AllowSharedBufferSource, i: AllowSharedBufferSource) => { gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, i, gl.STATIC_DRAW) }
    let m: Mesh
    if (model) {
      load(new Uint8Array(model.bin, model.v, model.verts * 16), new Uint16Array(model.bin, model.i, model.tris * 3))
      gl.vertexAttribPointer(0, 3, gl.SHORT, true, 16, 0); gl.vertexAttribPointer(3, 1, gl.SHORT, true, 16, 6); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 16, 8); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 16, 12)
      for (const k of [0, 1, 2, 3]) gl.enableVertexAttribArray(k)
      m = { a, n: model.tris * 3, model }
    } else {
      const g = shapeOf(s)!
      load(new Float32Array(g.v), new Uint16Array(g.i))
      for (const k of [0, 1]) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 24, k * 12) }
      m = { a, n: g.i.length }
    }
    this.meshes.set(s, m)
    return m
  }
  draw(s: Solid, m: Mat, c: V3 | string = '#ffffff', f?: Finish) {
    // A model's corners are kept as whole numbers from its middle out; this puts them back to size.
    const o = cast.get(s), at = o ? mul(m, new Float32Array([o.half, 0, 0, 0, 0, o.half, 0, 0, 0, 0, o.half, 0, ...o.mid, 1])) : m
    this.list.push({ s, m: at, c: typeof c === 'string' ? rgb(c) : c, ...f, shine: f?.shine ?? (o ? 1 : undefined) })
  }
  flush(lens: Lens, w: number, h: number, mood: Mood) {
    if (this.cv.width < w) this.cv.width = w
    if (this.cv.height < h) this.cv.height = h
    const gl = this.gl, L = unit(mood.light), r = unit(cross([0, 1, 0], L)), up = cross(L, r), S = 1 / 6.4, Z = 1 / 14, c: V3 = [0, 0.8, -0.6]
    const LP = new Float32Array([r[0] * S, up[0] * S, -L[0] * Z, 0, r[1] * S, up[1] * S, -L[1] * Z, 0, r[2] * S, up[2] * S, -L[2] * Z, 0, -dot(r, c) * S, -dot(up, c) * S, dot(L, c) * Z, 1])
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, this.size, this.size); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(this.dark); gl.uniformMatrix4fv(this.u(this.dark, 'LP'), false, LP)
    const one = (p: WebGLProgram, i: Item) => { const q = i.slice; gl.uniformMatrix4fv(this.u(p, 'M'), false, i.m); gl.uniform4fv(this.u(p, 'K'), q?.by ?? [0, 0, 0, 0]); gl.uniform2f(this.u(p, 'R'), q?.from ?? -1, q?.to ?? 1); const g = this.mesh(i.s); gl.bindVertexArray(g.a); return g.n }
    for (const i of this.list) if (i.shadow !== false) gl.drawElements(gl.TRIANGLES, one(this.dark, i), gl.UNSIGNED_SHORT, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT)
    if (!mood.clear) { gl.useProgram(this.sky); gl.depthMask(false); gl.uniform3fv(this.u(this.sky, 'A'), mood.top); gl.uniform3fv(this.u(this.sky, 'B'), mood.low); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true) }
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
let one: CastPainter | null | undefined
export function castPainter(): CastPainter | null {
  if (one !== undefined) return one
  try { one = new CastPainter(); one.cv.addEventListener('webglcontextlost', () => { one = undefined }, { once: true }) } catch { one = null }
  return one
}

/** A rod model (0 to 1 along y) stretched from one point to another. */
export function between(p: Mat, a: V3, b: V3, thick = 1): Mat {
  const d = sub(b, a), l = Math.hypot(...d) || 1e-4, y = unit(d), x = unit(cross(Math.abs(y[2]) > 0.95 ? [0, 1, 0] : [0, 0, 1], y)), z = cross(x, y)
  return mul(p, new Float32Array([x[0] * thick, x[1] * thick, x[2] * thick, 0, y[0] * l, y[1] * l, y[2] * l, 0, z[0] * thick, z[1] * thick, z[2] * thick, 0, ...a, 1]))
}
