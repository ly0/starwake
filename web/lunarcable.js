import * as T from 'three'
import { createBelt } from './belt.js'
import { protectSight } from './hullscreen.js'

// Reconstruct the trajectory from the server's moon surface vector, dates
// and slip clock. No trajectory state is integrated by the renderer.
const up = new T.Vector3(0, 1, 0)
const v = `varying vec2 tex;
 void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`
const fs = `varying vec2 tex;
uniform vec3 hue;
uniform float tick,band,turn;
void main(){
 float u=tex.x*6.2831853;
 float y=tex.y;
 float filament=pow(max(0.,cos(5.*u+turn*y*9.+tick*.6)),8.);
 float gate=pow(max(0.,sin(17.*y+tick*3.9)),10.);
 float mote=pow(max(0.,sin(y*147.+tick*6.+sin(17.*u))),15.);
 float taper=smoothstep(.0,.03,y)*smoothstep(.0,.018,1.-y);
 float intensity=mix(.95+.53*gate,.13*gate+.57*filament+.035+.18*mote,band);
 gl_FragColor=vec4(mix(hue,vec3(1.25),.36*(1.-band))*intensity,taper*mix(.87,.35,band));
}`
function emitter() {
  const cage = new T.Group()
  const tint = new T.Color(),
    time = { value: 0 }
  for (let b = 0; b < 3; b++) {
    const outer = [0.062, 0.31, 0.52][b],
      inner = [0.035, 0.084, 0.15][b]
    const cast = new T.CylinderGeometry(outer, inner, 1, 32, 1, true)
    cast.translate(0, 0.5, 0)
    const material = new T.ShaderMaterial({
      uniforms: {
        tick: time,
        hue: { value: tint },
        band: { value: b ? 1 : 0 },
        turn: { value: b === 2 ? -1 : 1 },
      },
      vertexShader: v,
      fragmentShader: fs,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
    const beam = new T.Mesh(cast, material)
    beam.raycast = () => {}
    beam.renderOrder = 4
    cage.add(beam)
  }
  return { cage, tint, time }
}
export function deformRefinery(parent, e) {
  const group = new T.Group(),
    aim = new T.Vector3(),
    turn = new T.Quaternion()
  const base = e.id
  const normal = new T.Color(0.13, 0.87, 1.37),
    gold = new T.Color(1.52, 0.72, 0.17),
    idle = new T.Color(0.24, 0.32, 0.39)
  const hue = new T.Color(),
    shade = new T.Color()
  let chunk,
    flux,
    until = 0,
    first,
    flash,
    broken
  const original = parent.userData.release
  group.visible = false
  group.name = 'Lunar lift'
  parent.add(group)
  parent.userData.haul = (m, now, t, slow) => {
    const healthy = m && base === 'yard-' + m.id.toString(16)
    const active = healthy && m.due && m.ray
    if (active) {
      if (!chunk) {
        chunk = protectSight(createBelt(867, 1))
        chunk.traverse((o) => {
          o.raycast = () => {}
        })
        flux = emitter()
        group.add(flux.cage, chunk)
      }
      group.visible = true
      const rem = Math.max(0, Math.min(1, (m.due - (m.pause || now)) / Math.max(1, m.due - m.start)))
      const ratio = 1 / parent.parent.scale.x
      aim.set(m.ray[0], m.ray[2], -m.ray[1])
      const origin = aim.length()
      // Approach a staging point beside the refinery, not its centre.
      const distance = 21 + (origin - 21) * rem
      aim.normalize().applyQuaternion(turn.copy(parent.parent.quaternion).invert())
      first = m.due
      broken = 0
      group.scale.setScalar(ratio)
      chunk.position.copy(aim).multiplyScalar(distance)
      chunk.scale.setScalar(1.35 + 1.2 * Math.cbrt(m.units / 432000))
      hue.copy(m.pause ? idle : rem > 0 ? normal : gold)
      const tick = slow ? 7 : t % 2048
      flux.cage.visible = !m.pause
      flux.cage.quaternion.setFromUnitVectors(up, aim)
      flux.cage.scale.y = distance
      flux.tint.copy(hue)
      flux.time.value = tick
      chunk.userData.phaseGlow(hue, shade.copy(hue).multiplyScalar(0.69))
      chunk.userData.animate(tick)
      return
    }
    if (!chunk) return
    if (healthy && first && m.open >= first && now - m.open < 3 && !slow) {
      first = 0
      until = t + 2.66
      broken = t
      if (!flash) {
        flash = new T.Mesh(
          new T.SphereGeometry(1, 44, 24),
          new T.MeshBasicMaterial({
            color: 0xbbdbff,
            transparent: true,
            opacity: 0,
            blending: T.AdditiveBlending,
            depthWrite: false,
            toneMapped: false,
          }),
        )
        flash.raycast = () => {}
        group.add(flash)
      }
      flash.position.copy(chunk.position)
      flash.material.color.set(m.blue ? 0x61cfff : 0xffd090)
      chunk.visible = false
      flux.cage.visible = false
    }
    if (broken && t < until && flash) {
      const f = (t - broken) / 2.66
      flash.visible = true
      flash.scale.setScalar(1 + 15 * (1 - (1 - f) ** 2))
      flash.material.opacity = 0.73 * (1 - f) ** 4
    } else {
      first = 0
      broken = 0
      group.visible = false
      if (flash) flash.visible = false
      chunk.visible = true
    }
  }
  parent.userData.release = () => {
    original?.()
    parent.remove(group)
    group.traverse((o) => {
      o.geometry?.dispose()
      o.material?.dispose()
      if (o.isInstancedMesh) o.dispose()
    })
  }
}
