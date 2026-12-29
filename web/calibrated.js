import * as T from 'three'
import { distantCores } from './deepfield.js'
import { portLights } from './portlights.js'
import { alignClouds } from './dustlight.js'
import { limb, dustBands, reach } from './limb.js'
import { parameters, writeSphere } from './telescope.js'
import { coversRay, fieldAt } from './parallax.js'
import { reflection, fillGain, bounceGain } from './yardfill.js'
import { cameraLight, reflectedGain, sunlight } from './solarflux.js'
import { ringScreen } from './ringray.js'
import { solarExposure } from './daylight.js'
import { flightField } from './sightline.js'

// Each disk is submitted in the opaque render queue before local geometry.
// Use the actual inverse projection, including the offset that leaves room
// for the console. Tight bounds save fill rate for small moons.
const vertex = `
uniform vec4 clip;
varying vec2 xy;
void main(){
  xy=clip.xy+position.xy*clip.zw;
  gl_Position=vec4(xy,1.,1.);
}`
export function starChart(scene, load) {
  const geo = new T.PlaneGeometry(2, 2),
    layers = []
  const at = flightField()
  const lights = portLights(scene)
  let exposure = cameraLight(null)
  let showing = null,
    visibility = 0
  const pickFrame = new T.Matrix3()
  let skyRotation
  const surfaces = []
  function target(direction) {
    if (!showing || !surfaces.length) return
    const ray = direction.clone().applyMatrix3(pickFrame)
    let selected,
      depth = Infinity
    for (const { q, radius } of surfaces) {
      const cos = ray.x * q.n[0] + ray.y * q.n[1] + ray.z * q.n[2]
      if (cos <= 0) continue
      const d = q.distance
      const z = (q.radius / d) ** 2 - (1 - cos * cos)
      if (z < 0) continue
      const entry = d * (cos - Math.sqrt(z))
      if (entry < depth) {
        depth = entry
        // Neither the artistic ring bands nor a bloom is solid. A tiny
        // disk may obscure another body without being a usable click target.
        selected = radius >= 1.5 ? q : null
      }
    }
    if (selected) return { id: showing.id, way: showing.way, body: selected }
  }
  const basis = new T.Matrix3()
  const axis = new T.Vector3()
  const shared = {
    slope: { value: new T.Vector2() },
    toWorld: { value: basis },
    sensorShift: { value: new T.Vector2() },
    linearOutput: { value: 0 },
    stellarHue: { value: new T.Color() },
    stellarAngle: { value: 0 },
    airNoise: { value: null },
    density: { value: 1 },
  }
  const deep = distantCores(scene, shared.linearOutput)
  function layer(n) {
    if (layers[n]) return layers[n]
    const u = {
      ...Object.fromEntries(Object.entries(parameters()).map(([k, v]) => [k, { value: v }])),
      ...shared,
      cinema: { value: 0 },
      dust: { value: 0 },
      clip: { value: new T.Vector4() },
    }
    const paint = new T.ShaderMaterial({
      uniforms: u,
      vertexShader: vertex,
      fragmentShader: limb,
      depthWrite: false,
      depthTest: false,
      transparent: false,
      blending: T.CustomBlending,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrc: T.SrcAlphaFactor,
      blendEquation: T.AddEquation,
    })
    const obj = new T.Mesh(geo, paint)
    obj.frustumCulled = false
    obj.renderOrder = -990 + n
    scene.add(obj)
    const entry = { obj, u }
    layers.push(entry)
    return entry
  }
  function hide(n) {
    for (let j = n; j < layers.length; j++) {
      layers[j].obj.visible = false
      layers[j].u.relief.value = null
    }
  }
  function visibleTextures(active) {
    for (const { obj, u } of layers) if (obj.visible) active.add(u.relief.value)
  }
  function blocked(q) {
    if (!showing) return false
    for (const d of showing.discs) {
      if (coversRay(d, q)) return true
    }
    return false
  }
  const displacement = new T.Vector3()
  function sync(camera, mode, u, _drive, renderer) {
    surfaces.length = 0
    lights.clear()
    deep.clear()
    if (!mode) {
      if (showing) hide(0)
      showing = null
      u.chartEnabled.value = 0
      u.irradiance.value = 1
      return
    }
    const observation =
      mode.field && !mode.trip ? { chart: mode.field, fade: 1 } : at(mode.id, mode.way, mode.trip)
    const { fade } = observation
    let { chart } = observation
    if (mode.dollyFrom) {
      displacement.subVectors(camera.position, mode.dollyFrom).applyMatrix3(mode.inertial)
      const [x, y, z] = chart.origin
      chart = fieldAt(
        chart.id,
        chart.way,
        [x + displacement.x, y + displacement.y, z + displacement.z],
        chart.historical,
      )
    }
    showing = chart
    visibility = fade
    alignClouds(u, chart.id, chart.origin)
    const sun = chart.light
    u.chartEnabled.value = mode.instrument ? 1 : 0
    u.sun.value.fromArray(sun.n).applyMatrix3(mode.local)
    u.skyBasis.value.copy(mode.inertial)
    pickFrame.copy(mode.inertial)
    skyRotation = mode.local
    u.solarSize.value = Math.sin(sun.half)
    // Even at cruise the shear layer admits some light. Preserve real
    // silhouettes until the trajectory actually intersects a body.
    const density = fade
    // Leave the instrumental core to the sphere. Scatter has no hard edge.
    const screen = ringScreen(chart)
    const amount = screen?.remaining ?? solarExposure(chart).fraction
    exposure = cameraLight(sunlight(chart))
    if (screen) exposure.veil *= screen.factor
    u.irradiance.value = exposure.halo
    u.chartGlow.value =
      sun.spectral === 5 ? 0 : Math.min(1.35, Math.pow(Math.sin(sun.half) * 258, 0.66)) * density * amount
    u.intensity.value = amount * density
    if (!density) {
      hide(0)
      return
    }
    const z = camera.projectionMatrix.elements
    const cam = camera.matrixWorld.elements
    basis.set(cam[0], cam[4], -cam[8], cam[1], cam[5], -cam[9], cam[2], cam[6], -cam[10])
    basis.premultiply(mode.inertial)
    shared.slope.value.set(1 / z[0], 1 / z[5])
    shared.sensorShift.value.set(z[8], z[9])
    shared.density.value = density
    shared.stellarHue.value.set(sun.tint)
    shared.stellarAngle.value = sun.half
    shared.airNoise.value = u.dustGrid?.value ?? null
    shared.linearOutput.value = u.linearOutput.value
    const focal = renderer.domElement.height * z[5] * 0.5
    const fieldRadius = Math.atan(Math.hypot((1 + Math.abs(z[8])) / z[0], (1 + Math.abs(z[9])) / z[5]))
    deep.sync(mode, basis, z, renderer.getPixelRatio())
    lights.sync(camera, mode, chart, focal, fieldRadius, u)
    const visible = []
    for (const q of chart.discs) {
      const dust = dustBands(q, !mode.instrument || screen?.bands.some((b) => b.body === q))
      if (q.shadow?.full && !dust) continue
      const extent = reach(q, dust)
      axis.fromArray(q.n).applyMatrix3(mode.local).transformDirection(camera.matrixWorldInverse)
      const cosine = -axis.z
      if (cosine < Math.cos(Math.min(Math.PI, extent + fieldRadius))) continue
      const radius = (focal * Math.tan(q.half)) / Math.max(1e-6, cosine * cosine)
      if (radius < 0.29) continue
      let cx = 0,
        cy = 0,
        rx = 1,
        ry = 1
      if (cosine > 0.36 && extent < 0.23) {
        const tan = extent / (cosine * (cosine - Math.sin(extent))) + 4 / focal
        cx = (z[0] * axis.x) / cosine - z[8]
        cy = (z[5] * axis.y) / cosine - z[9]
        rx = tan * z[0]
        ry = tan * z[5]
        if (cx + rx < -1 || cx - rx > 1 || cy + ry < -1 || cy - ry > 1) continue
      }
      if (!mode.trip) surfaces.push({ q, radius })
      // The special inner-corona and accretion scenes draw the emitter
      // in the sky pass. Retain its physical disc for ray intersections.
      if (
        q.type === 'star' &&
        !mode.instrument &&
        (q.spectral === 5 || (u.place.value === 4 && u.solarSize.value > 0.003))
      )
        continue
      visible.push({ q, dust, center: [axis.x, axis.y, cosine], radius, cx, cy, rx, ry })
    }
    visible.sort((a, b) => b.q.distance - a.q.distance)
    let n = 0
    for (const { q, dust, center, radius, cx, cy, rx, ry } of visible) {
      const { obj, u: uniforms } = layer(n++)
      obj.visible = true
      uniforms.clip.value.set(cx, cy, rx, ry)
      writeSphere(uniforms, chart, q, center, load, radius, 1, mode.cloudDetail)
      uniforms.primaryGain.value = mode.instrument ? 1 : reflectedGain(sun, q)
      uniforms.dust.value = dust
      uniforms.cinema.value = mode.instrument
        ? 0
        : mode.cloudDetail === 1 && shared.airNoise.value && shared.linearOutput.value
          ? 2
          : 1
      uniforms.stellarTime.value = u.clock.value
    }
    hide(n)
  }
  // Directional sunlight follows the observed primary. Exposure and the
  // cool fill keep hull details legible beyond the belt and in shadow.
  const cooler = new T.Color(0xaedbff),
    tint = new T.Color()
  function fill(light, mode) {
    if (!light) return
    light.intensity = 0
    if (!showing || visibility <= 0) return
    const { color, power, n } = reflection(mode.dollyFrom ? mode.field : showing)
    if (power === 0) return
    light.color.copy(color)
    light.position.fromArray(n).applyMatrix3(mode.local)
    light.intensity = visibility * power
  }
  function illuminate(key, bounce, energy, primary, mode, reflected) {
    fill(reflected, mode)
    if (!showing) return
    const lamp = mode.dollyFrom ? mode.field : showing
    const sun = lamp.light
    const beam = mode.dollyFrom ? cameraLight(sunlight(lamp)) : exposure
    const amount = ringScreen(lamp)?.remaining ?? solarExposure(lamp).fraction
    // Keep the two environment lights independent of the solar beam.
    // Display exposure compresses full-light intensities at distant orbits.
    // Only the direct term uses the stellar disk area still visible here.
    if (primary && !mode.instrument && sun.spectral !== 5) {
      primary.position.fromArray(sun.n).applyMatrix3(mode.local)
      primary.color.set(sun.tint).lerp(tint.set(0xfff6e9), 0.34)
      // Scale diffuse illumination at the actual observer, including during
      // a fold. Keep artificial lights, panels and engine emission independent.
      primary.intensity = amount * (2.92 * beam.direct + energy * 2.4)
      key.intensity *= fillGain(amount, beam.ambient)
      bounce.intensity *= bounceGain(amount, beam.ambient)
      if (reflected) reflected.intensity *= beam.direct
      if (mode.eclipseLighting) {
        key.position.copy(primary.position)
        key.color.copy(primary.color).lerp(tint.set(0xffb774), 0.52)
        // Photographic fill for a backlit fleet. Admission remains
        // zero in total eclipse, and recovers smoothly on the lit side.
        primary.intensity *= 1.22 + 3.78 * Math.exp(-3.25 * Math.max(0, amount - 0.19))
        key.intensity *= 0.34 * T.MathUtils.smoothstep(amount, 0, 0.16)
        bounce.intensity *= 0.25
        bounce.color.setHex(0x85bfff)
        if (reflected) reflected.intensity *= 0.31
      }
      return
    }
    if (primary) {
      primary.position.set(-1, 0.24, 2)
      primary.color.setHex(0x9abfff)
      primary.intensity = 0.31
    }
    if (!mode.instrument) return
    key.position.fromArray(sun.n)
    key.color.set(sun.tint).lerp(tint.set(0xfff4e4), 0.49)
    key.intensity = (3.38 + 0.58 * Math.min(1, sun.half * 310) + energy * 2.4) * amount
    const planet = showing.bodies.reduce((a, b) => (a.half > b.half ? a : b))
    bounce.color.copy(cooler).lerp(tint.set(planet.tint), 0.25 * Math.min(1, planet.half * 7))
    bounce.intensity = 2.06 - 0.53 * amount
    bounce.position.copy(key.position).multiplyScalar(-0.85)
    bounce.position.y += 1.04
    bounce.position.x += 0.48
  }
  function aperture() {
    if (!showing || showing.light.spectral === 5 || !(visibility * exposure.veil > 0)) return null
    return {
      light: showing.light,
      gain: visibility * exposure.veil,
      local: skyRotation,
      blockers: solarExposure(showing).list,
    }
  }
  return {
    sync,
    blocked,
    visibleTextures,
    illuminate,
    target,
    aperture,
    primaryDisk: () => showing?.light,
  }
}
