import * as T from 'three'

// A single clipped exposure over the rendered scene, including the bridge.
// HUD and pointer targets stay live throughout the exposure. Time is supplied
// by the simulation view or the theatre playhead, never a CSS animation.
export const whiteoutTime = 1.48
export const revealAt = 0.205
export function exposureAt(age) {
  if (!(age > 0 && age < whiteoutTime)) return 0
  return T.MathUtils.smoothstep(age, 0, 0.173) * (1 - T.MathUtils.smoothstep(age, 0.276, whiteoutTime)) ** 2
}

const vertex = `
  varying vec2 screen;
  void main() {
    screen = position.xy;
    gl_Position = vec4(position.xy, 0., 1.);
  }
`
const fragment = `
  varying vec2 screen;
  uniform vec2 source;
  uniform float aspect, time, peak;
  void main(){
    vec2 d=(screen-source)*vec2(aspect,1.);
    float r=length(d);
    float ray=exp(-abs(d.y)*38.)*exp(-abs(d.x)*.93);
    float core=exp(-r*r*2.8);
    float edge=1.-smoothstep(.15,.56,r-28.*time);
    float film=mix(edge,1.,smoothstep(.072,.163,time));
    float white=1.-smoothstep(.28,.72,time);
    float bloom=exp(-max(time-.12,0.)*4.)*(core*.72+ray*.63);
    float alpha=clamp(peak*film+bloom*(1.-peak)*smoothstep(0.,.057,time), 0.,1.);
    vec3 tint=mix(vec3(.57,.72,.91),vec3(1.,.79,.55),clamp(core+ray+.23,0.,1.));
    tint=mix(tint,vec3(1.),white);
    gl_FragColor=vec4(tint,alpha);
  }
`

export function portExposure(canvas) {
  const v = new T.Vector3()
  const u = {
    source: { value: new T.Vector2() },
    aspect: { value: 1 },
    peak: { value: 0 },
    time: { value: 0 },
  }
  const shade = canvas.parentElement?.querySelector('#shade')
  let layer, lens
  function make() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
    const m = new T.ShaderMaterial({
      uniforms: u,
      vertexShader: vertex,
      fragmentShader: fragment,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      toneMapped: false,
    })
    layer = new T.Scene()
    lens = new T.Camera()
    const sheet = new T.Mesh(g, m)
    sheet.frustumCulled = false
    layer.add(sheet)
  }
  // Test once, on the leading edge. Turning towards a distant wreck or
  // returning from a hidden tab must not trigger another full-field pulse.
  function inSight(camera, point, radius) {
    v.copy(point).applyMatrix4(camera.matrixWorldInverse)
    if (-v.z + radius < camera.near || -v.z - radius > camera.far) return false
    if (v.z >= 0) return false
    const size = (radius * camera.projectionMatrix.elements[5]) / -v.z
    v.applyMatrix4(camera.projectionMatrix)
    return size > 0.035 && Math.abs(v.x) < 1.01 + size / camera.aspect && Math.abs(v.y) < 1.01 + size
  }
  function expose(renderer, camera, age, point) {
    const peak = exposureAt(age)
    if (peak < 0.001 || !point) {
      if (canvas.dataset.exposure) {
        delete canvas.dataset.exposure
        shade?.style.removeProperty('opacity')
      }
      return
    }
    if (!layer) make()
    v.copy(point).project(camera)
    u.source.value.set(T.MathUtils.clamp(v.x, -1, 1), T.MathUtils.clamp(v.y, -1, 1))
    u.aspect.value = camera.aspect
    u.peak.value = peak
    u.time.value = age
    const clear = renderer.autoClear
    renderer.autoClear = false
    try {
      renderer.render(layer, lens)
    } finally {
      renderer.autoClear = clear
    }
    if (shade) shade.style.opacity = String(1 - peak)
    const phase = peak > 0.98 ? 'white' : age < revealAt ? 'rise' : 'recover'
    if (canvas.dataset.exposure !== phase) canvas.dataset.exposure = phase
  }
  let last = -Infinity
  function battle(renderer, camera, state, t, quiet) {
    let brightest = 0,
      age = 0,
      point
    for (const loss of state.ruptures || []) {
      if (!loss.ruin) continue
      const dt = t - loss.ignite
      if (dt < 0) continue
      if (loss.exposed == null) {
        loss.exposed =
          !quiet &&
          !document.hidden &&
          dt < 0.33 &&
          loss.ignite - last > whiteoutTime &&
          !!loss.flashPoint &&
          inSight(camera, loss.flashPoint, loss.radius)
        if (loss.exposed) last = loss.ignite
      }
      if (quiet || document.hidden) loss.exposed = false
      if (!loss.exposed) continue
      const value = exposureAt(dt)
      if (value > brightest) {
        brightest = value
        age = dt
        point = loss.flashPoint
      }
    }
    expose(renderer, camera, age, point)
  }
  return { expose, battle, inSight }
}
