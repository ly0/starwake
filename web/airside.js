// The server drives the local apron. Mesh positions below are expressed
// in the same east / south metres as the taxiways, under the station root.
import * as T from 'three'
import { gravel } from './gravel.js'
import { waitingEase } from './flightbuffer.js'
import { roadStops, waysides } from './yardroads.js'
import { decode } from './keel.js'
import { submesh } from './rotors.js'
import { modelRequest } from './modelrequest.js'

const labels = ['wheel', 'coach', 'door', 'freight', 'tailgate', 'farcoach', 'farfreight']
const origin = new T.Vector3()
let loading
export function roadMesh() {
  return (loading ??= modelRequest(
    new URL('./media/descent/airside.bin', import.meta.url),
    async (response) => readRoad(await response.arrayBuffer()),
  ).catch((error) => {
    loading = null
    throw error
  }))
}
export function readRoad(buffer) {
  const table = new DataView(buffer)
  const length = table.getUint32(8, true)
  if (new TextDecoder().decode(new Uint8Array(buffer, 0, 8)) !== 'SWROAD01' || length !== labels.length)
    throw Error('地勤车型目录不符')
  let pos = 12 + length * 4
  const vehicles = {}
  for (let i = 0; i < length; i++) {
    const key = labels[i],
      size = table.getUint32(12 + i * 4, true)
    if (size < 24 || pos + size > buffer.byteLength) throw Error('地勤车型不完整')
    const { layers, wear } = decode(buffer.slice(pos, pos + size), null)
    const [steel, lights] = layers
    pos += size
    try {
      if (wear.length !== steel.attributes.position.count) throw Error('车窗分区不符')
      const indices = { body: [], glass: [], lamps: [], brakes: [] }
      for (const layer of layers) {
        const list = layer.index.array
        const p = layer.attributes.position,
          color = layer.attributes.color
        if (list.length % 3) throw Error('地勤车型三角面不完整')
        for (let j = 0; j < list.length; j += 3) {
          const a = list[j],
            b = list[j + 1],
            c = list[j + 2]
          if (Math.max(a, b, c) >= p.count) throw Error('地勤车辆顶点缺失')
          if (layer === steel && (wear[a] !== wear[b] || wear[b] !== wear[c])) throw Error('车窗边界损坏')
          const part =
            layer === steel
              ? wear[a]
                ? 'glass'
                : 'body'
              : color.getX(a) > 4 * color.getY(a)
                ? 'brakes'
                : 'lamps'
          indices[part].push(a, b, c)
        }
      }
      const model = (vehicles[key] = {})
      if (!indices.body.length) throw Error('地勤车体缺失')
      for (const [name, arr] of Object.entries(indices)) {
        if (!arr.length) continue
        const layer = name === 'lamps' || name === 'brakes' ? lights : steel
        layer.setIndex(arr)
        model[name] = submesh(layer, 0, arr.length, origin)
      }
    } finally {
      for (const layer of layers) layer.dispose()
    }
  }
  if (pos !== buffer.byteLength) throw Error('地勤车数据越界')
  return vehicles
}

function mount(parent, part, materials) {
  for (const [id, geometry] of Object.entries(part)) {
    const item = new T.Mesh(geometry, materials[id])
    item.name = id
    item.castShadow = item.receiveShadow = id === 'body'
    if (id === 'glass') item.renderOrder = 3
    parent.add(item)
  }
}

export const carAxles = [
  [-2.429, 2.429],
  [-1.914, 1.914],
]
const centres = carAxles.map((row, i) =>
  row.flatMap((z) =>
    [-1, 1].map((side) => {
      const x = side * 0.935
      // A different turn radius at every contact patch. The bow and
      // stern axles steer in opposite directions about the circle centre.
      const inv = i ? -1 / 44.45 : 1 / 47.55
      const v = 1 + inv * x
      const ahead = Math.atan2(-inv * z, v)
      return { x, z, side, ahead, roll: Math.hypot(v, inv * z) / 0.45 }
    }),
  ),
)

// A single sliding carriage below the door sill. Recess the rubber
// grooves so the rib tops and yellow nose agree with the 417mm tread.
function poweredStep(parent, material) {
  const plate = new T.BoxGeometry()
  const position = [],
    normal = [],
    color = [],
    index = []
  const block = (x, y, z, w, h, d, rgb) => {
    const base = position.length / 3
    const { position: p, normal: n } = plate.attributes
    const tint = new T.Color(rgb)
    for (let i = 0; i < p.count; i++) {
      position.push(x + w * p.getX(i), y + h * p.getY(i), z + d * p.getZ(i))
      normal.push(n.getX(i), n.getY(i), n.getZ(i))
      color.push(tint.r, tint.g, tint.b)
    }
    for (const j of plate.index.array) index.push(base + j)
  }
  block(1.252, 0.368, 0, 0.526, 0.069, 1.238, 0x334455)
  block(1.297, 0.402, 0, 0.402, 0.012, 1.187, 0x181c22)
  block(1.501, 0.409, 0, 0.05, 0.016, 1.236, 0xffb737)
  block(1.518, 0.382, 0, 0.016, 0.038, 1.212, 0xffa520)
  for (let n = 0; n < 13; n++)
    block(1.113 + n * 0.028, 0.412, 0, 0.017, 0.01, 1.154, n % 3 ? 0x73818a : 0x8c9ca3)
  for (const sign of [-1, 1]) {
    block(1.21, 0.402, 0.601 * sign, 0.518, 0.03, 0.05, 0xffb936)
    block(1.185, 0.326, 0.451 * sign, 0.562, 0.038, 0.062, 0x192830)
    for (let i = 0; i < 4; i++) block(1.516, 0.352, sign * (0.126 + i * 0.114), 0.006, 0.011, 0.094, 0xffdda8)
  }
  plate.dispose()
  const geometry = new T.BufferGeometry()
  for (const [k, data] of Object.entries({ position, normal, color }))
    geometry.setAttribute(k, new T.Float32BufferAttribute(data, 3))
  geometry.setIndex(index)
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'Sliding tread'
  mesh.castShadow = mesh.receiveShadow = true
  mesh.visible = false
  parent.add(mesh)
  return mesh
}
export function carModels(geometry, sky) {
  const body = new T.MeshStandardMaterial({ roughness: 0.492, metalness: 0.24, vertexColors: true })
  const glass = new T.MeshPhysicalMaterial({
    roughness: 0.161,
    metalness: 0.21,
    transparent: true,
    depthWrite: false,
    color: 0x497c93,
    opacity: 0.42,
    clearcoat: 0.83,
    clearcoatRoughness: 0.217,
  })
  const lamps = new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(1.96, 1.87, 1.75) })
  const tyre = new T.MeshStandardMaterial({ roughness: 0.72, metalness: 0.115, vertexColors: true })
  finishPaint(body, sky, false)
  finishPaint(glass, sky, true)
  const mats = [body, glass, lamps, tyre]
  const vehicles = carAxles.map((_, i) => {
    const root = new T.Group()
    root.name = i ? 'Freight tractor' : 'Terminal shuttle'
    const brakes = new T.MeshBasicMaterial({ vertexColors: true })
    mats.push(brakes)
    const materials = { body, glass, lamps, brakes }
    const close = new T.Group(),
      far = new T.Group()
    close.name = 'Road detail'
    far.name = 'Distant vehicle'
    far.visible = false
    root.add(close, far)
    mount(far, i ? geometry.farfreight : geometry.farcoach, materials)
    mount(close, i ? geometry.freight : geometry.coach, materials)
    const display = !i && typeof document !== 'undefined' ? routeDisplay(close) : null
    const panels = []
    if (!i)
      for (const side of [-1, 1]) {
        const panel = new T.Group()
        panel.name = 'Sliding door'
        panel.scale.z = side
        mount(panel, geometry.door, materials)
        close.add(panel)
        panels.push(panel)
      }
    const step = i ? null : poweredStep(close, body)
    const ramp = i ? new T.Group() : null
    if (ramp) {
      ramp.name = 'Loading platform'
      mount(ramp, geometry.tailgate, materials)
      close.add(ramp)
    }
    const axles = centres[i]
    const wheels = new T.InstancedMesh(geometry.wheel.body, tyre, axles.length)
    wheels.name = 'Driven wheels'
    wheels.boundingSphere = new T.Sphere(new T.Vector3(0, 0.452, 0), 4)
    wheels.instanceMatrix.setUsage(T.DynamicDrawUsage)
    wheels.castShadow = wheels.receiveShadow = true
    close.add(wheels)
    const turn = new T.Matrix4()
    const spin = new T.Matrix4()
    const pose = (q, range = 0) => {
      root.position.set(q.x, 0, q.z)
      root.rotation.y = q.turn
      brakes.color.setScalar(q.brake ? 3 : 0.44)
      // Keep the high mesh in the belly lens. At distance omit the cabin,
      // tread, articulated doors and jack, with hysteresis on approach.
      close.visible = range < (close.visible ? 429 : 352)
      far.visible = !close.visible
      if (!close.visible) return
      display?.update(q)
      for (let j = 0; j < axles.length; j++) {
        const axle = axles[j]
        turn.makeRotationY(axle.ahead + (axle.side < 0 ? Math.PI : 0))
        spin.makeRotationX(-q.travel * axle.side * axle.roll)
        wheels.setMatrixAt(j, turn.multiply(spin).setPosition(axle.x, 0.452, axle.z))
      }
      wheels.instanceMatrix.needsUpdate = true
      const open = q.open || 0
      if (step) {
        step.visible = open > 0
        step.position.x = -0.574 * (1 - Math.min(open / 0.879, 1))
      }
      if (ramp) {
        ramp.rotation.x = Math.PI * 0.5 * Math.min(1, open / 0.64)
        ramp.position.set(0, 1.087 - 0.837 * Math.max(0, (open - 0.64) / 0.36), 2.559)
      }
      for (const panel of panels)
        panel.position.set(Math.min(open * 4, 1) * 0.137, 0, Math.max(0, open - 0.25) * panel.scale.z * 0.986)
    }
    return {
      pose,
      root,
      dispose() {
        step?.geometry.dispose()
        wheels.dispose()
        display?.dispose()
      },
    }
  })
  return {
    vehicles,
    dispose() {
      for (const car of vehicles) car.dispose()
      for (const material of mats) material.dispose()
      for (const v of Object.values(geometry)) for (const g of Object.values(v)) g.dispose()
    },
  }
}

// The road camera is a local observation mode. Only a ship with its
// struts on this pad can use it. No route or target command goes out.
// The shelter can cross the sight line before it reaches the camera.
// Trace the horizontal segment through two padded volumes per stop.
// Sample every 22 cm at most and include both ends. The inner .15 m
// rim keeps the sight line above the eaves between samples.
function riseBy(x) {
  x = Math.max(0, Math.min(1, x))
  return x * x * (3 - 2 * x)
}
export function clearPavilion(car, x, z, aim, y) {
  const dx = x - car.x,
    dz = z - car.z
  if (Math.hypot(x, z) < 48.4) return y
  let grade = 0
  const n = 88
  const waiting = car.rest ?? waitingEase(car)
  for (const { c, s } of waysides) {
    const start = c * car.x + s * car.z - 47.55,
      end = c * x + s * z - 47.55
    if (end < 0.28) continue
    const offset = c * car.z - s * car.x
    if (Math.abs(offset) > 31) continue
    const ux = (end - start) / n,
      uz = (c * dz - s * dx) / n
    // Looking at the nose means the roof crosses the ray on the inbound
    // side. Retain the leading margin there, even during a dwell.
    const relax = waiting * riseBy((uz * n + 0.6) / 3.8)
    for (let j = 1; j <= n; j++) {
      const u = start + j * ux,
        w = offset + j * uz
      if (u < 0.28 || u > 10.4 || w < -22.0 || w > 7.8) continue
      const side = riseBy((10.4 - u) / 3) * riseBy((w + 22.0) / 15.21)
      const roof =
        riseBy((u - 0.28) / 1.78) *
        (riseBy((7.8 - w) / 8.64) * (1 - relax) + riseBy((2.42 - w) / 3.26) * relax)
      const screen =
        riseBy((u - 2.21) / 1.89) *
        (riseBy((7.8 - w) / 8.21) * (1 - relax) + riseBy((3.88 - w) / 4.29) * relax)
      // Bound the gradient outside the solid part of each volume.
      // At a shallow grazing angle the first weighted sample can be
      // closer to the vehicle than the leading lip.
      const lip = Math.min(n / j, Math.max(1, (end - start) / (2.02 - start)))
      const post = Math.min(n / j, Math.max(1, (end - start) / (4.1 - start)))
      grade = Math.max(grade, side * Math.max(roof * lip, screen * post))
    }
  }
  const raised = aim + (3.814 - aim) * grade
  const band = Math.min(y - aim, 2.5)
  if (y >= raised + band) return y
  if (y <= raised - band) return raised
  const gap = raised + band - y
  return y + (gap * gap) / (4 * band)
}

export function servicePose(mode, state, chart, frame, cam, target, look, tilt, scale) {
  const site = state.surface.site
  const vehicle = state.service.find((v) => v.id === site * 2 + mode)
  const h = chart.sites[site].h
  const freight = mode === 2
  const aim = freight ? 1.34 : 1.486
  target.set(vehicle.x, h + aim, vehicle.z).applyMatrix4(frame)
  // Start off the outer kerb. Moving the camera on a short arc is safe
  // between the apron wall and the buildings, even at the closest stop.
  const radial = Math.atan2(vehicle.z, vehicle.x)
  const bearing = radial + (freight ? -2.238 : 0.622) + look
  const distance = Math.min(
    18.6,
    Math.max(5.2, (freight ? 9.84 : 11.34) * scale * Math.max(1, 1.327 / cam.aspect)),
  )
  const elevation = Math.max(0.041, Math.min(1.48, 0.269 + tilt))
  let x = vehicle.x + Math.cos(bearing) * distance * Math.cos(elevation)
  let z = vehicle.z + Math.sin(bearing) * distance * Math.cos(elevation)
  const r = Math.hypot(x, z)
  // The platform wall and approaching traffic can occlude the low side
  // view. Rise smoothly above both before crossing the centre stripe.
  const side = Math.min(1, Math.max(0, (freight ? r - 44.44 : 47.57 - r) / 2.5))
  const lip = Math.min(1, Math.max(0, (44.1 - r) / 7.3))
  const lift = side * side * (3 - 2 * side) * 3.17 + lip * lip * (3 - 2 * lip) * 3.28
  let y = aim + distance * Math.sin(elevation) + lift
  // Keep the camera outside the pad's occupied disk, even when the
  // lander is parked off centre. Match slopes at the start of the limit.
  // With endpoints at least 39.25 m out and a chord no longer than
  // 18.6 m, the entire sight line stays outside the 37 m platform.
  if (r < 40.7) {
    const push = (39.25 + 1.45 * Math.exp((r - 40.7) / 1.45)) / r
    x *= push
    z *= push
  }
  // The last part of a wide shot rises above the roadside buildings.
  if (r > 56.4) {
    const gain = Math.min(1, (r - 56.4) / 4.35)
    y += gain * gain * (3 - 2 * gain) * 7.1
    const shrink = Math.min(1, 60.9 / r)
    x *= shrink
    z *= shrink
  }
  y = clearPavilion(vehicle, x, z, aim, y)
  cam.position.set(x, h + y, z).applyMatrix4(frame)
}

// The destination display is behind the windshield. A single label is
// printed on a route change or arrival and shared across camera modes.
function routeDisplay(parent) {
  const sheet = document.createElement('canvas')
  sheet.width = 432
  sheet.height = 84
  const pen = sheet.getContext('2d')
  const map = new T.CanvasTexture(sheet)
  map.anisotropy = 4
  map.colorSpace = T.SRGBColorSpace
  const carrier = new T.PlaneGeometry(1.309, 0.252)
  const surface = new T.MeshBasicMaterial({ map, toneMapped: false })
  const sign = new T.Mesh(carrier, surface)
  sign.name = 'Shuttle destination'
  sign.rotation.y = Math.PI
  sign.position.set(0, 2.273, -3.427)
  parent.add(sign)
  let saved
  return {
    update(q) {
      const platform = ['A01', 'B02', 'C03'][Math.floor((q.id - 1) / 2)]
      sign.visible = !!platform && !!roadStops[q.stop]
      if (!sign.visible) return
      const stop = q.ticks < 0
      const key = q.id * 32 + 2 * q.stop + Number(stop)
      if (saved === key) return
      saved = key
      pen.fillStyle = '#071725'
      pen.fillRect(0, 0, 432, 84)
      pen.fillStyle = stop ? '#96ffe1' : '#ffd589'
      pen.fillRect(4, 4, 129, 76)
      pen.font = '900 60px Arial,sans-serif'
      pen.fillStyle = '#041323'
      pen.fillText(platform, 10, 65, 118)
      pen.font = '800 62px system-ui,sans-serif'
      pen.fillStyle = stop ? '#96ffe1' : '#ffd589'
      pen.fillText((stop ? '到站 ' : '开往 ') + roadStops[q.stop], 149, 64, 270)
      map.needsUpdate = true
    },
    dispose() {
      carrier.dispose()
      surface.dispose()
      map.dispose()
      sheet.width = sheet.height = 0
    },
  }
}

function finishPaint(m, sky, window) {
  const defaults = new T.Vector3(0.6, 0.671, 0.783)
  m.customProgramCacheKey = () => (window ? 'service-glass' : 'service-paint')
  m.onBeforeCompile = (program) => {
    program.uniforms.airLine = sky?.mist || { value: defaults }
    program.uniforms.airTop = sky?.upper || { value: defaults }
    program.uniforms.keyLight = sky?.daylight || { value: new T.Vector3(0.3, 0.8, -0.519) }
    program.uniforms.shower = sky?.storm || { value: new T.Vector4() }
    program.uniforms.rollingGrit = { value: gravel() }
    program.vertexShader =
      'varying vec3 coachLocal;\n' +
      program.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ncoachLocal=position;')
    program.fragmentShader =
      `
        varying vec3 coachLocal;
        uniform vec3 airLine,airTop,keyLight;
        uniform vec4 shower;
        uniform sampler2D rollingGrit;
      ` +
      program.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec2 partUv=vec2(coachLocal.x*.87+coachLocal.z,coachLocal.y-.13*coachLocal.x+.22*coachLocal.z);
        vec3 film=texture2D(rollingGrit,partUv*.268).rgb;
        float scuff=texture2D(rollingGrit,partUv*vec2(1.231,.135)).g;
        float wet=smoothstep(.08,.78,shower.z);
        float contrast=(film.g-.5)*.11+(scuff-.5)*.136;
        float dirt=(1.-smoothstep(.11,1.133,coachLocal.y+(film.b-.52)*.21+.18*scuff))*.68;
        diffuseColor.rgb*=mix(1.+contrast,.47+film.g*.33,dirt)*(1.-.133*wet);
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+.63*contrast+.26*dirt-.219*wet,.104,.919);
      `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
        #include <emissivemap_fragment>
        vec3 eye=normalize(vViewPosition);
        float rim=pow(max(0.,1.-abs(dot(normal,eye))),3.);
        vec3 b=normalize((vec4(reflect(-eye,normal),0.)*viewMatrix).xyz);
        float day=smoothstep(-.16,.427,keyLight.y);
        vec3 skyTint=mix(airLine*airLine,airTop*airTop,smoothstep(.072,.823,b.y));
        float glint=pow(max(dot(keyLight,b),0.),83.);
        vec3 skyFlash=day*(skyTint*smoothstep(-.29,.16,b.y)+glint*vec3(1.2,1.,.81));
        ${
          window
            ? `
          diffuseColor.a=clamp(.28+.57*rim+.083*wet+.081*contrast,.18,.94);
          totalEmissiveRadiance+=skyFlash*(.672+rim*1.244);
        `
            : `
          float interior=(1.-smoothstep(.86,1.106,abs(coachLocal.x)))*(1.-smoothstep(2.27,2.571,coachLocal.y));
          float cabin=smoothstep(.593,1.03,coachLocal.y)*(1.-smoothstep(2.843,3.197,abs(coachLocal.z)));
          float edge=exp2(-4.1*abs(coachLocal.y-.661));
          totalEmissiveRadiance+=skyFlash*(.027+.152*rim+.048*wet)*(1.-dirt);
          totalEmissiveRadiance+=(diffuseColor.rgb+.031)*vec3(1.,.769,.59)
                  *interior*cabin*(.156+.693*(1.-day));
          totalEmissiveRadiance+=edge*vec3(.031,.052,.065)*(1.-day);
        `
        }
      `,
        )
  }
}
