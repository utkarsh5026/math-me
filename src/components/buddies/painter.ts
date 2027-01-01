import { BENDS, mul, rgb, shapeOf, sub, type Brush, type Finish, type Lens, type Mat, type Mood, type Solid, type V3 } from '../show/solid3d'
import { unpack, type Model } from './pack'

/**
 * Paints models made in Blender: the app's painter (src/components/show/solid3d.ts)
 * with a colour, a shine and a share of light for every corner, so one solid
 * can have many colours and soft shadows in its creases. It is lit the way
 * Blender's film light does it: shadows that are sharp where things touch and
 * soft further away, light that wraps round skin and cloth, a dark hush under
 * a big head, a soft lamp reflected in anything shiny, and highlights that
 * roll off instead of burning out.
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
/** A model's middle and half its size, for cutting it with a slice. */
export const modelOf = (name: string): Model | undefined => cast.get(name)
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
const pictures = new Map<string, ImageBitmap | HTMLCanvasElement>()
/** Fetches a picture that a model can wear, such as wood grain (`pic` in a finish). It colours the model by being multiplied over it. */
export async function loadPicture(name: string, url: string) { if (!pictures.has(name)) pictures.set(name, await createImageBitmap(await (await fetch(url)).blob())) }
export const pictureOf = (name: string) => pictures.get(name)
/** Hands over a picture made on the spot, in place of any older one by that name. */
export const putPicture = (name: string, pic: HTMLCanvasElement) => { pictures.set(name, pic) }
/** The triangles in a list of solids, whoever made them. */
export const trianglesIn = (s: Solid) => cast.get(s)?.tris ?? (shapeOf(s)?.i.length ?? 0) / 3

const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }

/**
 * Bends a round, soft thing (`bend` in a finish). BN is how far it hangs down at
 * even steps from its middle to its edge, then one more past it; BL is a way
 * across it and how far its two ends trail along that way. All in the model's own
 * corners, and `lean` is how steeply it hangs at a spot, for its shading.
 */
const BEND = `uniform float BN[${BENDS + 1}]; uniform vec3 BL; uniform bool BO;
vec4 bent(vec3 p, out vec2 lean){ lean=vec2(0.); if(!BO) return vec4(p,1.); float r=length(p.xz), t=min(r,.9999)*${BENDS - 1}.; int i=int(t); float a=i>0?BN[i-1]:BN[1], b=BN[i], c=BN[i+1], d=BN[min(i+2,${BENDS})], f=fract(t), w=dot(p.xz,BL.xy);
  float s0=(c-a)*.5, s1=(d-b)*.5, hang=mix(b,c,f)+f*(1.-f)*((1.-f)*(s0-c+b)+f*(c-b-s1)); lean=mix(s0,s1,f)*${BENDS - 1}.*p.xz/max(r,1e-3)+BL.xy*2.*BL.z*abs(w); return vec4(p.x,p.y-hang-BL.z*w*abs(w),p.z,1.); }
/* A curtain: HG is how wide it hangs (1 is flat out), how far its hem trails, the time, and how tightly it's tied. q runs from the edge it hangs by, and down from the rail. */
uniform vec4 HG; uniform bool HO;
vec3 hung(vec2 q){ float grip=HG.w*smoothstep(0.,.62,q.y)*(1.-.18*smoothstep(.62,1.,q.y)), a=q.x*44., deep=(.012+.055*(1.-HG.x))*(1.-.45*grip)*(.75+.25*q.y);
  return vec3(q.x*HG.x*(1.-.62*grip)+HG.y*q.y*q.y*(.4+.6*q.x), -q.y, deep*(sin(a)+.35*sin(a*1.73+1.3+q.y*1.4))+.006*sin(HG.z*1.3+q.x*9.)*q.y); }`
const VS = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 q; layout(location=2) in vec4 col; layout(location=3) in float wet;
uniform mat4 M,VP,LP; uniform vec4 K; out vec3 w,n,mp,mn; out vec4 l,v; out float k,g; uniform vec3 S3;
${BEND}
void main(){ vec2 lean; vec4 at=bent(p,lean); vec3 q2=q+vec3(q.y*lean.x,0.,q.y*lean.y); mp=p*S3; mn=q; v=col; if(HO){ vec2 h=vec2(p.x*.5+.5,.5-p.y*.5); vec3 o=hung(h); at=vec4(o,1.); q2=normalize(cross(o-hung(h+vec2(0.,.01)),hung(h+vec2(.002,0.))-o))*-1.; q2*=q2.z<0.?-1.:1.; v.a=mix(.12,1.,smoothstep(-1.1,1.,sin(h.x*44.))); } vec4 a=M*at; w=a.xyz; k=dot(K,vec4(p,1.)); g=wet; vec3 x=M[0].xyz,y=M[1].xyz,z=M[2].xyz; n=mat3(cross(y,z),cross(z,x),cross(x,y))*q2; l=LP*vec4(w+normalize(n)*.03,1.); gl_Position=VP*a; }`
const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow; in vec3 w,n,mp,mn; in vec4 l,v; in float k,g; out vec4 o;
uniform vec4 PU; uniform sampler2D P; uniform vec3 C,E,L,SUN,SKY,FLOOR,FOG,IN; uniform vec4 U,B[2]; uniform vec2 R; uniform ivec2 T; uniform sampler2DShadow D; uniform sampler2D Z;
// A spotlight (where it hangs and how narrow; which way it points and whether it's on) and small lamps (where and how far; colour).
uniform vec4 SA,SD,LA[8]; uniform vec3 LB[8]; uniform int LN;
// What it is made of: 0 anything, 1 frosted glass, 2 water; then the water's time, and the colour high in the sky.
uniform vec2 KD; uniform vec3 TP;
// A picture the sun shines through, such as leaves or a window: how big it is, where it lies and how strong; and how far off things begin to fade and are gone.
uniform vec4 GB; uniform sampler2D GP; uniform vec2 HZ;
float noise(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
// Points on a sunflower, turned a little differently at every dot, so no edge shows.
vec2 seed(int i,float n,float a){ float r=sqrt((float(i)+.5)/n), t=float(i)*2.39996+a; return vec2(cos(t),sin(t))*r; }
void main(){
  if(k<R.x||k>R.y) discard;
  vec3 N=normalize(n), c=C*v.rgb, V=normalize(E-w);
  if(!gl_FrontFacing){ if(U.w>.5){ c=IN; N=normalize(vec3(.35,.45,.8)); } else N=-N; }
  // A picture, laid on from whichever side this spot faces most.
  if(PU.x>0.){ vec3 a=abs(mn); vec2 q=a.y>=a.x&&a.y>=a.z?mp.xz:a.x>a.z?mp.yz:mp.yx; if(PU.w>.5) q=mp.xz; vec3 t=texture(P,q*PU.x+PU.yz).rgb; c*=PU.w>.5&&(a.y<a.x||a.y<a.z)?textureLod(P,vec2(.03),0.).rgb:t; }
  vec3 s=l.xyz/l.w*.5+.5; float grain=noise(gl_FragCoord.xy), turn=grain*6.2832, sh=1.;
  if(s.x>0.&&s.x<1.&&s.y>0.&&s.y<1.&&s.z<1.){
    // How far away is whatever stands in the light? The further, the softer its shadow.
    float far=0., hit=0.; for(int i=0;i<T.x;i++){ float z=texture(Z,s.xy+seed(i,float(T.x),turn)*.013).r; if(z<s.z-.007){ far+=s.z-z; hit+=1.; } }
    if(hit>0.){ float wide=clamp(far/hit*.16,.002,.014); sh=0.; for(int i=0;i<T.y;i++) sh+=texture(D,vec3(s.xy+seed(i,float(T.y),turn)*wide,s.z-.003-wide*.2)); sh/=float(T.y);
      // Hardly anything found in the way: the edge of a shadow, or something tiny. Fading it in keeps it from breaking into dots.
      sh=mix(1.,sh,smoothstep(0.,.45,hit/float(T.x))); }
  }
  float beam=1.; if(SD.w>0.) beam=smoothstep(SA.w,mix(SA.w,1.,.4),dot(normalize(w-SA.xyz),SD.xyz));
  if(GB.w>0.) beam*=mix(1.,texture(GP,(w.xz-L.xz*(w.y/L.y))*GB.x+GB.yz).r,GB.w);
  float d=dot(N,L), soft1=U.x<0.?v.a:1., ao=U.x<0.?1.:mix(.45,1.,v.a), dry=U.x<0.?0.:1.-smoothstep(.15,.4,U.x*g), edge=1.-max(dot(N,V),0.);
  // The hush under and between two big round heads, worked out from their size and distance.
  float hush=1.; for(int i=0;i<2;i++){ vec3 q=B[i].xyz-w; float far=length(q), r=B[i].w; if(r>0.&&far>r*1.12) hush*=1.-.5*clamp(dot(N,q/far),0.,1.)*r*r/(far*far)*smoothstep(1.12,1.5,far/r); }
  c=c*c*(c*.3+.7);
  if(KD.x>1.5){
    float away=length(E-w), calm=1./(1.+away*.09); vec2 q=w.xz; float t=KD.y;
    vec2 a=vec2(.8,.6)*cos(dot(q,vec2(1.7,1.3))+t*1.1)*.5+vec2(-.5,.9)*cos(dot(q,vec2(-1.9,3.4))+t*1.5)*.55+vec2(.3,1.)*cos(dot(q,vec2(2.2,7.1))-t*2.1+sin(q.x*1.3))*.5+vec2(-.7,.8)*cos(dot(q,vec2(-6.3,9.7))+t*2.7)*.4;
    vec3 W=normalize(vec3(-a.x*.16*calm,1.,-a.y*.16*calm)), G=reflect(-V,W); G.y=abs(G.y);
    float skin=.05+.95*pow(1.-max(dot(W,V),0.),3.), path=pow(max(dot(normalize(vec3(G.x,G.y*.6,G.z)),normalize(vec3(L.x,L.y*.6,L.z))),0.),90.);
    // Its own colour shows most where you look down into it, and glints break out along the sun's path.
    vec2 grid=q*vec2(6.,11.), cell=floor(grid), mid=fract(grid)-.5; float tw=fract(noise(cell)*7.+noise(cell.yx*1.7)*3.), glint=step(.86,tw)*smoothstep(.45,.1,length(mid*vec2(1.,1.5)))*pow(.5+.5*sin(t*(1.5+tw*3.)+tw*90.),6.)*pow(max(dot(normalize(vec3(G.x,G.y*.35,G.z)),normalize(vec3(L.x,L.y*.35,L.z))),0.),26.);
    vec3 r=mix(c*(SKY*.95+SUN*.2)*(1.+.35*(a.x+a.y)*calm),mix(FOG*FOG,TP*TP,smoothstep(0.,.55,G.y)),skin*.82)+SUN*(path*1.2+glint*1.5); r=mix(r,FOG*FOG,smoothstep(14.,40.,away));
    r=mix(r,.84+.16*(1.-exp(-(r-.84)/.16)),step(.84,r)); o=vec4(sqrt(max(r,0.))+(grain-.5)/200.,1.); return; }
  // Light wraps round soft things, red furthest, which is what makes skin look like skin.
  vec3 wrap=mix(vec3(.2),vec3(.62,.36,.4),dry), lit=clamp((d+wrap)/(1.+wrap),0.,1.); lit=lit*lit*(3.-2.*lit); lit*=mix(vec3(.2,.13,.2),vec3(1.),sh)*beam;
  vec3 soft=vec3(pow(ao*hush,.8),pow(ao*hush,1.2),pow(ao*hush,1.08));
  vec3 r=c*(mix(FLOOR,SKY,smoothstep(-1.,1.,N.y))*soft*1.02+SUN*1.24*lit*mix(.6,1.,ao));
  // A second, cooler lamp from the other side, and a glow round the edge from behind.
  r+=c*SKY*(clamp(dot(N,normalize(vec3(.85,.25,.5)))*.5+.5,0.,1.)*.1+pow(edge,2.6)*(.35+.65*clamp(N.y+.4,0.,1.))*mix(.3,.62,dry))*soft;
  // Glass has no dark side: what comes from behind lights all of it, its thin edges most.
  if(KD.x>.5){ float thru=max(-dot(V,L),0.); r=c*(mix(FLOOR,SKY,.6)*.6+SUN*(.16+.34*thru+.5*pow(thru,14.))*mix(.55,1.,sh))*mix(.8,1.,ao); r+=(c*.7+.12)*SUN*pow(edge,1.7)*.62+SKY*.1*clamp(N.y,0.,1.); }
  for(int i=0;i<LN;i++){ vec3 q=LA[i].xyz-w; float far=length(q), e=dot(N,q)/max(far,.01), fade=max(0.,1.-far/LA[i].w); if(U.w>1.5) e=abs(e); r+=c*LB[i]*clamp((e+.3)/1.3,0.,1.)*fade*fade*ao; }
  vec3 F=reflect(-V,N); float wet=clamp(U.x,0.,1.)*g, metal=step(1.5,U.x)*smoothstep(.5,.8,g);
  r=mix(r,c*(.42+smoothstep(-.45,.15,F.y)*.6+smoothstep(.2,.75,F.y)*.7)*mix(.6,1.,ao)+SUN*smoothstep(.78,.97,dot(F,L))*1.1*beam,metal);
  // The big soft lamp, seen in whatever is wet; on dry things only a sheen is left of it.
  float lamp=smoothstep(.84,.985,dot(F,L)); r+=SUN*(lamp*.62*wet+pow(max(dot(N,normalize(L+V)),0.),9.)*.07*dry)*mix(.25,1.,sh)*beam*ao+SKY*pow(edge,4.)*.4*wet*ao;
  r=mix(r,c*1.3,U.y); r=mix(r,FOG*FOG,smoothstep(HZ.x,HZ.y,length(E-w))*(1.-U.y));
  // Bright things ease up to white.
  r=mix(r,.84+.16*(1.-exp(-(r-.84)/.16)),step(.84,r)); o=vec4(sqrt(max(r,0.))+(grain-.5)/200.,1.)*U.z*soft1;
}`
const SV = `#version 300 es
layout(location=0) in vec3 p; uniform mat4 M,LP; uniform vec4 K; out float k;
${BEND}
void main(){ vec2 lean; k=dot(K,vec4(p,1.)); vec4 at=bent(p,lean); if(HO) at=vec4(hung(vec2(p.x*.5+.5,.5-p.y*.5)),1.); gl_Position=LP*M*at; }`
const SF = `#version 300 es
precision mediump float; in float k; uniform vec2 R; out vec4 o; void main(){ if(k<R.x||k>R.y) discard; o=vec4(1.); }`
const BV = `#version 300 es
out float y; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); y=p.y*.5+.5; gl_Position=vec4(p,.9999,1.); }`
const BF = `#version 300 es
precision highp float; in float y; uniform vec3 A,B; out vec4 o; void main(){ float g=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); o=vec4(mix(B,A,smoothstep(.35,1.,y))+(g-.5)/160.,1.); }`

export class CastPainter implements Brush {
  readonly cv = document.createElement('canvas')
  private readonly gl: WebGL2RenderingContext
  private readonly main: WebGLProgram; private readonly dark: WebGLProgram; private readonly sky: WebGLProgram
  private readonly fb: WebGLFramebuffer; private tex: WebGLTexture | null = null
  private readonly meshes = new Map<Solid, Mesh>()
  private readonly locs = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>()
  private list: Item[] = []
  /** Reads the shadow picture as plain distances. */
  private readonly plain: WebGLSampler
  /** The big heads in this picture, middle and size: they dim whatever is close to them. */
  private heads: number[] = []
  private size = 0
  private readonly worn = new Map<string, { t: WebGLTexture; of: unknown }>()
  private wear(name: string) {
    const old = this.worn.get(name), img = pictures.get(name), gl = this.gl
    if (!img || old?.of === img) return old?.t ?? null
    if (old) gl.deleteTexture(old.t)
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT], [gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    this.worn.set(name, { t, of: img }); return t
  }
  constructor() {
    const gl = this.cv.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'low-power' })
    if (!gl) throw new Error('no WebGL 2')
    this.gl = gl
    // Start all three before asking about any: a phone can build them side by side, and asking makes it wait.
    const prog = (v: string, f: string) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) { const h = gl.createShader(t)!; gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h) } gl.linkProgram(p); this.locs.set(p, new Map()); return p }
    this.main = prog(VS, FS); this.dark = prog(SV, SF); this.sky = prog(BV, BF)
    for (const p of [this.main, this.dark, this.sky]) if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) || 'shader')
    this.plain = gl.createSampler()!; for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_COMPARE_MODE, gl.NONE]]) gl.samplerParameteri(this.plain, k, v)
    this.fb = gl.createFramebuffer(); this.shadows(1536)
    gl.vertexAttrib4f(2, 1, 1, 1, 1); gl.vertexAttrib1f(3, 1)
  }
  /** How fine the shadows are, in points across. Fewer is faster, and under 1024 their soft edges are rougher too. */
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
    if (s === 'head') this.heads.push(m[12], m[13], m[14] - 0.08, 0.72 * Math.hypot(m[0], m[1], m[2]))
    this.list.push({ s, m: at, c: typeof c === 'string' ? rgb(c) : c, ...f, shine: f?.shine ?? (o ? 1 : undefined) })
  }
  flush(lens: Lens, w: number, h: number, mood: Mood) {
    if (this.cv.width < w) this.cv.width = w
    if (this.cv.height < h) this.cv.height = h
    const gl = this.gl, L = unit(mood.light), r = unit(cross([0, 1, 0], L)), up = cross(L, r), S = 1 / 6.4, Z = 1 / 14, c: V3 = [0, 0.8, -0.6]
    const LP = new Float32Array([r[0] * S, up[0] * S, -L[0] * Z, 0, r[1] * S, up[1] * S, -L[1] * Z, 0, r[2] * S, up[2] * S, -L[2] * Z, 0, -dot(r, c) * S, -dot(up, c) * S, dot(L, c) * Z, 1])
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, this.size, this.size); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(this.dark); gl.uniformMatrix4fv(this.u(this.dark, 'LP'), false, LP)
    const one = (p: WebGLProgram, i: Item) => { const q = i.slice; gl.uniformMatrix4fv(this.u(p, 'M'), false, i.m); gl.uniform4fv(this.u(p, 'K'), q?.by ?? [0, 0, 0, 0]); gl.uniform2f(this.u(p, 'R'), q?.from ?? -1, q?.to ?? 1); gl.uniform1i(this.u(p, 'BO'), i.bend ? 1 : 0); if (i.bend) { gl.uniform1fv(this.u(p, 'BN[0]'), i.bend.hang); gl.uniform3fv(this.u(p, 'BL'), i.bend.trail) } gl.uniform1i(this.u(p, 'HO'), i.hang ? 1 : 0); if (i.hang) gl.uniform4f(this.u(p, 'HG'), ...i.hang); const g = this.mesh(i.s); gl.bindVertexArray(g.a); return g.n }
    for (const i of this.list) if (i.shadow !== false) gl.drawElements(gl.TRIANGLES, one(this.dark, i), gl.UNSIGNED_SHORT, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT)
    if (!mood.clear) { gl.useProgram(this.sky); gl.depthMask(false); gl.uniform3fv(this.u(this.sky, 'A'), mood.top); gl.uniform3fv(this.u(this.sky, 'B'), mood.low); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true) }
    const p = this.main
    gl.useProgram(p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform1i(this.u(p, 'D'), 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.bindSampler(1, this.plain); gl.uniform1i(this.u(p, 'Z'), 1); gl.uniform1i(this.u(p, 'P'), 2); gl.activeTexture(gl.TEXTURE2)
    gl.uniform4fv(this.u(p, 'B[0]'), Array.from({ length: 8 }, (_, i) => this.heads[i] ?? 0)); if (this.size < 1024) gl.uniform2i(this.u(p, 'T'), 4, 7); else gl.uniform2i(this.u(p, 'T'), 8, 14)
    gl.uniformMatrix4fv(this.u(p, 'VP'), false, lens.vp); gl.uniformMatrix4fv(this.u(p, 'LP'), false, LP)
    for (const [k, v] of [['E', lens.eye], ['L', L], ['SUN', mood.sun], ['SKY', mood.sky], ['FLOOR', mood.floor], ['FOG', mood.low], ['TP', mood.top]] as const) gl.uniform3fv(this.u(p, k), v)
    const { spot, gobo, haze = [15, 34], lamps = [] } = mood, leaves = gobo && this.wear(gobo.name)
    if (gobo && leaves) { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, leaves); gl.activeTexture(gl.TEXTURE2); gl.uniform4f(this.u(p, 'GB'), 1 / gobo.size, ...gobo.at, gobo.strong) } else gl.uniform4f(this.u(p, 'GB'), 0, 0, 0, 0)
    gl.uniform1i(this.u(p, 'GP'), 3); gl.uniform2f(this.u(p, 'HZ'), ...haze)
    if (spot) { gl.uniform4f(this.u(p, 'SA'), ...spot.at, Math.cos(spot.wide)); gl.uniform4f(this.u(p, 'SD'), ...unit(sub(spot.to, spot.at)), 1) } else gl.uniform4f(this.u(p, 'SD'), 0, 0, 0, 0)
    gl.uniform1i(this.u(p, 'LN'), Math.min(8, lamps.length)); lamps.slice(0, 8).forEach((q, k) => { gl.uniform4f(this.u(p, `LA[${k}]`), ...q.at, q.reach); gl.uniform3f(this.u(p, `LB[${k}]`), ...q.colour) })
    const paint = (i: Item) => {
      // Sizes are the model's own, so grain is as fine on a small block as on a big table.
      const w = i.pic && this.wear(i.pic.name), len = (k: number) => Math.hypot(i.m[k], i.m[k + 1], i.m[k + 2])
      if (w && i.pic) { gl.bindTexture(gl.TEXTURE_2D, w); gl.uniform3f(this.u(p, 'S3'), len(0), len(4), len(8)); gl.uniform4f(this.u(p, 'PU'), 1 / i.pic.size, ...i.pic.at, i.pic.top ? 1 : 0) } else gl.uniform4f(this.u(p, 'PU'), 0, 0, 0, 0)
      gl.uniform2f(this.u(p, 'KD'), i.sea !== undefined ? 2 : i.glass ? 1 : 0, i.sea ?? 0)
      gl.uniform3fv(this.u(p, 'C'), i.c); gl.uniform4f(this.u(p, 'U'), i.shine ?? 0.35, i.glow ?? 0, i.alpha ?? 1, i.thin ? 2 : i.slice ? 1 : 0); gl.uniform3fv(this.u(p, 'IN'), i.slice?.inside ?? i.c); gl.drawElements(gl.TRIANGLES, one(p, i), gl.UNSIGNED_SHORT, 0) }
    for (const i of this.list) if (i.alpha === undefined) paint(i)
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false)
    for (const i of this.list) if (i.alpha !== undefined) paint(i)
    gl.depthMask(true); gl.activeTexture(gl.TEXTURE0); this.list = []; this.heads = []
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
