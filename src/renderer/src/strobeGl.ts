// What moves on screen, cut out on the graphics card for セットの軌道 (strobe.ts): the video's frame in the
// tube's box, kept where it differs from the floor's (soft from `key` to twice it) inside the tube. The
// frame never comes back to the page (reading it back every frame was what made playback stutter): it goes to
// a texture and the cut-out is a canvas the 2D layer draws. The difference is strobe.ts's pixelDiff.
import { STROBE_CHROMA, STROBE_KEY } from '../../shared/strobe'

const VERT = `attribute vec2 p; varying vec2 uv;
void main() { uv = vec2(p.x, 1.0 - p.y); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`
const FRAG = `precision mediump float; varying vec2 uv;
uniform sampler2D video, floor, tube; uniform vec4 src; uniform float key, chroma;
void main() {
  vec4 c = texture2D(video, src.xy + uv * src.zw);
  vec3 e = (c.rgb - texture2D(floor, uv).rgb) * 255.0;
  float y = abs(dot(e, vec3(0.299, 0.587, 0.114)));
  float cb = abs(dot(e, vec3(-0.168736, -0.331264, 0.5))), cr = abs(dot(e, vec3(0.5, -0.418688, -0.081312)));
  float d = max(y, chroma * max(cb, cr));
  float a = clamp((d - key) / key, 0.0, 1.0) * texture2D(tube, uv).a;
  gl_FragColor = vec4(c.rgb * a, a);
}`

export interface MovingCut { canvas: OffscreenCanvas; draw: (video: HTMLVideoElement, src: { x: number; y: number; w: number; h: number }) => boolean; dispose: () => void }

// floor: the box's floor (RGBA, box.w × box.h); tube: one alpha per pixel. Null where WebGL is not to be had.
export function movingCut(w: number, h: number, floor: Uint8ClampedArray, tube: Uint8ClampedArray, key = STROBE_KEY): MovingCut | null {
  const canvas = new OffscreenCanvas(w, h)
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true })
  if (!gl) return null
  const shader = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s }
  const prog = gl.createProgram()!
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null
  gl.useProgram(prog)
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
  const at = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0)
  const texture = (unit: number, name: string) => {
    const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    gl.uniform1i(gl.getUniformLocation(prog, name), unit)
    return t
  }
  const tv = texture(0, 'video')
  const tf = texture(1, 'floor'); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(floor.buffer, floor.byteOffset, floor.byteLength))
  const tubeRgba = new Uint8Array(w * h * 4); tube.forEach((a, p) => { tubeRgba[p * 4 + 3] = a })
  const tt = texture(2, 'tube'); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, tubeRgba)
  gl.uniform1f(gl.getUniformLocation(prog, 'key'), key)
  gl.uniform1f(gl.getUniformLocation(prog, 'chroma'), STROBE_CHROMA)
  const srcAt = gl.getUniformLocation(prog, 'src')
  gl.viewport(0, 0, w, h)
  return {
    canvas,
    draw: (video, src) => {
      const vw = video.videoWidth, vh = video.videoHeight
      if (!vw || !vh) return false
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tv)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video)
      gl.uniform4f(srcAt, src.x / vw, src.y / vh, src.w / vw, src.h / vh)
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      return true
    },
    dispose: () => { for (const t of [tv, tf, tt]) gl.deleteTexture(t); gl.deleteBuffer(buf); gl.deleteProgram(prog) },
  }
}
