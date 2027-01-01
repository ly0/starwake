import * as T from 'three'

// One optical event. The film pass below also supports deterministic
// scrubbing in the theatre. In flight the HUD whites out with the scene.
export const whiteoutTime = 1.68
export const revealAt = 0.26
export function exposureAt(age) {
  if (!(age > 0 && age < whiteoutTime)) return 0
  return T.MathUtils.smoothstep(age, 0, 0.16) * (1 - T.MathUtils.smoothstep(age, 0.61, whiteoutTime)) ** 2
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
    float white=1.-smoothstep(.61,1.19,time);
    float bloom=exp(-max(time-.60,0.)*2.9)*(core*.83+ray*.78);
    float alpha=clamp(peak*film+bloom*(1.-peak)*smoothstep(0.,.057,time), 0.,1.);
    vec3 tint=mix(vec3(.58,.76,.98),vec3(1.,.84,.64),clamp(core+ray+.23,0.,1.));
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
    if (renderer && camera) {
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
    }
    if (shade) shade.style.opacity = String(1 - peak)
    const phase = peak > 0.98 ? 'white' : age < revealAt ? 'rise' : 'recover'
    if (canvas.dataset.exposure !== phase) canvas.dataset.exposure = phase
  }
  // A dropped frame must not spend the peak before it is displayed.
  // Keep a presentation clock independent of the simulation and of camera
  // changes. A late join, hidden tab or a second loss cannot replay it.
  const center = new T.Vector3()
  let pulse, glare, last = -Infinity, resumed = -Infinity
  function end() {
    if (!pulse) return
    glare?.remove()
    pulse.notify?.(false)
    pulse = null
  }
  if (canvas.id === 'world') {
    document.addEventListener('visibilitychange', () => {
      resumed = performance.now() * 0.001
      end()
    })
  }
  function battle(renderer, camera, state, t, quiet) {
    if (pulse && (quiet || document.hidden || !state.ruptures?.includes(pulse.loss))) end()
    for (const loss of state.ruptures || []) {
      if (!loss.ruin || loss.exposed != null || t < loss.ignite) continue
      loss.exposed = false
      if (pulse || quiet || document.hidden || loss.start < resumed ||
          t - last < whiteoutTime || t - loss.ignite >= whiteoutTime) continue
      center.fromArray(loss.center)
      // A close pass can put the hit triangle outside the view while
      // the tower fills the screen. The firing pilot also sees the flare
      // from a chase camera pointed back along the ship.
      const point = loss.flashPoint || center
      const assault = state.scene?.siege
      const leading = assault?.lead === state.id && assault.result === 'won' &&
        loss.victim === 'yard-' + assault.post.toString(16)
      if (!leading && loss.source !== state.id && (!camera || (!inSight(camera, center, loss.radius) &&
          !inSight(camera, point, loss.radius)))) continue
      loss.exposed = true
      last = t
      pulse = { loss, start: t, point: point.clone(), notify: state.onPortGlare }
      // The compositor keeps the pulse visible during shader compilation
      // and low-power frame pacing. The layer never takes pointer focus.
      if (!glare) {
        glare = document.createElement('div')
        glare.id = 'port-glare'
        glare.setAttribute('aria-hidden', 'true')
      }
      document.body.append(glare)
      pulse.notify?.(true)
    }
    if (pulse && t - pulse.start >= whiteoutTime) end()
    expose(renderer, camera, pulse ? t - pulse.start : 0, pulse?.point)
  }
  return { expose, battle, inSight }
}
