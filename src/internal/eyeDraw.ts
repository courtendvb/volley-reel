// 打つ瞬間の目線 (チーム専用): draws the scene (eyeShot.ts) on the graphics card, and with it each frame of the video:
// the match up to the hit, the flight into the hitter's eyes, the block as they see it with the way through lit, the
// ball, and the match again. The hall is the match's own empty picture (eyeHall.ts) laid back over the floor and walls.
import { t } from '../shared/i18n'
import { camOnWay, camRound, ease, lookAt, turned, V, type Cam, type V3 } from './eyeCam.ts'
import type { Walls } from './eyeHall.ts'
import { chestNumber, solid, type Solid } from './eyeBody.ts'
import { ball as ballMesh, colour, quad, tapes, type Colour, type Mesh } from './eyeMesh.ts'
import { BLOCK_Y, hitter, HOLD, ROUND, type EyeFrame, type EyeScene, type Figure } from './eyeShot.ts'

export interface Hall { px: Uint8ClampedArray; w: number; h: number; walls: Walls }

const VERT = `uniform vec3 C,R,D,F;uniform vec2 f;uniform float flip;layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec4 c;out vec3 P,N;out vec4 K;
void main(){P=p;N=n;K=c;vec3 q=vec3(p.xy,p.z*flip)-C;float z=dot(q,F),a=.04,b=120.;gl_Position=vec4(dot(q,R)*f.x*2.,-dot(q,D)*f.y*2.,z*(b+a)/(b-a)-2.*a*b/(b-a),z);}`
// The hall's lamps as one broad light, nearly overhead. Seen from it: 28 m of floor, the net in the middle.
const LAMP = `const vec3 L=vec3(-.2170,.3256,.9203),LX=vec3(.9762,.0724,.2046),LY=vec3(0.,.9427,-.3335);const vec3 MID=vec3(4.5,9.,0.);`
const SHADOW = `${LAMP}layout(location=0)in vec3 p;void main(){vec3 q=p-MID;gl_Position=vec4(dot(q,LX)/14.,dot(q,LY)/14.,-dot(q,L)/16.,1.);}`
// How much of the lamps is hidden: softer the further what hides them is.
const SHADE = `${LAMP}uniform highp sampler2D dark;uniform float under,moment;uniform int taps;
float hid(vec3 P,float least,float most){if(under<.5)return 0.;vec3 q=P-MID;vec2 u=vec2(dot(q,LX),dot(q,LY))/28.+.5;if(u!=clamp(u,.01,.99))return 0.;float z=.5-dot(q,L)/32.,turn=6.283*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))+moment*.618),n=0.,sum=0.;
for(int i=0;i<taps/2;i++){float a=float(i)*2.4+turn,r=sqrt((float(i)+.5)/float(taps/2))*most/28.;float d=texture(dark,u+r*vec2(cos(a),sin(a))).r;if(d<z-.0006){sum+=z-d;n+=1.;}}
if(n<.5)return 0.;float wide=clamp(sum/n*32.*.13,least,most)/28.,s=0.;for(int i=0;i<taps;i++){float a=float(i)*2.4+turn,r=sqrt((float(i)+.5)/float(taps))*wide;s+=step(texture(dark,u+r*vec2(cos(a),sin(a))).r,z-.0006);}return s/float(taps);}`
// What is seen where the match's camera never looked: the hall's own tone, darker upwards.
const FAR = `uniform vec3 air,low;vec3 beyond(vec3 d){return d.z>0.?mix(air*.30,air*.05,smoothstep(0.,.45,d.z)):mix(air*.30,low*.16,smoothstep(0.,-.25,d.z));}`
const LIT = `vec3 film(vec3 x){return clamp(x*(1.+x*.18)/(1.+x*.32),0.,1.);}
vec3 lit(vec3 c,vec3 n,vec3 v,float open,float kind,float s){float d=dot(n,L),up=.5+.5*n.z;bool skin=kind>.5&&kind<1.5;
vec3 key=skin?vec3(smoothstep(-.28,1.,d),smoothstep(-.16,1.,d),smoothstep(-.12,1.,d)):vec3(max(d,0.)*.94+.06*smoothstep(-.3,.3,d));
vec3 e=c*(key*(1.-s*.82)*vec3(1.02,.99,.94)+open*(up*vec3(.40,.42,.46)+(1.-up)*(low*.55+.09)));
vec3 h=normalize(L+v);float g=max(dot(n,h),0.),rim=pow(1.-max(dot(n,v),0.),4.);
e+=c*open*max(dot(n,vec3(-.78,.55,.30)),0.)*.26;
e+=(skin?pow(g,22.)*.075+pow(g,90.)*.05:kind>1.5?pow(g,60.)*.22:pow(g,8.)*.018)*(1.-s)*open;
e+=rim*open*(kind<.5?.5*sqrt(c)*.22+.02:vec3(.07))*(.4+.6*up);return film(e);}`
// The hall: K.a 1 the floor, 0 what stands, .5 all round. Past the picture's edge, and past the sides (edge: from, to on the left; on the right), it goes over into `beyond`.
const ROOM = `${SHADE}${FAR}uniform vec3 C,C0,R0,D0,F0;uniform vec2 f0,size;uniform float lit,lane,off,has;uniform sampler2D tex,glass;uniform vec4 shade[24];uniform vec4 way,edge;uniform vec3 from;in vec3 P,N;in vec4 K;out vec4 o;
float ln(float d,float w){float a=fwidth(d)+.002;return 1.-smoothstep(w-a,w+a,abs(d));}
vec3 hall(vec2 u,float b){return pow(texture(tex,u,b).rgb,vec3(2.2));}
void main(){vec3 view=normalize(P-C),B=beyond(view);if(K.a>.4&&K.a<.6){o=vec4(pow(B,vec3(1./2.2)),1.);return;}
vec3 q=P-C0;float z=dot(q,F0);vec2 u=vec2(.5)+vec2(dot(q,R0),dot(q,D0))/max(z,.01)*f0,c=clamp(u,.003,.997);float past=z<.3?1.:has>.5?length((u-c)*vec2(1.6,1.)):0.;
vec3 t=has>.5?hall(c,min(7.,past*90.)*off):vec3(.30,.20,.11)*K.a+.01;t=mix(t,B,smoothstep(0.,.2,past));
float wall=K.a>.5?0.:1.3;t=mix(t,B,off*max(smoothstep(edge.z,edge.w+wall,P.x),smoothstep(edge.x,edge.y+wall,-P.x)));
if(K.a>.1&&K.a<.4)t=mix(t,B,smoothstep(.55,.95,P.z)*off);
if(K.a>.6){vec2 in2=smoothstep(vec2(.1,-1.4),vec2(.7,-.1),P.xy)*smoothstep(vec2(8.9,17.9),vec2(8.3,17.3),P.xy);
if(has>.5&&lit>0.&&in2.x*in2.y>0.&&past<=0.){vec3 m=pow(textureLod(tex,c,5.6).rgb,vec3(2.2));float a=dot(t,vec3(.3,.6,.1)),b=dot(m,vec3(.3,.6,.1));t=mix(t,m,lit*in2.x*in2.y*smoothstep(.97,.74,a/max(b,.001)));}
float s=0.;for(int i=0;i<24;i++){if(shade[i].w<=0.)continue;float d=length(P.xy-shade[i].xy)/shade[i].z;s=max(s,shade[i].w*exp(-d*d*1.6));}t*=1.-s*.75*lit;t*=1.-.5*lit*hid(P,.03,.45);
if(P.y<6.4){float x=step(-.03,P.x)*step(P.x,9.03),y=step(-.03,P.y);float l=max(max(ln(P.x,.028),ln(P.x-9.,.028))*y,max(ln(P.y,.028),ln(P.y-6.,.028))*x);t=mix(t,vec3(.80)*(1.-s*.6*lit),l*.9);}
if(lit>0.){vec4 g=textureLod(glass,gl_FragCoord.xy/size,2.2)*.4+textureLod(glass,gl_FragCoord.xy/size,3.6)*.6;float r=.07+.42*pow(1.-max(-view.z,0.),3.);t=mix(t,pow(g.rgb/max(g.a,.01),vec3(2.2)),g.a*r*lit);}
if(lane>0.){vec2 a=way.xy-from.xy,b=way.zw-from.xy,p=P.xy-from.xy;float da=(a.x*p.y-a.y*p.x)/length(a),db=-(b.x*p.y-b.y*p.x)/length(b);t=mix(t,vec3(.05,.80,.62),smoothstep(-.02,.10,da)*smoothstep(-.02,.10,db)*step(P.y,8.6)*smoothstep(-.6,.2,P.y)*.55*lane);}}
o=vec4(pow(t,vec3(1./2.2)),1.);}`
const BODY = `${SHADE}${LIT.replace('vec3 film', 'uniform vec3 low;vec3 film')}uniform vec3 C;in vec3 P,N;in vec4 K;out vec4 o;
float grain(vec3 p){vec3 q=abs(fract(p*165.)-.5);return q.x+q.y+q.z-.75;}
void main(){vec3 n=normalize(N),v=normalize(C-P);if(dot(n,v)<0.&&dot(n,v)>-.2)n=normalize(n-v*dot(n,v)*1.02);float kind=floor(K.a*.5+.001),open=clamp(K.a-kind*2.,0.,1.);vec3 c=pow(K.rgb,vec3(2.2));
float near=smoothstep(3.5,1.2,length(C-P));if(kind<.5)c*=1.+grain(P)*.12*near;
o=vec4(pow(lit(c,n,v,open,kind,hid(P+n*.02,.018,.10)),vec3(1./2.2)),1.);}`
// The ball: on each of its six sides three panels, the middle one yellow, with a seam between them.
const BALL_LOOK = `${SHADE}${LIT.replace('vec3 film', 'uniform vec3 low;vec3 film')}uniform vec3 C;in vec3 P,N;in vec4 K;out vec4 o;
void main(){vec3 n=normalize(N),v=normalize(C-P),q=vec3(dot(n,vec3(.80,.36,-.48)),dot(n,vec3(-.60,.48,-.64)),dot(n,vec3(0.,.80,.60))),a=abs(q);vec2 g=a.x>a.y&&a.x>a.z?q.yz/a.x:a.y>a.z?q.zx/a.y:q.xy/a.z;
float s=g.x+.16*sin(g.y*1.6),e=fwidth(s)+.004,mid=1.-smoothstep(.36-e,.36+e,abs(s)),seam=min(abs(abs(s)-.36),min(1.-abs(g.x),1.-abs(g.y)));
vec3 c=mix(vec3(.025,.10,.36),vec3(.86,.55,.035),mid);c*=mix(.45,1.,smoothstep(.0,.035+e,seam));
o=vec4(pow(lit(c,n,v,1.,2.,hid(P+n*.02,.018,.10)),vec3(1./2.2)),1.);}`
const NET = `uniform float base;in vec3 P,N;in vec4 K;out vec4 o;void main(){vec2 q=vec2(P.x,P.z-base)*10.,h=(fract(q)-.5)*.1,g=.05-abs(h),w=fwidth(P.xz)*.75+.0001,a=(1.-smoothstep(vec2(.0022),vec2(.0022)+w,g))*min(vec2(1.),vec2(.0055)/w+.25);
float top=a.y*smoothstep(.0,.0022,h.y<0.?.05+h.y:0.);o=vec4(vec3(.055,.055,.062)+top*.13,max(a.x,a.y)*.92);}`
const FLAT = `in vec3 P,N;in vec4 K;out vec4 o;void main(){o=K;}`
const TEXT = `${SHADE}${LIT.replace('vec3 film', 'uniform vec3 low;vec3 film')}uniform sampler2D tex;uniform vec3 C;in vec3 P,N;in vec4 K;out vec4 o;void main(){vec3 n=normalize(N);o=vec4(pow(lit(vec3(1.),n,normalize(C-P),.95,0.,hid(P+n*.02,.018,.10)),vec3(1./2.2)),texture(tex,K.xy).a);}`

const EYE_F = 0.461 // the eyes' focal length in picture widths: about 95° across
const NUMBERS = 6

const SHADOWS = 4096 // the shadows' picture, corners to a side
const BLUR = 12 // at most: moments in one frame while the camera turns, as a camera would blur

interface Buffer { vao: WebGLVertexArrayObject; buf: WebGLBuffer; at?: WebGLBuffer; n: number }
interface Look { figures?: boolean; me?: boolean; arm?: boolean; swing?: number; ball?: V3 | null; gap?: number; off?: number }

export class EyeDrawer {
  readonly canvas: HTMLCanvasElement
  private readonly gl: WebGL2RenderingContext
  private readonly progs: Record<'room' | 'body' | 'ball' | 'net' | 'flat' | 'text' | 'shadow', WebGLProgram>
  private readonly at = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>()
  private kept = new Map<string, Buffer>()
  private bodies = new Map<string, Buffer>() // by what they are: a figure that has not changed is not built again
  private readonly dark: { tex: WebGLTexture; buf: WebGLFramebuffer }
  private readonly glass: { tex: WebGLTexture; buf: WebGLFramebuffer; w: number; h: number } // the floor's shine: what stands on it, upside down
  private shadowed = false
  private unused = new Set<string>()
  private quick = false
  private moment = 0 // counts the moments laid over each other: the grain of the shadows differs and evens out
  private taps = 20 // looks at the shadows' picture for one point
  private readonly shadowSize: number
  private air: V3 = [0.05, 0.055, 0.065]
  private low: V3 = [0.3, 0.2, 0.11]
  private hallTex: WebGLTexture | null = null
  private textTex: WebGLTexture | null = null
  private scene: EyeScene | null = null
  private numbers: string[] = []
  private walls: Walls = { end: 7, left: null, right: null }
  private eye!: V3
  private look!: V3
  private near!: V3 // looked at while waiting: nearer the hands
  private zoom = 1.42

  // w × h: the frames' size. fine: drawn at twice that, with rounder shapes (the video; not the picture beside the marks).
  constructor(readonly w: number, readonly h: number, private readonly fine: boolean) {
    this.canvas = Object.assign(document.createElement('canvas'), { width: fine ? w * 2 : w, height: fine ? h * 2 : h })
    const gl = this.canvas.getContext('webgl2', { antialias: true, preserveDrawingBuffer: true, alpha: false })
    if (!gl) throw new Error(t('このパソコンでは3Dを描けません'))
    this.gl = gl
    const prog = (frag: string, vert = VERT) => {
      const p = gl.createProgram()!
      for (const [kind, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
        const s = gl.createShader(kind)!
        gl.shaderSource(s, `#version 300 es\nprecision highp float;\n${src}`); gl.compileShader(s); gl.attachShader(p, s)
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn('eye: shader', gl.getShaderInfoLog(s))
      }
      gl.linkProgram(p)
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${t('このパソコンでは3Dを描けません')} (${gl.getProgramInfoLog(p) ?? ''})`)
      return p
    }
    this.progs = { room: prog(ROOM), body: prog(BODY), ball: prog(BALL_LOOK), net: prog(NET), flat: prog(FLAT), text: prog(TEXT), shadow: prog('void main(){}', SHADOW) }
    const target = (tex: WebGLTexture, depthOnly: boolean, tw: number, th: number) => {
      const buf = gl.createFramebuffer()!
      gl.bindFramebuffer(gl.FRAMEBUFFER, buf)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, depthOnly ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
      if (!depthOnly) {
        const d = gl.createRenderbuffer()
        gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, tw, th); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d)
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      return buf
    }
    const plain = (min: number, mag: number) => { for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, mag], [gl.TEXTURE_MIN_FILTER, min]]) gl.texParameteri(gl.TEXTURE_2D, k, v) }
    const S = Math.min(fine ? SHADOWS : SHADOWS / 2, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number), dark = gl.createTexture()!
    this.shadowSize = S
    gl.bindTexture(gl.TEXTURE_2D, dark); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, S, S); plain(gl.NEAREST, gl.NEAREST)
    this.dark = { tex: dark, buf: target(dark, true, S, S) }
    const gw = w >> 1, gh = h >> 1, glass = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, glass); gl.texStorage2D(gl.TEXTURE_2D, 6, gl.RGBA8, gw, gh); plain(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR)
    this.glass = { tex: glass, buf: target(glass, false, gw, gh), w: gw, h: gh }
  }

  dispose(): void {
    this.forget()
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }

  private forget() { for (const b of this.kept.values()) this.free(b); this.kept.clear(); this.shadowed = false }
  private free(b: Buffer) { this.gl.deleteBuffer(b.buf); if (b.at) this.gl.deleteBuffer(b.at); this.gl.deleteVertexArray(b.vao) }

  private texture(src: TexImageSource | Hall): WebGLTexture {
    const gl = this.gl, x = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, x)
    if ('px' in src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, src.w, src.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(src.px.buffer, src.px.byteOffset, src.px.byteLength))
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src)
    gl.generateMipmap(gl.TEXTURE_2D)
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    return x
  }

  setHall(hall: Hall | null): void {
    if (this.hallTex) this.gl.deleteTexture(this.hallTex)
    this.hallTex = hall && this.texture(hall)
    this.walls = hall?.walls ?? { end: 7, left: null, right: null }
    if (hall) { // the tones round the court and of its floor, for the light that comes back from them
      const mean = (y0: number, y1: number): V3 => {
        const sum: V3 = [0, 0, 0]
        let n = 0
        for (let y = Math.floor(hall.h * y0); y < hall.h * y1; y += 9) for (let x = 0; x < hall.w; x += 9) { for (let c = 0; c < 3; c++) sum[c] += (hall.px[(y * hall.w + x) * 4 + c] / 255) ** 2.2; n++ }
        return V.mul(sum, 1 / Math.max(1, n))
      }
      const sky = mean(0, 0.3), grey = (sky[0] + sky[1] + sky[2]) / 3
      this.air = V.add(V.mix(sky, [grey, grey, grey * 1.12], 0.65), [0.006, 0.007, 0.01]); this.low = mean(0.5, 0.9)
    }
    this.forget()
  }

  // numbers: the blockers' shirts, from the hitter's left; '' for none.
  // quick: whoever has changed is built roughly, while a mark is being dragged.
  setScene(s: EyeScene, numbers: string[], quick = false): void {
    this.scene = s
    this.quick = quick
    this.forget()
    this.unused = new Set(this.bodies.keys())
    const all = s.blockers.flatMap(b => b.hands), mean = (i: number) => all.reduce((v, h) => v + h[i], 0) / all.length
    const x = s.gap ? (s.gap.x0 + s.gap.x1) / 2 : mean(0), z = mean(2)
    this.eye = V.add(s.eye, [-0.11 * s.hand, 0.24, 0.02])
    this.look = [x, 8.72, z + 0.15]
    this.near = [x, BLOCK_Y, z - 0.15]
    // As near as every hand still shows.
    const c = lookAt(this.eye, this.near, EYE_F), wide = Math.max(...all.map(h => { const q = V.sub(h, c.C); return Math.abs(V.dot(q, c.R) / Math.max(0.1, V.dot(q, c.F))) }))
    this.zoom = Math.max(0.7, Math.min(1.42, 0.4 / (wide + 0.08) / EYE_F))
    if (this.textTex) this.gl.deleteTexture(this.textTex)
    const pic = Object.assign(document.createElement('canvas'), { width: 256 * NUMBERS, height: 256 }), g = pic.getContext('2d')!
    Object.assign(g, { font: '700 210px Bahnschrift, "DIN Condensed", Arial', textAlign: 'center', fillStyle: '#fff' })
    numbers.slice(0, NUMBERS).forEach((n, i) => g.fillText(n, 128 + i * 256, 205, 230))
    this.textTex = this.texture(pic)
    this.numbers = numbers
  }

  private upload(m: Mesh | Solid): Buffer {
    const gl = this.gl, buf = gl.createBuffer()!, vao = gl.createVertexArray()!
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, 'v' in m ? m.v : new Float32Array(m), gl.STATIC_DRAW)
    for (const [i, n, off] of [[0, 3, 0], [1, 3, 12], [2, 4, 24]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, off) }
    if (!('v' in m)) return { vao, buf, n: m.length / 10 }
    const at = gl.createBuffer()!
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, at); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i, gl.STATIC_DRAW)
    return { vao, buf, at, n: m.i.length }
  }
  private keep(key: string, make: (m: Mesh) => Solid | void): Buffer {
    let b = this.kept.get(key)
    if (!b) { const m: Mesh = []; b = this.upload(make(m) ?? m); this.kept.set(key, b) }
    return b
  }
  // close: seen from near by, so built finer.
  private body(f: Figure, close: boolean, only?: 0 | 1): Buffer {
    const key = `${close}/${only ?? ''}/${JSON.stringify(f)}`
    const rough = `rough/${key}`, had = this.bodies.get(key) ?? (this.quick ? this.bodies.get(rough) : undefined), as = this.quick && !this.bodies.has(key) ? rough : key
    const b = had ?? this.upload(solid(f, this.quick ? 0.04 : (this.fine ? 1 : 2) * (close ? 0.01 : 0.014), only))
    this.bodies.set(as, b)
    this.unused.delete(as)
    return b
  }
  private draw(b: Buffer) { this.gl.bindVertexArray(b.vao); if (b.at) this.gl.drawElements(this.gl.TRIANGLES, b.n, this.gl.UNSIGNED_INT, 0); else this.gl.drawArrays(this.gl.TRIANGLES, 0, b.n) }
  private once(make: (m: Mesh) => void) { const m: Mesh = []; make(m); const b = this.upload(m); this.draw(b); this.free(b) }

  private loc(p: WebGLProgram, name: string): WebGLUniformLocation | null {
    let m = this.at.get(p)
    if (!m) this.at.set(p, m = new Map())
    if (!m.has(name)) m.set(name, this.gl.getUniformLocation(p, name))
    return m.get(name)!
  }
  private use(p: WebGLProgram, c: Cam) {
    const gl = this.gl
    gl.useProgram(p)
    for (const [k, v] of [['C', c.C], ['R', c.R], ['D', c.D], ['F', c.F]] as const) gl.uniform3fv(this.loc(p, k), v)
    gl.uniform2f(this.loc(p, 'f'), c.f, c.f * this.w / this.h)
    gl.uniform1f(this.loc(p, 'flip'), 1); gl.uniform1f(this.loc(p, 'under'), 1); gl.uniform1i(this.loc(p, 'taps'), this.taps); gl.uniform1f(this.loc(p, 'moment'), this.moment)
    gl.uniform3fv(this.loc(p, 'air'), this.air); gl.uniform3fv(this.loc(p, 'low'), this.low)
    for (const [i, [name, tex]] of ([['tex', null], ['dark', this.dark.tex], ['glass', this.glass.tex]] as const).entries()) {
      gl.uniform1i(this.loc(p, name), i)
      if (tex) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex) }
    }
    gl.activeTexture(gl.TEXTURE0)
  }

  // rough: at the frame's own size, for one of several laid over each other.
  private render(cam: Cam, o: Look, rough = false): void {
    const s = this.scene!, gl = this.gl, { room, body, ball, net, flat, text, shadow } = this.progs, N = this.fine ? 22 : 12
    const W = rough ? this.w : this.canvas.width, H = rough ? this.h : this.canvas.height
    this.taps = rough ? 10 : 20; this.moment = rough ? (this.moment + 1) % 16 : 0
    const swing = o.swing ?? 0, me = hitter(s, s.shirt, s.shorts, swing), gap = s.gap, side = (d: number | null) => (d === null ? [4.2, 6.5] : [d + 0.05, d + 0.5]), blocks = s.blockers.map(b => b.figure)
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    if (!this.shadowed) { // nobody moves but the hitter's arm: once for the scene
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.dark.buf); gl.viewport(0, 0, this.shadowSize, this.shadowSize); gl.clear(gl.DEPTH_BUFFER_BIT)
      gl.useProgram(shadow)
      for (const f of [...blocks, hitter(s, s.shirt, s.shorts)]) this.draw(this.body(f, true))
      for (const f of [...s.far, ...s.mates]) this.draw(this.body(f, false))
      this.draw(this.keep('tapes', m => tapes(m, s.net, N)))
      this.shadowed = true
      for (const k of this.unused) if (this.bodies.has(k)) { this.free(this.bodies.get(k)!); this.bodies.delete(k) }
      this.unused.clear()
    }
    const people = (list: Figure[], close: boolean, flip = 1) => { this.use(body, cam); gl.uniform1f(this.loc(body, 'flip'), flip); for (const f of list) this.draw(this.body(f, close)) }
    const drawBall = (flip = 1) => { this.use(ball, cam); gl.uniform1f(this.loc(ball, 'flip'), flip); this.once(m => ballMesh(m, o.ball!, this.fine ? 12 : 8)) }
    if (o.figures) { // the floor's shine
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.glass.buf); gl.viewport(0, 0, this.glass.w, this.glass.h)
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      people([...blocks, ...(o.me ? [me] : [])], true, -1); people([...s.far, ...s.mates], false, -1)
      if (o.ball) drawBall(-1)
      gl.bindTexture(gl.TEXTURE_2D, this.glass.tex); gl.generateMipmap(gl.TEXTURE_2D)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H)
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)

    this.use(room, cam)
    for (const [k, v] of [['C0', s.cam.C], ['R0', s.cam.R], ['D0', s.cam.D], ['F0', s.cam.F]] as const) gl.uniform3fv(this.loc(room, k), v)
    gl.uniform2f(this.loc(room, 'f0'), s.cam.f, s.cam.f * s.aspect); gl.uniform2f(this.loc(room, 'size'), W, H)
    const [l0, l1] = side(s.near ? this.walls.left : this.walls.right), [r0, r1] = side(s.near ? this.walls.right : this.walls.left)
    gl.uniform4f(this.loc(room, 'edge'), l0, l1, 9 + r0, 9 + r1)
    for (const [k, v] of [['lit', o.figures ? 1 : 0], ['lane', gap ? o.gap ?? 0 : 0], ['off', o.off ?? 0], ['has', this.hallTex ? 1 : 0]] as const) gl.uniform1f(this.loc(room, k), v)
    gl.uniform3fv(this.loc(room, 'from'), s.ball)
    if (gap) gl.uniform4f(this.loc(room, 'way'), gap.x0 - 0.01, BLOCK_Y, gap.x1 + 0.01, BLOCK_Y)
    const shade = [...s.far, ...s.mates].flatMap(p => p.feet.flatMap(q => [q[0], q[1], 0.2, q[2] > 0.1 ? 0 : 0.62]))
    for (const p of [...blocks, me]) shade.push(p.hip[0], p.hip[1], 0.55, 0.2)
    gl.uniform4fv(this.loc(room, 'shade'), [...shade, ...new Array<number>(96).fill(0)].slice(0, 96))
    gl.bindTexture(gl.TEXTURE_2D, this.hallTex)
    gl.depthMask(false)
    this.draw(this.keep('beyond', m => {
      const k: Colour = [0, 0, 0, 0.5], c = (i: number): V3 => [i & 1 ? 54 : -45, i & 2 ? 54 : -36, i & 4 ? 45 : -20]
      for (const [a, b, d, e] of [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]]) quad(m, c(a), c(b), c(d), c(e), [0, 0, 1], k)
    }))
    gl.depthMask(true)
    this.draw(this.keep('room', m => {
      const at = (x: number, y: number, z: number): V3 => (s.near ? [x, y, z] : turned([x, y, z])), up: V3 = [0, 0, 1], floor: Colour = [0, 0, 0, 1], wall: Colour = [0, 0, 0, 0], y = -this.walls.end
      quad(m, at(-60, y, 0), at(70, y, 0), at(70, 45, 0), at(-60, 45, 0), up, floor)
      quad(m, at(-60, y, 0), at(70, y, 0), at(70, y, 60), at(-60, y, 60), up, wall)
      for (const x of [this.walls.left === null ? null : -this.walls.left, this.walls.right === null ? null : 9 + this.walls.right]) {
        if (x !== null) quad(m, at(x, y, 0), at(x, 20, 0), at(x, 20, 0.95), at(x, y, 0.95), up, [0, 0, 0, 0.25])
      }
    }))

    if (o.figures) {
      people(blocks, true); people(s.far, false)
      this.use(text, cam)
      gl.bindTexture(gl.TEXTURE_2D, this.textTex)
      s.blockers.forEach((b, i) => { if (i < NUMBERS && this.numbers[i]) this.draw(this.keep(`number${i}`, () => chestNumber(b.figure, i, NUMBERS))) })
    }
    if (o.ball && o.ball[1] < 9) drawBall()
    if (gap && o.gap) { // the way through, over the net between the hands
      this.use(flat, cam)
      gl.depthMask(false)
      this.once(m => {
        const y = BLOCK_Y + 0.01, a = (k: number): Colour => [0.1, 0.95, 0.74, k * o.gap!], z0 = s.net + 0.01, z1 = z0 + 0.56, z2 = z0 + 0.91
        const sheet = (x0: number, x1: number, lo: number, hi: number, ka: number, kb: number) => {
          const c: [V3, Colour][] = [[[x0, y, lo], a(ka)], [[x1, y, lo], a(ka)], [[x1, y, hi], a(kb)], [[x0, y, hi], a(kb)]]
          for (const i of [0, 1, 2, 0, 2, 3]) m.push(...c[i][0], 0, 1, 0, ...c[i][1])
        }
        sheet(gap.x0, gap.x1, z0, z1, 0.34, 0.34); sheet(gap.x0, gap.x1, z1, z2, 0.34, 0)
        for (const x of [gap.x0, gap.x1]) { sheet(x - 0.008, x + 0.008, z0, z1, 0.95, 0.95); sheet(x - 0.008, x + 0.008, z1, z2, 0.95, 0) }
      })
      gl.depthMask(true)
    }
    gl.depthMask(false)
    this.use(net, cam)
    gl.uniform1f(this.loc(net, 'base'), s.net - 1)
    this.draw(this.keep('net', m => quad(m, [-0.35, 9, s.net - 1], [9.35, 9, s.net - 1], [9.35, 9, s.net], [-0.35, 9, s.net], [0, 1, 0], colour('#000000'))))
    gl.depthMask(true)
    this.use(body, cam)
    this.draw(this.keep('tapes', m => tapes(m, s.net, N)))
    if (o.ball && o.ball[1] >= 9) drawBall()
    if (o.figures) people(s.mates, false)
    if (o.figures && (o.me || o.arm)) {
      const only = o.me ? undefined : s.hand > 0 ? 1 : 0
      this.use(body, cam)
      if (only !== undefined) gl.uniform1f(this.loc(body, 'under'), 0) // the shadows are of the arm as it was at the hit
      if (swing > 0 && swing < 1) { const b = this.upload(solid(me, this.fine ? 0.009 : 0.018, only)); this.draw(b); this.free(b) } // no two frames alike
      else this.draw(this.body(me, true, only))
    }
  }

  private put(out: CanvasRenderingContext2D, cam: Cam, o: Look, alpha = 1, rough = false) {
    if (alpha <= 0) return
    this.render(cam, { figures: true, ...o }, rough)
    out.globalAlpha = alpha
    if (rough) out.drawImage(this.canvas, 0, this.canvas.height - this.h, this.w, this.h, 0, 0, this.w, this.h)
    else out.drawImage(this.canvas, 0, 0, this.w, this.h)
    out.globalAlpha = 1
  }

  // The hitter's own view, n frames into the wait; near: 1 when all the way at the hands.
  private view(n: number, near: number): Cam {
    return lookAt(V.add(this.eye, [Math.sin(n / 21) * 0.008, Math.cos(n / 17) * 0.006, Math.sin(n / 26) * 0.008]), V.mix(this.look, this.near, near), EYE_F * (1 + (this.zoom - 1) * near))
  }

  // How many moments make one frame between two cameras: by how far the picture moves meanwhile. 1: it stands still.
  private moments(a: Cam, b: Cam): number {
    if (!this.fine) return 1
    const px = (V.len(V.sub(a.F, b.F)) + V.len(V.sub(a.C, b.C)) / 5) * a.f * 1280
    return px < 1.5 ? 1 : Math.max(3, Math.min(BLUR, Math.ceil(px / 2.2)))
  }

  // What they see, for the marks' own check.
  still(out: CanvasRenderingContext2D): void { this.put(out, this.view(0, 1), { ball: null, off: 1, gap: 1 }) }

  // One frame of the video. real: the match's own picture, for the frames that show it.
  frame(out: CanvasRenderingContext2D, f: EyeFrame, real: CanvasImageSource | null, jersey: number): void {
    const s = this.scene!, { w, h } = this
    out.imageSmoothingQuality = 'high'
    const match = (a: number) => { if (real && a > 0) { out.globalAlpha = a; out.drawImage(real, 0, 0, w, h); out.globalAlpha = 1 } }
    if (f.kind === 'real') { match(1); return }
    if (f.kind === 'in') { this.put(out, s.cam, { me: true, ball: s.ball }); match(1 - f.k); return }
    if (f.kind === 'fly') {
      const at = (j: number) => ease(f.k + j * 0.6 / 42), M = this.moments(camOnWay(s.cam, this.eye, this.look, EYE_F, at(-0.5)), camOnWay(s.cam, this.eye, this.look, EYE_F, at(0.5)))
      for (let j = 0; j < M; j++) {
        const e = at((j + 0.5) / M - 0.5), own = e > 0.955
        this.put(out, camOnWay(s.cam, this.eye, this.look, EYE_F, e), { me: !own, arm: own, ball: s.ball, off: ease(e * 2.2) }, 1 / (j + 1), M > 1)
      }
      this.edges(out, ease(f.k))
      return
    }
    if (f.kind === 'round') {
      const C = this.view(0, 0).C, at = (j: number) => camRound(C, this.look, EYE_F, Math.max(0, Math.min(1, f.k + j * 0.6 / ROUND))), M = this.moments(at(-0.5), at(0.5))
      for (let j = 0; j < M; j++) {
        this.put(out, at((j + 0.5) / M - 0.5), { ball: s.ball, off: 1 }, 1 / (j + 1), M > 1)
      }
      if (f.n < 8) this.put(out, camRound(C, this.look, EYE_F, f.k), { arm: true, ball: s.ball, off: 1 }, 1 - ease((f.n + 1) / 8))
      this.edges(out, 1)
      return
    }
    if (f.kind === 'hold') {
      const gap = ease((f.n - 6) / 12), cam = this.view(f.n, ease(f.n / 20))
      this.put(out, cam, { ball: s.ball, off: 1, gap })
      this.edges(out, 1)
      this.caption(out, jersey, ease((f.n - 2) / 8))
      return
    }
    const sec = 0.56 * (f.k * 0.55 + 0.45 * f.k * f.k), o: Look = { ball: s.flight(sec), off: 1, gap: 1 - 0.75 * ease((f.n - 20) / 22), swing: ease(sec / 0.1) }, cam = this.view(f.n + HOLD, 1)
    this.put(out, cam, o)
    this.put(out, cam, { ...o, arm: true }, ease(f.k / 0.05) * (1 - ease((sec - 0.13) / 0.12)))
    this.edges(out, 1)
    this.caption(out, jersey, 1 - f.out)
    match(f.out)
  }

  // The picture's edges a little darker, as eyes and lenses have them.
  private edges(c: CanvasRenderingContext2D, a: number) {
    if (a <= 0) return
    const { w, h } = this, g = c.createRadialGradient(w / 2, h / 2, h * 0.45, w / 2, h / 2, w * 0.62)
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${0.26 * a})`)
    c.fillStyle = g; c.fillRect(0, 0, w, h)
  }

  private caption(c: CanvasRenderingContext2D, jersey: number, a: number) {
    if (a <= 0) return
    const k = this.w / 1280, says = t('打つ瞬間の、自分の目')
    c.save()
    c.globalAlpha = a
    c.translate(48 * k, this.h - 98 * k); c.scale(k, k); c.transform(1, 0, -0.12, 1, 0, 0)
    c.textBaseline = 'middle'
    c.font = '800 21px "Segoe UI", "Yu Gothic UI", "Hiragino Sans", sans-serif'
    const wide = c.measureText(says).width + 34
    c.fillStyle = '#D8102E'; c.fillRect(0, 0, 50, 46)
    c.fillStyle = '#0E1116'; c.fillRect(50, 0, wide, 46)
    c.fillStyle = '#fff'; c.textAlign = 'left'; c.fillText(says, 66, 24)
    c.font = '700 30px Bahnschrift, "DIN Condensed", Arial'; c.textAlign = 'center'; c.fillText(String(jersey), 25, 25)
    c.restore()
  }
}
