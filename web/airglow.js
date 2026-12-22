// Engine wash and sensor fan share the floating, metre-scale
// tangent scene. No interaction or survey completion is inferred here.
import * as T from 'three'
import { smooth, basis } from './crust.js'
import { entrained } from './rotorwash.js'
import { localPoint } from './terrainkit.js'
import { closestSpecies } from './flightcards.js'

const up = new T.Vector3(0, 1, 0),
  v3 = (x, y, z) => new T.Vector3(x, y, z)
function volume(body, color = 0x9cffed) {
  const m = new T.ShaderMaterial({
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      tone: { value: new T.Color(color) },
      cycle: { value: 0 },
      power: { value: 0 },
      clock: { value: 0 },
    },
    vertexShader: `
       #include <common>
       #include <logdepthbuf_pars_vertex>
       varying vec2 cell;
       void main(){
          cell=uv;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          #include <logdepthbuf_vertex>
       }
    `,
    fragmentShader: `
       #include <common>
       #include <logdepthbuf_pars_fragment>
       varying vec2 cell;
       uniform float cycle,power,clock;
       uniform vec3 tone;
       void main(){
          #include <logdepthbuf_fragment>
          float alpha=.0;
          vec3 tint=tone;
          ${body}
          gl_FragColor=vec4(tint,max(0.,alpha)*power);
          #include <colorspace_fragment>
       }
    `,
  })
  m.forceSinglePass = true
  return m
}
const scanFan = `
  float s=cell.y;
  float line=pow(abs(cos(cell.x*87.96459)),96.);
  float sweep=1.-smoothstep(.0,.067,abs(fract(1.-s+cycle*3.)-.5));
  float rings=smoothstep(.91,1.,cos(s*81.-clock*6.));
  alpha=(.026+.067*line+.121*sweep+.025*rings)*(.51+.49*s);
  tint+=vec3(.243,.42,.6)*sweep;
`
const radiance = `
  vec2 p=(cell-.5)*2.;
  float r=length(p);
  float rim=abs(r-.89);
  float wave=1.-smoothstep(.0,.085,abs(r-fract(cycle*2.31)));
  float ray=cos(atan(p.y,p.x)*24.-clock*2.33);
  alpha=exp(-3710.*rim*rim)*(.83+.33*ray)+.53*wave+.14*(1.-smoothstep(.51,.78,r))+.23*exp(-17.*r*r);
`
export function airglow(c, active, fleet, U) {
  const beam = volume(scanFan),
    hot = volume(radiance, 0x64e6fa)
  const fan = new T.Mesh(new T.CylinderGeometry(1, 0.004, 1, 48, 1, true).translate(0, 0.5, 0), beam)
  const reading = new T.Mesh(new T.PlaneGeometry(2, 2), hot)
  const spray = entrained(c, fleet.local, U)
  const shared = []
  const root = new T.Group()
  root.add(fan, reading, spray.mesh)
  const beamAxis = new T.Vector3()
  function update(state, cam, t, pixels, inspect) {
    const k = state.reading
    spray.update(state, cam, t, pixels)
    for (const [i, slot] of fleet.others.entries()) {
      if (!shared[i] && slot.field.blast.value > 0.002) {
        const next = entrained(c, slot.field, U)
        shared[i] = next
        root.add(next.mesh)
      }
      shared[i]?.update(slot.state, cam, t + 3.731 * (i + 1), pixels)
    }
    fan.visible = reading.visible = false
    if (!k || inspect) return
    const q =
      k < 8
        ? c.chart.signals[k - 3]
        : k < 13
          ? c.chart.samples[k - 8]
          : closestSpecies(c.chart, state, k - 13)
    if (!q) return
    const focus = v3(...localPoint(basis(state.at), c.R, q.at, q.height ?? q.h))
    focus.y += k < 8 ? -state.height : k < 13 ? 13 - state.height : 2.7 - state.height
    const own = active.node
    fan.position.set(0, 1.7, -12.4).applyQuaternion(own.quaternion)
    if (k < 8 && focus.length() < 22) {
      focus.set(0, 3.4, -64).applyQuaternion(own.quaternion)
    }
    const step = beamAxis.copy(focus).sub(fan.position),
      r = step.length()
    if (r < 2) return
    const pct = (state.pulse || 0) / 13
    const width = Math.min(k < 8 ? 34 : k < 13 ? 17 : 14, 2.7 + r * 0.058)
    const reach = width * (0.73 + 0.32 * smooth(pct * 4))
    fan.visible = reading.visible = true
    fan.quaternion.setFromUnitVectors(up, step.normalize())
    fan.scale.set(reach, r, reach)
    reading.quaternion.copy(cam.quaternion)
    reading.position.copy(focus)
    reading.scale.setScalar(Math.max(reach * 1.08, 0.019 * r))
    for (const m of [hot, beam]) {
      m.uniforms.power.value = 0.82 + smooth(pct * 5) * 0.34
      m.uniforms.cycle.value = pct
      m.uniforms.clock.value = t
    }
  }
  return {
    root,
    update,
    dispose() {
      for (const obj of root.children) {
        obj.geometry.dispose()
        obj.material.dispose()
      }
    },
  }
}
