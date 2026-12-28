import * as T from 'three'
import { coverSheet } from './piercover.js'
import { rangeBearing } from './geodesy.js'
import { dockMist } from './yardmist.js'
import { floodlights } from './docklight.js'
import { installTrams, lineSchedule, moveTrams } from './oretram.js'
import { fitCeiling } from './plenum.js'
import { fitRingway } from './ringway.js'
import { fitRisers } from './risers.js'
import { fitTurbine } from './turbine.js'
import { patrolStart } from './factorymark.js'
import { machineShop } from './trunnions.js'
import { foundryPaint } from './foundrypaint.js'
import { castMask } from './yardshade.js'
import { reductionPlant } from './reduction.js'
import { processHeat } from './processheat.js'
import { assembleTerminal } from './foundry.js'
import { upperWorks } from './skyterminal.js'

// The same structural meshes feed the kilometre-scale terrain depth pass.
// Omit moving cargo and small fittings from this cached pass. They still
// participate in the local sun shadow map with the aircraft.
export function skyline(objects) {
  const frame = { value: new T.Matrix4() },
    scene = new T.Scene()
  const mat = new T.ShaderMaterial({
    uniforms: { terminalLight: frame },
    side: T.DoubleSide,
    colorWrite: false,
    vertexShader: `
      uniform mat4 terminalLight;
      void main(){gl_Position=terminalLight*instanceMatrix*vec4(position,1.);}
    `,
    fragmentShader: 'void main(){gl_FragColor=vec4(1.);}',
  })
  for (const m of objects) {
    const copy = new T.InstancedMesh(m.geometry, mat, m.count)
    copy.instanceMatrix.copy(m.instanceMatrix)
    copy.frustumCulled = false
    scene.add(copy)
  }
  return {
    draw(gl, eye, light, model) {
      frame.value.multiplyMatrices(light, model)
      gl.render(scene, eye)
    },
    dispose() {
      for (const mesh of scene.children) mesh.dispose()
      mat.dispose()
    },
  }
}

function beacons(marks) {
  const geo = new T.BufferGeometry()
  geo.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      marks.flatMap((m) => m.at.toArray()),
      3,
    ),
  )
  geo.setAttribute(
    'tint',
    new T.Float32BufferAttribute(
      marks.flatMap((m) => m.color.toArray()),
      3,
    ),
  )
  geo.setAttribute(
    'radius',
    new T.Float32BufferAttribute(
      marks.map((m) => m.size),
      1,
    ),
  )
  geo.setAttribute('guardLight', new T.Float32BufferAttribute(marks.map((m) => m.warning ? 1 : 0), 1))
  const sun = { value: 1 }
  const height = { value: 1080 }
  const mat = new T.ShaderMaterial({
    uniforms: { sun, height },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec3 tint;
      attribute float radius,guardLight;
      uniform float height;
      varying vec3 lamp;
      varying vec2 aperture;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        float d=length(v.xyz);
        gl_Position=projectionMatrix*v;
        float span=.5*height*radius*projectionMatrix[1][1]/max(20.,-v.z);
        gl_PointSize=clamp(span,6.,146.);
        // Stabilise the luminous core when it is smaller than one
        // pixel. Use a finite halo and let the depth test hide it.
        float core=max(.058,(1.87+.73*guardLight)/gl_PointSize);
        aperture=vec2(1./(core*core),guardLight);
        float range=1.-smoothstep(1470.+1630.*guardLight,6800.+1520.*guardLight,d);
        lamp=tint*range;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 lamp;
      varying vec2 aperture;
      uniform float sun;
      void main(){
        #include <logdepthbuf_fragment>
        vec2 p=gl_PointCoord*2.-1.;
        float q=dot(p,p);
        float halo=exp(-6.1*q)*(1.-smoothstep(.69,1.,q));
        float wick=exp(-aperture.x*q);
        float dim=.27-.148*sun+.104*aperture.y;
        vec3 lens=mix(lamp,sqrt(lamp),wick*aperture.y*.27);
        gl_FragColor=vec4(lens,dim*halo+(1.23+.417*aperture.y)*wick);
      }`,
  })
  const mesh = new T.Points(geo, mat)
  mesh.name = 'A-01 / port beacons'
  mesh.onBeforeRender = (renderer) => {
    height.value = renderer.getContext().drawingBufferHeight
  }
  return {
    mesh,
    sun,
    dispose() {
      geo.dispose()
      mat.dispose()
    },
  }
}

// The vertical lift has its own clock, guideways and running gear.
// This fleet stays on the transverse bridges and ropeways.
export function bridgeFreight(rows, material) {
  const count = rows.reduce((n, r) => n + (r.rope ? 9 : 4), 0)
  const shape = new T.BoxGeometry(1, 1, 1)
  const plate = new T.InstancedBufferAttribute(new Float32Array(count * 4 * 2), 2)
  shape.setAttribute('plate', plate)
  const mesh = new T.InstancedMesh(shape, material, 4 * count)
  mesh.name = 'Bridge trains and ropeways'
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = true
  const local = new T.Matrix4(),
    m = new T.Matrix4(),
    color = new T.Color(),
    tmp = new T.Matrix4()
  let index = 0
  function cargo(colour, x, y, z, w, h, d, code) {
    mesh.setMatrixAt(index, m.multiplyMatrices(local, tmp.makeScale(w, h, d).setPosition(x, y, z)))
    if (!painted) {
      mesh.setColorAt(index, color.set(colour))
      plate.setXY(index, code, 0)
    }
    index++
  }
  let painted = false
  const cars = lineSchedule(rows)
  function update(t, travel) {
    index = 0
    moveTrams(cars, t, travel)
    for (const { place, row, sign } of cars) {
      local.copy(place)
      if (row.rope) {
        cargo(0x494e51, 0, 7.2, 0, 121, 3, 8, 0)
        cargo(0x949d9c, 0, 4.74, -8.6, 132, 3.1, 17.4, 0)
        for (let j = -1; j <= 1; j++) {
          cargo(0x19252c, j * 43, -4.18, -14.36, 42, 15.4, 15, 1)
          cargo(j === 0 ? 0xa84f21 : 0x7a8689, j * 43, -9, -14.36, 39, 11, 16.5, 0)
          cargo(0x291f1a, j * 43, -15, -14.36, 42, 3, 12, 0)
          cargo(0xffc06a, j * 43, -6, -6.11, 15, 1.12, 1.24, 2)
        }
        for (const dir of [-1, 1]) {
          cargo(0x383e42, dir * 65, -5, -14.36, 7, 19, 15, 0)
          cargo(dir > 0 ? 0xa7e6ff : 0xff6222, dir * 68, -3, -14.36, 2, 1.4, 11, 2)
        }
        continue
      }
      cargo(0x222c32, 0, 2.91, 0, 92, 5.82, 7.56, 0)
      cargo(sign > 0 ? 0xb95125 : 0x87583a, -12, 11.42, 0, 62, 11.74, 17.37, 0)
      cargo(0x48595f, 32, 11.94, 0, 24, 13.16, 14.49, 1)
      cargo(0xb5dfff, 44.07, 8.34, 0, 1, 1.29, 11, 2)
    }
    mesh.instanceMatrix.needsUpdate = true
    painted = true
  }
  return {
    mesh,
    update,
    dispose() {
      shape.dispose()
      mesh.dispose()
    },
  }
}

// A cable or inclined shore can be behind the pilot and in front of
// the chase camera. Cast the camera boom into the same oriented boxes
// as the server. Contract on contact, then ease out after clearing.
export function boomGuard(plan) {
  const blocks = plan.parts.map(({ center, size, turn = 0, lean = 0, round }) => {
    const inverse = new T.Matrix4().makeRotationFromEuler(new T.Euler(0, turn, lean, 'YZX'))
    inverse.setPosition(...center).invert()
    const half = new T.Vector3().fromArray(size).multiplyScalar(0.5).addScalar(1.75)
    return { inverse, limit: new T.Box3(half.clone().negate(), half), round }
  })
  const model = new T.Matrix4(),
    loc = new T.Ray(),
    bound = new T.Ray()
  const hit = new T.Vector3()
  let previous = Infinity
  return (position, matrix, dt, cut) => {
    if (!matrix || !position) {
      previous = Infinity
      return
    }
    const length = position.length()
    if (length < 1) return
    loc.origin.set(0, 0, 0)
    loc.direction.copy(position).normalize()
    loc.applyMatrix4(model.copy(matrix).invert())
    let max = length
    for (const { inverse, limit, round } of blocks) {
      bound.copy(loc).applyMatrix4(inverse)
      if (!bound.intersectBox(limit, hit)) continue
      if (round) {
        const p = bound.origin,
          v = bound.direction
        const r = limit.max.x
        const g = p.x * p.x + p.z * p.z - r * r
        const u = v.x * v.x + v.z * v.z
        if (u < 1e-14) {
          if (g > 0) continue
        } else {
          const b = p.x * v.x + p.z * v.z
          const delta = b * b - u * g
          if (delta < 0) continue
          const t = (-b - Math.sqrt(delta)) / u
          if (t > bound.origin.distanceTo(hit)) bound.at(t, hit)
          if (Math.abs(hit.y) > limit.max.y + 1e-5 || Math.hypot(hit.x, hit.z) > r + 1e-5) continue
        }
      }
      max = Math.min(max, bound.origin.distanceTo(hit))
    }
    if (!cut) max = Math.min(max, previous + dt * Math.max(64, length * 1.24))
    position.multiplyScalar(max / length)
    previous = max
  }
}

export function liftPort(c, chartMatrix, renderer, shadow, showers) {
  const plan = c.chart.terminal
  if (!plan || !c.chart.ports) return null
  const root = new T.Group(),
    placement = new T.Matrix4()
  root.name = 'A-01 / Tidal lift'
  root.visible = false
  root.matrixAutoUpdate = false
  placement.makeRotationY(-plan.bearing).setPosition(0, plan.datum, 0)
  const upper = upperWorks(plan)
  const guard = boomGuard(plan)
  const quiet = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
  const glance = { point: new T.Vector3(), weight: 0 }
  let paint,
    work,
    fittings,
    turbine,
    ceiling,
    ringway,
    risers,
    distillery,
    silhouette,
    cover,
    traffic,
    bulbs,
    vapour,
    marine,
    coverage = false,
    density = 0,
    spin = 0,
    serviceTime = 0,
    travel = 0,
    then,
    distance
  const hearth = new T.PointLight(0xff7e38, 0, 1240, 2)
  hearth.position.set(0, 827, -3260)
  function build() {
    paint = foundryPaint(showers)
    work = assembleTerminal(plan, paint.mat)
    paint.mat.userData.occlusion = castMask(work.cast, paint.shared.portMask, paint.mat)
    paint.shared.drivePose.value = work.flywheel.matrix
    silhouette = skyline(work.cast)
    cover = coverSheet(work.cast, paint.shared)
    const proxy = bridgeFreight(work.carriers, paint.mat)
    traffic = installTrams(root, work.carriers, paint.shared, proxy, plan)
    bulbs = beacons(work.marks)
    vapour = processHeat(plan, paint.shared, c.chart.air)
    paint.shared.yardFlux.value = floodlights(work.marks, work.fixtures, work.carriers)
    marine = dockMist(renderer, shadow, vapour.gas, c.chart.air, paint.shared.yardFlux)
    if (marine) vapour.integrateExhaust()
    root.add(work.root, proxy.mesh, bulbs.mesh, vapour.root)
    fittings = machineShop(c, paint, root)
    turbine = fitTurbine(work, paint)
    ceiling = fitCeiling(work, paint.shared)
    ringway = fitRingway(work, paint.shared)
    risers = fitRisers(work, paint.shared)
    distillery = reductionPlant(work, paint.shared)
  }
  const enabled = () => !!(c.chart.ports?.built & 1)
  const tick = (t) => then == null ? 0 : Math.max(0, Math.min(0.24, t - then))
  if (enabled()) build()
  return {
    root,
    upper,
    hearth,
    get patrols() { return fittings?.patrols },
    ready: () => Promise.all([fittings?.ready, distillery?.warm, turbine?.ready, traffic?.ready, ceiling?.ready, ringway?.ready, risers?.ready]),
    lighting: () => root.visible && !!marine && distance < 14400,
    place(at, h) {
      distance = rangeBearing(at, c.chart.sites[0].at, c.R).range
      root.visible = enabled() && distance < 42000 && h < 64000
      upper.visible = enabled() && distance < 550000
      if (upper.visible) {
        chartMatrix(root.matrix, c, at, c.chart.sites[0].at, h).multiply(placement)
        root.matrixWorldNeedsUpdate = true
        upper.userData.place?.(root.matrix)
      }
      if (!root.visible) {
        then = undefined
        hearth.intensity = 0
        return
      }
      if (!work) build()
      hearth.position.set(0, 827, -3260).applyMatrix4(root.matrix)
    },
    freight(mode, t, cam, target, look, tilt, zoom, shadowFocus, held, clock = t, reverse = false) {
      // The camera is positioned just before update advances the train.
      const service = mode && (c.chart.ports.mills?.[0] & 8192) ? serviceTime + tick(t) : serviceTime
      const route = fittings?.patrols?.[mode - patrolStart]
      return traffic?.view(mode, root.matrix, t, travel, cam, target, look, tilt, zoom, quiet?.matches, shadowFocus, service, held,
        route && { route, clock, reverse })
    },
    inspection(leg = 3) {
      if (!root.visible || (leg !== 2 && leg !== 3 && leg !== 4 && leg !== 5)) return
      const m = root.matrix.elements
      const x = -(m[0] * m[12] + m[1] * m[13] + m[2] * m[14])
      if (leg === 2) {
        // Ease up through the windscreen before passing the rim. Stop
        // following the wheel before the hub would move behind the seat.
        if (quiet?.matches || !work?.dynamoBay) return
        const z = m[8] * m[12] + m[9] * m[13] + m[10] * m[14]
        const ease = T.MathUtils.smoothstep
        const weight = ease(z, 2210, 2920) * (1 - ease(x, -41, 261))
        if (!weight) return
        glance.point.copy(work.flywheel.position)
        glance.point.x += 158
        glance.point.y -= 32
        glance.point.z -= 159
        glance.point.applyMatrix4(root.matrix)
        glance.weight = weight
        return glance
      }
      if (leg === 4) {
        if (quiet?.matches || !ceiling) return
        const z = -(m[8] * m[12] + m[9] * m[13] + m[10] * m[14])
        const ease = T.MathUtils.smoothstep
        // Follow a single light bank into the turn, releasing the
        // pilot's gaze before the next buttress crosses the windscreen.
        const weight = ease(z, -4074, -3824) * ease(x, -214, -35)
        if (!weight) return
        glance.point.set(0, 0, 14).applyMatrix4(work.ceiling[14].matrix).applyMatrix4(root.matrix)
        glance.weight = weight * 0.938
        return glance
      }
      if (leg === 5) {
        if (quiet?.matches) return
        // The final starboard turn passes the anchor at window height.
        // Keep the pilot's gaze on that fitting, not on a fast moving car.
        const h = -(m[4] * m[12] + m[5] * m[13] + m[6] * m[14])
        const z = -(m[8] * m[12] + m[9] * m[13] + m[10] * m[14])
        const ease = T.MathUtils.smoothstep
        const weight = ease(h, 3030, 3175) * (1 - ease(x, 220, 515)) * (1 - ease(z, -3380, -2750))
        if (!weight) return
        glance.point.set(0, 3638, -3260).applyMatrix4(root.matrix)
        glance.weight = weight
        return glance
      }
      // In the broad starboard turn the refinery is abeam. Tilt the
      // pilot's head progressively from the crossing to its upper floor.
      if (!work?.ovens.length) return
      const weight = T.MathUtils.smoothstep(x, 1890, 2830)
      if (!weight) return
      const target = work.ovens.find((oven) => oven.center[0] > 0)
      if (!target) return
      glance.point.fromArray(target.center)
      glance.point.y += 244
      glance.point.applyMatrix4(root.matrix)
      glance.weight = weight
      return glance
    },
    chase(position, dt, cut) {
      guard(position, root.visible && distance < 13400 ? root.matrix : null, dt, cut)
    },
    update(h, t, zoom, sun, cam, day, clock = t) {
      if (upper.visible) upper.userData.animate?.(clock)
      if (!root.visible) return
      const load = c.chart.ports.mills?.[0] || 0
      paint.shared.keyDir.value.copy(day)
      paint.shared.millSun.value = bulbs.sun.value = sun
      paint.shared.millLoad.value = load & 8192 ? 1 : 0
      paint.shared.millFire.value = load & 4096 ? 0.89 + 0.08 * Math.sin(t * 4.7) : load & 8192 ? 0.19 : 0
      hearth.intensity = paint.shared.millFire.value * 203000
      for (const mesh of work.near) mesh.visible = Math.hypot(distance, h) < 9000 * zoom
      const local = paint.shared.localNormal.value
      local.setFromMatrix4(root.matrix).transpose()
      turbine?.update(root.matrix, cam, zoom)
      const dt = tick(t)
      // The passenger line runs on station power. Ore trams still wait
      // for feed, so exhausting a bin never stops the train mid-span.
      if (load & 8192) {
        spin += dt * 0.131
        serviceTime += dt
      }
      if (load & 2048) travel += dt
      then = t
      work.flywheel.rotation.y = spin
      ceiling?.update(root.matrix, cam, zoom, spin)
      ringway?.update(root.matrix, cam, zoom, serviceTime)
      risers?.update(root.matrix, cam, zoom, serviceTime)
      work.bays.update(root.matrix, cam)
      fittings.update(work.bays, zoom, clock)
      const range = Math.hypot(
        root.matrix.elements[12] - 3260 * root.matrix.elements[8],
        h - 810,
        root.matrix.elements[14] - 3260 * root.matrix.elements[10],
      )
      coverage = range < 10500 * zoom
      vapour.update(t, range)
      traffic.update(t, travel, root.matrix, cam, zoom)
    },
    opaque(h, fine) {
      density = 0
      if (!root.visible || !marine) return
      const r = Math.hypot(
        root.matrix.elements[12] - 3260 * root.matrix.elements[8],
        root.matrix.elements[14] - 3260 * root.matrix.elements[10],
      )
      const amount =
        (1 - T.MathUtils.smoothstep(r, 7210, 13500)) * (1 - T.MathUtils.smoothstep(h, 5300, 10700))
      const depth = marine.opaque(amount, fine)
      if (depth) density = amount
      return depth
    },
    scattering(cam, t, day) {
      if (density) marine.draw(cam, root, t, day, paint.shared, density)
    },
    cover(gl, cam) {
      if (!cam) cover?.clear()
      else if (root.visible && coverage) cover.draw(gl, cam, root.matrix)
    },
    project(gl, eye, frame) {
      if (root.visible) silhouette.draw(gl, eye, frame, root.matrix)
    },
    dispose() {
      cover?.dispose()
      silhouette?.dispose()
      traffic?.dispose()
      bulbs?.dispose()
      marine?.dispose()
      vapour?.dispose()
      turbine?.dispose()
      ceiling?.dispose()
      ringway?.dispose()
      risers?.dispose()
      work?.dispose()
      distillery?.dispose()
      fittings?.dispose()
      paint?.dispose()
      upper.userData.release?.()
      hearth.dispose()
    },
  }
}
