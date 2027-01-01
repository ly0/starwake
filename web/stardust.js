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
uniform sampler3D flux, eddies, irradiance;
uniform vec3 low,extent,right,down,front,eye;
uniform vec2 corner,span;
uniform float exposure,limits,plane,mode;
// Bend the long sheets with the curvature of the galactic disk. Continuity
// through the origin matters for rays starting inside the home system.
vec3 radiance(vec3 p,vec4 sample0,float depth,out float veil){
  vec4 source=textureLod(irradiance,(p-low)/extent,0.);
  float phase=1.33*log(1.+length(p.xy)*.012);
  vec3 flow=vec3(mat2(cos(phase),sin(phase),-sin(phase),cos(phase))*p.xy,p.z);
  vec3 drift=flow*vec3(.73,1.,1.18);
  vec4 a=textureLod(eddies,drift*.00034,0.)-.5;
  vec4 b=textureLod(eddies,drift*.00088+a.zyw*.016,0.)-.5;
  vec4 c=textureLod(eddies,drift*.00237+a.wzx*.039+b.ywx*.021,0.)-.5;
  vec4 d=textureLod(eddies,drift*.00574+c.zxy*.014+b.wyz*.027,0.)-.5;
  vec4 e=textureLod(eddies,p*.0107+d.ywx*.017+c.wzx*.026,0.)-.5;
  // Denser curtains extinguish the far side while their illuminated edges
  // scatter the spectra of nearby stars. No tint or grain follows the eye.
  float knots=a.w*.76+b.x*.61+c.y*.4+d.y*.2+e.y*.104;
  float lane=abs(a.y+b.z*.47+c.w*.243+d.x*.112+e.z*.09+.041);
  float cold=1.-smoothstep(.02,.135,lane);
  float shock=1.-smoothstep(.0,.053,abs(lane-.15));
  float clump=smoothstep(-.32,.45,knots);
  float filaments=smoothstep(-.17,.37,b.w+c.x*.54+d.w*.39+e.w*.21);
  float core=source.a;
  float density=sample0.a*(.19+1.49*clump*clump+.44*filaments);
  vec3 tint=clamp(sample0.rgb/max(.01,sample0.a),0.,1.);
  vec3 spectral=source.rgb/(.029+max(source.r,max(source.g,source.b)));
  vec3 scatter=mix(vec3(.086,.22,.66),vec3(.36,.76,.92),clump);
  vec3 reflection=mix(scatter,spectral*spectral,.55);
  float heat=smoothstep(.09,.67,source.b+.34*clump-.43*source.r);
  vec3 front=mix(vec3(1.,.41,.15),vec3(.064,.62,1.),heat);
  vec3 pigment=mix(reflection,front,.37+.34*shock);
  if(mode==1.)pigment=mix(pigment,pow(tint,vec3(2.15)),.8);
  if(mode==2.){
    float z=clamp((depth-plane)/limits,-1.,1.);
    vec3 cool=vec3(.14,.37,.94);
    vec3 warm=vec3(1.,.402,.12);
    pigment=mix(vec3(.42,.59,.79),z>0.?warm:cool,smoothstep(.02,.68,abs(z)));
  }
  float energy=.11+1.04*shock+.32*clump+.78*core;
  energy*=.53+1.54*filaments;
  veil=density*(.39+2.22*cold);
  return pigment*(energy*density*(1.-.985*cold)+core*core*2.05);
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
  // Project the longest chord once per orientation. Anchor sample planes
  // in space so a different entry face cannot reset the integration phase.
  vec3 chord=abs(inv)*extent;
  float ds=inside?2.5:max(3.44,min(chord.x,min(chord.y,chord.z))/126.);
  vec3 sum=vec3(0.);
  float transmittance=1.;
  float u=inside?-.5*ds:ds*(floor(to/ds-.5)+.5);
  for(int i=0;i<160;i++){
    if(u<from||transmittance<.045)break;
    vec3 x=p+u*axis;
    vec4 field=textureLod(flux,(x-low)/extent,0.);
    // The immediate neighbourhood has a separate high-resolution
    // sky plate. Fade its low-frequency envelope out around the eye.
    if(inside)field*=smoothstep(3.,31.,-u);
    if(field.a>.004){
      float ext;
      vec3 local=radiance(x,field,u,ext);
      // Integrate in-scattering over this segment with the same extinction
      // as its far face. Dense sheets should not brighten at grazing angles.
      float tau=.11*ext*ds;
      float pass=exp(-tau);
      float weight=tau<.001?1.-.5*tau:(1.-pass)/tau;
      sum+=transmittance*local*(weight*ds);
      transmittance*=pass;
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
    ['corner', 'span', 'right', 'down', 'front', 'exposure', 'limits', 'plane', 'mode', 'eye'].map((k) => [
      k,
      slot(k),
    ]),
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
    for (const w of [gl.TEXTURE_WRAP_R, gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(tex, w, wrap)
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
      fill('irradiance', 2, lattice.size, data.light, gl.CLAMP_TO_EDGE)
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
      gl.uniform1f(L.plane, depthFocus.x * near[0] + depthFocus.y * near[1] + depthFocus.z * near[2])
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
      stars: stars.map(({ x, y, z, region, star }) => ({ x, y, z, region, star })),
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
