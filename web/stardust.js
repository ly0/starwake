// A low-frequency interstellar emission field centred on the actual
// navigable stars. Chart coordinates are (east, south, elevation).
// This is a visual field only. No generated particles are chart contacts.
import { stars, lyPerUnit } from './galaxy.js'
import { scenery } from './regions.js'
import { depthFrame } from './viewdepth.js'

import { lattice } from './dustbake.js'
export { lattice }
export const spread = lattice.cell * lyPerUnit
export const sigma = spread * 2.63
export function volumeView(spin, pitch) {
  const m = depthFrame(spin, pitch)
  return {
    right: [m.c, -m.s, 0],
    down: [m.u * m.s, m.u * m.c, -m.t],
    near: [m.x, m.y, m.z],
  }
}

const vertex = `#version 300 es
out vec2 uv;
void main(){
  vec2 xy=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
  uv=vec2(xy.x,1.-xy.y);
  gl_Position=vec4(xy*2.-1.,0.,1.);
}
`
const light = `#version 300 es
precision highp float;
precision highp sampler3D;
in vec2 uv;
out vec4 light;
uniform sampler3D flux, eddies;
uniform vec3 low,extent,right,down,front,eye;
uniform vec2 corner,span;
uniform float exposure,limits,plane,mode;
// Sector-scale structure anchored in chart units, with warm fronts and
// blue scatter. Each ray stops at the far edge or the opacity limit.
vec3 radiance(vec3 p,vec4 sample0,float depth,out float veil){
  vec4 a=textureLod(eddies,p*.00078,0.)-.5;
  vec4 b=textureLod(eddies,p*.00213+a.zyw*.052,0.)-.5;
  vec4 c=textureLod(eddies,p*.0056+b.ywx*.044+a.zxy*.06,0.)-.5;
  vec4 d=textureLod(eddies,p*.0184+c.zxy*.032,0.)-.5;
  float f=a.w*.86+b.x*.52+c.y*.37+d.z*.21;
  float ridges=abs(a.y+.72*b.z+.41*c.w+.26*d.x+.12);
  float density=sample0.a*(.48+.91*smoothstep(-.31,.3,f));
  float dark=1.-smoothstep(.002,.12,ridges);
  float ridge=1.-smoothstep(.01,.12,abs(ridges-.15));
  vec3 tint=clamp(sample0.rgb/max(.01,sample0.a),0.,1.);
  vec3 blue=vec3(.055,.22,.63);
  vec3 glow=mix(blue,vec3(.36,.61,.91),smoothstep(-.16,.18,f));
  vec3 pigment=mix(glow,pow(tint,vec3(2.18)),mode==1.?.89:.42);
  if(mode==2.){
    float z=clamp((depth-plane)/limits,-1.,1.);
    vec3 cool=vec3(.14,.37,.94);
    vec3 warm=vec3(1.,.402,.12);
    pigment=mix(vec3(.42,.59,.79),z>0.?warm:cool,smoothstep(.02,.68,abs(z)));
  }
  float filament=smoothstep(.02,.39,b.w+.68*c.x+.32*d.y);
  float energy=(.102+.38*ridge+.16*smoothstep(-.017,.26,f)+density*.47);
  energy*=.78+.79*filament;
  if(mode==0.||mode==3.)pigment+=vec3(.41,.18,.028)*smoothstep(.05,.26,f)*filament;
  veil=density*(.33+.77*dark);
  return pigment*energy*density*(1.-.91*dark);
}
void main(){
  vec2 pos=corner+span*uv;
  vec3 p=pos.x*right+pos.y*down;
  vec3 axis=front;
  bool inside=mode==3.;
  if(inside){
    // The chart marches from large u to small u. From a star the eye
    // is at u=0. Reverse the axis so that the march also runs outwards.
    float a=(uv.x-.5)*6.28318530718;
    float b=(.5-uv.y)*3.14159265359;
    p=eye;
    axis=-vec3(cos(b)*sin(a),-cos(b)*cos(a),sin(b));
  }
  vec3 inv=1./mix(axis,vec3(1.e-7),lessThan(abs(axis),vec3(1.e-7)));
  vec3 r=(low-p)*inv, s=(low+extent-p)*inv;
  vec3 lower=min(r,s),upper=max(r,s);
  float from=max(lower.x,max(lower.y,lower.z));
  float to=min(upper.x,min(upper.y,upper.z));
  if(inside)to=min(to,0.);
  if(to<=from){light=vec4(0.,0.,0.,1.);return;}
  float ds=max((to-from)/80.,5.);
  // A fixed sequence avoids moving bands every time the ray crosses
  // the next box face. 160 widening samples span its full diagonal.
  if(inside)ds=2.5;
  vec3 sum=vec3(0.);
  float transmittance=1.;
  float u=to-.5*ds;
  for(int i=0;i<160;i++){
    if((!inside&&i>=80)||u<from||transmittance<.045)break;
    vec3 x=p+u*axis;
    vec4 field=textureLod(flux,(x-low)/extent,0.);
    // The immediate neighbourhood has a separate high-resolution
    // sky plate. Fade its low-frequency envelope out around the eye.
    if(inside)field*=smoothstep(3.,31.,-u);
    if(field.a>.004){
      float ext;
      vec3 local=radiance(x,field,u,ext);
      sum+=transmittance*local*ds;
      transmittance*=exp(-.11*ext*ds);
    }
    u-=ds;
    if(inside){u-=.033;ds+=.066;}
  }
  light=vec4(1.-exp(-sum*exposure),1.);
}
`

function graph(gl) {
  const vs = gl.createShader(gl.VERTEX_SHADER)
  const fs = gl.createShader(gl.FRAGMENT_SHADER)
  gl.shaderSource(vs, vertex)
  gl.shaderSource(fs, light)
  gl.compileShader(vs)
  gl.compileShader(fs)
  const program = gl.createProgram()
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)]
    gl.deleteProgram(program)
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    throw Error(info.join(' '))
  }
  gl.useProgram(program)
  gl.deleteShader(vs)
  gl.deleteShader(fs)
  const slot = (name) => gl.getUniformLocation(program, name)
  const locations = Object.fromEntries(
    ['corner', 'span', 'right', 'down', 'front', 'exposure', 'limits', 'plane', 'mode', 'eye'].map(
      (k) => [k, slot(k)],
    ),
  )
  gl.uniform3fv(slot('low'), lattice.origin)
  gl.uniform3fv(
    slot('extent'),
    lattice.size.map((x) => x * lattice.cell),
  )
  const fill = (name, i, xyz, bytes, wrap) => {
    gl.activeTexture(gl.TEXTURE0 + i)
    const tex = gl.TEXTURE_3D
    gl.bindTexture(tex, gl.createTexture())
    gl.texImage3D(tex, 0, gl.RGBA8, ...xyz, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
    for (const w of [gl.TEXTURE_WRAP_R, gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(tex, w, wrap)
    gl.texParameteri(tex, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(tex, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.uniform1i(slot(name), i)
  }
  function viewport(W, H) {
    if (gl.canvas.width === W && gl.canvas.height === H) return
    gl.canvas.width = W
    gl.canvas.height = H
    gl.viewport(0, 0, W, H)
  }
  return {
    upload(data) {
      fill('flux', 0, lattice.size, data.colour, gl.CLAMP_TO_EDGE)
      fill('eddies', 1, [64, 64, 64], data.texture, gl.REPEAT)
    },
    inside({ x, y, z }, width) {
      viewport(width, width / 2)
      gl.uniform3f(locations.eye, x, y, z)
      gl.uniform1f(locations.mode, 3)
      gl.uniform1f(locations.exposure, 0.086)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      return gl.canvas
    },
    render(frame, opts) {
      const { w, h, ox, oy, k, pixel, depthFocus, theme, depthLimit } = opts
      const { right, down, near } = frame
      const scale = Math.min(1.26, pixel, Math.sqrt(1300000 / (w * h)))
      const W = Math.max(1, Math.round(w * scale)),
        H = Math.max(1, Math.round(h * scale))
      viewport(W, H)
      const L = locations
      gl.uniform2f(L.corner, -ox / k, -oy / k)
      gl.uniform2f(L.span, w / k, h / k)
      gl.uniform3fv(L.right, right)
      gl.uniform3fv(L.down, down)
      gl.uniform3fv(L.front, near)
      gl.uniform1f(
        L.plane,
        depthFocus.x * near[0] + depthFocus.y * near[1] + depthFocus.z * near[2],
      )
      gl.uniform1f(L.limits, depthLimit / lyPerUnit)
      gl.uniform1f(L.mode, theme === 'geography' ? 1 : theme === 'depth' ? 2 : 0)
      gl.uniform1f(L.exposure, theme === 'geography' ? 0.084 : theme === 'depth' ? 0.071 : 0.062)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      return gl.canvas
    },
  }
}

// A page has a single optional volume, shared by map sessions. Keep the
// ordinary Canvas chart available on machines without 3D acceleration.
let renderer,
  worker,
  last,
  image,
  unavailable = false
const waiting = new Set()
function unavailableNow() {
  worker?.terminate()
  waiting.clear()
  pending.clear()
  plates.clear()
  renderer = worker = last = image = null
  unavailable = true
}
function prepare(redraw) {
  if (unavailable) return false
  if (renderer) return true
  if (worker) {
    waiting.add(redraw)
    return false
  }
  try {
    const target = document.createElement('canvas')
    const gl = target.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
      powerPreference: 'low-power',
    })
    if (!gl || gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) < Math.max(...lattice.size)) {
      unavailableNow()
      return false
    }
    target.addEventListener('webglcontextlost', () => unavailableNow(), { once: true })
    const view = graph(gl)
    waiting.add(redraw)
    worker = new Worker(new URL('./dustbake.js', import.meta.url), { type: 'module' })
    worker.onerror = () => unavailableNow()
    worker.onmessage = ({ data }) => {
      if (unavailable) return
      worker.terminate()
      worker = null
      try {
        view.upload(data)
        if (gl.getError() !== gl.NO_ERROR) {
          unavailableNow()
          return
        }
        renderer = view
      } catch {
        unavailableNow()
        return
      }
      for (const repaint of waiting) repaint()
      waiting.clear()
    }
    worker.postMessage({
      stars: stars.map(({ x, y, z, region }) => ({ x, y, z, region })),
      palette: scenery,
    })
  } catch (error) {
    unavailableNow()
    console.warn('星图云层', error)
  }
  return false
}
// The flight camera, gate receiver and observatory look at the same
// galaxy from different stars. Keep a small LRU of full-sky plates, not
// a texture per star. The WebGL chart is free to repaint between bakes.
const pending = new Map(),
  plates = new Map()
let scheduled = false
function renderNext() {
  scheduled = false
  if (unavailable || localStorage.swSaver === 'true') {
    pending.clear()
    return
  }
  if (!pending.size || !prepare(schedule)) return
  const [id, paint] = pending.entries().next().value
  pending.delete(id)
  last = image = null
  const width = 768
  const result = document.createElement('canvas')
  try {
    const surface = renderer.inside(stars[id], width)
    result.width = surface.width
    result.height = surface.height
    result.getContext('2d', { alpha: false }).drawImage(surface, 0, 0)
  } catch {
    // Allocation can fail under graphics memory pressure. All three
    // cameras still have the regional survey and star catalogue.
    unavailableNow()
    return
  }
  try {
    plates.set(id, result)
    if (plates.size > 4) plates.delete(plates.keys().next().value)
    for (const f of paint) f(result)
    paint.clear()
  } finally {
    schedule()
  }
}
function schedule() {
  if (!pending.size || scheduled) return
  scheduled = true
  if (window.requestIdleCallback) requestIdleCallback(renderNext, { timeout: 650 })
  else setTimeout(renderNext, 12)
}
export function skyPlume(id, paint) {
  if (unavailable || !stars[id] || localStorage.swSaver === 'true') return
  const surface = plates.get(id)
  if (surface) {
    plates.delete(id)
    plates.set(id, surface)
    paint(surface)
    return
  }
  if (!pending.has(id)) pending.set(id, new Set())
  const batch = pending.get(id)
  batch.add(paint)
  schedule()
  return () => {
    batch.delete(paint)
    if (!batch.size && pending.get(id) === batch) pending.delete(id)
  }
}

export function drawPlume(ctx, opts, redraw) {
  const { k, w, h, ox, oy, pixel, spin, pitch, theme, universe, regional, depthFocus } = opts
  if ((!universe && !regional) || k > 8.2 || localStorage.swSaver === 'true') return false
  if (!prepare(redraw)) return false
  const style = theme === 'geography' ? 1 : theme === 'depth' ? 2 : 0
  const stamp = [
    w,
    h,
    ox,
    oy,
    k,
    pixel,
    spin,
    pitch,
    style,
    style === 2 && depthFocus.id,
    opts.depthLimit,
  ].join(',')
  if (stamp !== last) {
    image = renderer.render(volumeView(spin, pitch), opts)
    last = stamp
  }
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  const energy = style === 1 ? 0.93 : style === 2 ? 0.84 : 0.71
  ctx.globalAlpha = energy * (universe ? 1 : Math.max(0, Math.min(0.78, (8.2 - k) / 6.9)))
  ctx.drawImage(image, 0, 0, w, h)
  ctx.restore()
  return true
}
