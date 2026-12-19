// A sightline through the actual 3D launch tunnel. The body stays at
// infinity when the observer moves around the berth. Use the same
// centre, phase vector, radius and materials as the optical instrument.
import * as T from 'three'
import { fieldAt } from './parallax.js'
import { surface, panorama, setSurveySky, parameters, writeSphere } from './telescope.js'
import { alignClouds, dropLight, backdrop, sightLight } from './dustlight.js'
import { dustBands, reach } from './ringlight.js'

export function apertureBasis(target, roll) {
  const body = new T.Vector3(...target.n)
  const toDay = new T.Vector3(...target.light).projectOnPlane(body)
  if (toDay.lengthSq() < 1e-12)
    toDay
      .set(Math.abs(body.x) > 0.9 ? 0 : 1, Math.abs(body.x) > 0.9 ? 1 : 0, 0)
      .projectOnPlane(body)
  toDay.normalize()
  const radius = target.half
  const aim = radius - Math.min(0.036, radius * 0.15)
  const forward = body.clone().multiplyScalar(Math.cos(aim)).addScaledVector(toDay, Math.sin(aim))
  const up = toDay.clone().multiplyScalar(Math.cos(aim)).addScaledVector(body, -Math.sin(aim))
  up.applyAxisAngle(forward, roll)
  const right = new T.Vector3().crossVectors(forward, up)
  return new T.Matrix3().setFromMatrix4(new T.Matrix4().makeBasis(right, up, forward.negate()))
}

const vertex = `
varying vec2 xy;
varying vec3 bearing;
uniform mat3 aperture;
void main(){
  vec4 p=modelMatrix*vec4(position,1.);
  // Interpolate the unnormalised ray on the physical plane of the window.
  // Its projection therefore follows both camera dolly and head rotation.
  bearing=aperture*(p.xyz-cameraPosition);
  xy=uv;
  gl_Position=projectionMatrix*viewMatrix*p;
}
`
const night =
  panorama +
  `
varying vec3 bearing;
uniform sampler2D chart;
uniform vec3 halo;
uniform vec3 glazeAxis;
void main(){
  vec3 n=normalize(bearing);
  vec2 at=vec2(.5+atan(n.x,-n.z)*.1591549431,.5+asin(clamp(n.y,-1.,1.))*.3183098862);
  vec3 col=skyAt(n)+texture2D(chart,at).rgb;
  float glaze=pow(1.-abs(dot(n,glazeAxis)),2.);
  col+=halo*(.022+.24*glaze);
  gl_FragColor=sRGBTransferEOTF(vec4(clamp(col,0.,1.),1.));
  #include <colorspace_fragment>
}
`

// Everything beyond the airlock is projected from the station centre.
// Render far to near through the real opening, with ordinary depth tests
// against opaque gantries, passing service boats and the docked ship.
export function pierWindow(parent, load, stellarChart) {
  const geometry = new T.PlaneGeometry(52, 48)
  const basis = new T.Matrix3()
  const layers = []
  let current, field, bodies
  function plane(name, fragment, values, transparent) {
    const uniforms = Object.fromEntries(
      Object.entries({ ...values, aperture: basis }).map(([key, value]) => [key, { value }]),
    )
    const material = new T.ShaderMaterial({
      defines: transparent ? { STARWAKE_BERTH: 1 } : {},
      uniforms,
      transparent,
      depthWrite: false,
      vertexShader: vertex,
      fragmentShader: fragment,
    })
    const mesh = new T.Mesh(geometry, material)
    mesh.name = name
    mesh.position.set(0, 1, -43)
    parent.add(mesh)
    return { mesh, uniforms }
  }
  const { mesh: stars, uniforms: bg } = plane(
    'Orbital sky',
    night,
    {
      ...backdrop(load),
      pano: null,
      cloud: null,
      axes: new T.Matrix3(),
      exposure: 1.14,
      chart: null,
      glazeAxis: new T.Vector3(),
      halo: new T.Color(),
    },
    false,
  )
  stars.renderOrder = -100
  function disc(i) {
    if (!layers[i]) {
      const layer = plane(
        'Orbital body',
        surface,
        {
          ...parameters(),
          linearOutput: 1,
          slope: new T.Vector2(1, 1),
          toWorld: new T.Matrix3(),
        },
        true,
      )
      layer.mesh.renderOrder = -96 + i
      layers[i] = layer
    }
    return layers[i]
  }
  function hide(from) {
    for (let i = from; i < layers.length; i++) {
      const { mesh, uniforms } = layers[i]
      mesh.visible = false
      mesh.userData.body = null
      uniforms.relief.value = null
    }
  }
  function align(site) {
    const sky = fieldAt(site.id, site.way)
    const host = sky.byKey.get('b' + site.host) || sky.byKey.get(sky.home)
    basis.copy(apertureBasis(host, site.roll))
    const forward = bg.glazeAxis.value.set(0, 0, -1).applyMatrix3(basis)
    bg.halo.value.setHex(site.strip)
    bg.chart.value = stellarChart?.(site.id, site.way) || null
    bg.pano.value = load('meridian', true)
    bg.highDust.value = load('intertide', true)
    bg.skyMosaic.value = load('skychart')
    setSurveySky(bg, site.id, load)
    alignClouds(bg, site.id, sky.origin)
    const visible = []
    for (const q of sky.discs) {
      const dust = dustBands(q, true)
      const sun = q.type === 'star'
      // Screen even the nearest permitted berth viewpoint against a
      // conservative cone covering the physical corners of the window.
      const half = reach(q, dust)
      const toward = forward.x * q.n[0] + forward.y * q.n[1] + forward.z * q.n[2]
      if (toward < Math.cos(Math.min(Math.PI, 1.47 + half))) continue
      if (q.shadow?.full && !dust) continue
      const size = q.half * 1660
      if (!sun && size < 0.21) continue
      visible.push({ q, dust, size })
    }
    visible.sort((a, b) => b.q.distance - a.q.distance)
    for (let i = 0; i < visible.length; i++) {
      const { q, dust, size } = visible[i]
      const { mesh, uniforms: u } = disc(i)
      mesh.visible = true
      mesh.userData.body = q.key
      writeSphere(u, sky, q, q.n, load, Math.max(0.31, size), 1, 1)
      u.dust.value = dust
    }
    hide(visible.length)
    field = sky
    bodies = visible.map((row) => row.q)
    current = site.id
  }
  function update(t) {
    if (current == null) return
    sightLight(bg, current)
    for (const layer of layers) if (layer.mesh.visible) layer.uniforms.stellarTime.value = t
  }
  function leave() {
    current = null
    field = bodies = null
    dropLight(bg)
    hide(0)
    for (const k of ['pano', 'cloud', 'highDust', 'skyMosaic', 'chart']) bg[k].value = null
  }
  // At the window, chart axes and camera axes have a fixed rotation.
  // The telescope inspects exactly the objects supplied to this draw.
  function skyRay(local) {
    if (field)
      return { ray: local.clone().applyMatrix3(basis).normalize().toArray(), field, bodies }
  }
  return { align, update, leave, skyRay, stars }
}
