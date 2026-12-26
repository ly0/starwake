// Filtered footprints on the actual seabed. One R8 map for the local
// island, shared by all camera cuts. The footprint combines open-sky
// occlusion at the root and a lobe cast by the refracted sun at the lip.
// Keep off-camera colonies so a turn does not erase their shadows.
import * as T from 'three'
import { reefSpan, grassRadius, grassStride } from './reefscape.js'
import { reefRadius } from './reefchart.js'
import { smooth } from './geodesy.js'

const extent = 1024,
  laneExtent = extent / 2,
  grid = 16

// R8 stores 32 steps per metre. Only shallow water can carry breaking
// waves here. Blend into the chart around the edge of each colony.
export function reefImprint(data, f, dx, dz, age) {
  floorStamp(data, f.depth, f.size, dx, dz, age)
}
function floorStamp(data, depth, size, dx, dz, age, width = extent) {
  if (depth > 6 || age <= 0) return
  const u = dx + width * 0.5 - 0.5,
    v = dz + width * 0.5 - 0.5
  const r = size + 1.28,
    outer = r + 1.6
  const low = Math.max(0, Math.ceil(u - outer)),
    high = Math.min(width - 1, Math.floor(u + outer))
  const bottom = depth * 32 * age
  for (let j = Math.max(0, Math.ceil(v - outer)); j <= Math.min(width - 1, v + outer); j++) {
    for (let i = low; i <= high; i++) {
      const dist = (i - u) ** 2 + (j - v) ** 2
      const strength = 1 - smooth((dist - r * r) / (outer * outer - r * r))
      const index = j * width + i
      data[index] = Math.max(data[index], Math.round(strength * bottom))
    }
  }
}

// Neighbouring frames share the same one-metre grid. Once the patch
// has opened, keep a small R8 stencil with its tile for the near field.
// At the fading edge, round only after applying that frame's weight.
function shadeFloor(data, tile, index, dx, dz, depth, size, age) {
  if (depth > 6 || age <= 0) return
  if (age < 1) return floorStamp(data, depth, size, dx, dz, age)
  const row = Math.floor(dz),
    col = Math.floor(dx)
  const cache = (tile.ink ??= [])
  let spot = cache[index]
  if (!spot) {
    // The extra half metre covers the fractional part of the root's
    // position between pixel centres. Only full-weight stamps are reused.
    const half = Math.ceil(size + 1.28 + 1.6 + 0.5)
    const w = half * 2
    const value = new Uint8Array(w * w)
    floorStamp(value, depth, size, dx - col, dz - row, 1, w)
    spot = cache[index] = { value, half }
  }
  // Full weight ends well inside the chart, so no clipping is needed.
  const w = 2 * spot.half
  let base = extent * (extent / 2 + row - spot.half) + extent / 2 + col - spot.half
  let k = 0
  for (let j = 0; j < w; j++, base += extent) {
    for (let i = 0; i < w; i++) data[base + i] = Math.max(data[base + i], spot.value[k++])
  }
}

function canopyStamp() {
  return new T.ShaderMaterial({
    uniforms: { beam: { value: new T.Vector2() }, direct: { value: 1 } },
    vertexShader: `
     attribute vec4 crown;
     attribute vec4 habit;
     uniform vec2 beam;
     varying vec2 foot,footprint;
     varying vec3 weight;
     void main(){
       vec2 p=position.xy*2.19;
       mat2 az=mat2(habit.xy,vec2(-habit.y,habit.x));
       vec2 q=p*az;
       foot=q/vec2(1.,habit.z);
       vec2 shade=(p-beam*crown.w)*az;
       footprint=shade/vec2(1.,habit.z);
       weight=vec3(habit.w,crown.w,crown.z);
       vec2 clip=(crown.xy+p*crown.z)*(2./1024.);
       gl_Position=vec4((1.+2.*clip.x)/3.,clip.y,0.,1.);
     }
    `,
    fragmentShader: `
     varying vec2 foot,footprint;
     varying vec3 weight;
     uniform float direct;
     void main(){
       float d=length(foot);
       float relief=.955+.056*sin(8.*footprint.x+2.*footprint.y)*cos(7.*footprint.y);
       float inner=.26+.16*(1.-weight.y);
       float shelter=exp2(-d*d*1.65)*.65+.17*(1.-smoothstep(inner,1.8,d));
       float shadow=1.-smoothstep(relief*.47,relief*1.22,length(footprint));
       float ink=1.-(1.-shelter)*(1.-direct*.68*shadow);
       gl_FragColor=vec4(ink*weight.x,0.,0.,1.);
     }
    `,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: T.CustomBlending,
    blendEquation: T.MaxEquation,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
  })
}

export function seabedShade(link) {
  const guide = link.bedCentre.value
  // A shallow reef crest is not a beach. Estimate the continuous bottom
  // under each group of colonies, independently of view and wave phase.
  const floor = { data: new Uint8Array(extent * extent), version: 0, extent, space: null, guide }
  link.reefFloor = { value: floor }
  const screen = new T.Scene(),
    eye = new T.Camera()
  const origin = new T.Vector3(),
    day = new T.Vector3(),
    clear = new T.Color()
  const stamp = canopyStamp()
  const unit = new T.PlaneGeometry(2, 2)
  // The coastal material uses all sixteen fragment units. Keep the
  // existing tree footprint on the left without resampling it and
  // put the reef on the right. Grass still samples the original map.
  const copy = new T.ShaderMaterial({
    uniforms: { field: link.canopy },
    vertexShader: 'void main(){gl_Position=vec4(uv*vec2(2./3.,1.)-1.,0.,1.);}',
    fragmentShader:
      'uniform sampler2D field; void main(){gl_FragColor=texelFetch(field,ivec2(gl_FragCoord.xy),0);}',
    depthTest: false,
    depthWrite: false,
    blending: T.NoBlending,
  })
  const contact = new T.Mesh(unit, copy)
  contact.frustumCulled = false
  screen.add(contact)
  let page, mesh, records, prior, used, signature, beamX, beamZ, foliage
  function reserve(size) {
    if (records && records.count >= size) return
    if (mesh) {
      screen.remove(mesh)
      mesh.geometry.dispose()
    }
    const geo = new T.InstancedBufferGeometry()
    geo.setAttribute('position', unit.attributes.position)
    geo.setIndex(unit.index)
    const length = 2 ** Math.ceil(Math.log2(Math.max(size, 2048)))
    records = new T.InstancedInterleavedBuffer(new Float32Array(length * 8), 8).setUsage(T.DynamicDrawUsage)
    geo.setAttribute('crown', new T.InterleavedBufferAttribute(records, 4, 0))
    geo.setAttribute('habit', new T.InterleavedBufferAttribute(records, 4, 4))
    mesh = new T.Mesh(geo, stamp)
    mesh.frustumCulled = false
    screen.add(mesh)
  }
  function clearField() {
    guide.z = 0
    link.bedInk.value = link.canopy.value
    prior = undefined
  }
  function update(gl, tiles, view, settled, local, sun, swimmers) {
    floor.swimming = swimmers > 0
    floor.space = local
    const x = Math.round(view.x / grid) * grid,
      z = Math.round(view.z / grid) * grid
    const level = Math.round(view.y / grid) * grid
    day.copy(sun).transformDirection(local)
    const norm = 0.75 / Math.sqrt(1 - 0.75 ** 2 * (1 - day.y ** 2))
    const bx = Math.round(-day.x * norm * 18) / 18,
      bz = Math.round(-day.z * norm * 18) / 18
    const tick = Math.round(12 * smooth((day.y + 0.03) / 0.31))
    if (
      prior === tiles &&
      foliage === link.canopy.value.version &&
      signature === settled &&
      view.distanceToSquared(origin) < grid ** 2 &&
      bx === beamX &&
      bz === beamZ &&
      tick === used
    )
      return
    prior = tiles
    foliage = link.canopy.value.version
    signature = settled
    origin.copy(view)
    used = tick
    beamX = bx
    beamZ = bz
    let count = 0
    for (const q of tiles.values()) {
      q.near =
        q.rows?.length > 0 &&
        ((q.i + 0.5) * reefSpan - x) ** 2 + ((q.k + 0.5) * reefSpan - z) ** 2 < (reefRadius + 85) ** 2
      if (q.near) count += q.rows.length
      q.grassNear =
        q.grass?.length > 0 &&
        ((q.i + 0.5) * reefSpan - x) ** 2 + ((q.k + 0.5) * reefSpan - z) ** 2 < (grassRadius + 77) ** 2
      if (q.grassNear) count += q.grass.length / grassStride
    }
    if (!count) {
      guide.z = 0
      link.bedInk.value = link.canopy.value
      return
    }
    reserve(count)
    floor.data.fill(0)
    floor.lanes?.fill(0)
    floor.version++
    const data = records.array
    let i = 0
    for (const q of tiles.values())
      if (q.near)
        for (let j = 0; j < q.rows.length; j++) {
          const a = q.rows[j]
          const dx = a.x - x,
            dz = a.z - z
          const d = Math.sqrt(dx * dx + dz * dz + (a.y - level) ** 2)
          const extent = reefRadius - 28 * a.depth - 36 * a.phase
          if (d >= extent) continue
          const opacity = smooth(q.age) * smooth((extent - d) / 87)
          shadeFloor(floor.data, q, j, dx, dz, a.depth, a.size, opacity)
          data[i++] = dx
          data[i++] = dz
          data[i++] = a.size
          data[i++] = (a.top / a.size) * (a.kind === 0 ? 0.76 : 0.59)
          data[i++] = Math.cos(a.yaw)
          data[i++] = -Math.sin(a.yaw)
          data[i++] = a.aspect
          data[i++] = opacity * (0.91 - 0.14 * (a.kind === 1))
        }
    // A small, soft contact under each fan uses the existing R8 atlas.
    // A permeable leaf must not become a solid obstacle to breaking waves.
    for (const q of tiles.values()) {
      // The smaller map covers the near field with the same one-metre spacing.
      // All stencils stay inside it even between two grid updates.
      if (q.fish?.length && (q.near || q.grassNear)) {
        for (let j = 0; j < q.fish.length; j++) {
          const lane = q.fish[j],
            dx = lane.x - x,
            dz = lane.z - z
          if (dx * dx + dz * dz > 187 ** 2) continue
          floor.lanes ??= new Uint8Array(laneExtent * laneExtent)
          const u = dx + laneExtent * 0.5,
            v = dz + laneExtent * 0.5,
            reach = lane.track + 2.35
          for (let h = Math.floor(v - reach - 1); h <= v + reach + 1; h++)
            for (let b = Math.floor(u - reach - 1); b <= u + reach + 1; b++) {
              const r = Math.hypot(b + 0.5 - u, h + 0.5 - v)
              floor.lanes[laneExtent * h + b] = Math.round(255 * smooth((reach + 1.3 - r) / 1.8))
            }
        }
      }
      if (!q.grassNear) continue
      const v = q.grass
      const gain = smooth(q.age)
      for (let k = 0; k < v.length; k += grassStride) {
        const dx = v[k] - x,
          dz = v[k + 2] - z
        const d = Math.sqrt(dx * dx + dz * dz + (v[k + 1] - level) ** 2)
        const end = grassRadius - 8 * v[k + 4] - 13 * v[k + 7]
        if (d >= end) continue
        const amount = gain * smooth((end - d) / 53)
        shadeFloor(floor.data, q, q.rows.length + k / grassStride, dx, dz, v[k + 4], v[k + 3] * 0.63, amount)
        data[i++] = dx
        data[i++] = dz
        data[i++] = 0.27 + 0.35 * v[k + 3]
        data[i++] = 0.54
        data[i++] = 1
        data[i++] = 0
        data[i++] = 0.88
        data[i++] = 0.46 * amount
      }
    }
    if (!i) {
      guide.z = 0
      link.bedInk.value = link.canopy.value
      return
    }
    records.clearUpdateRanges()
    records.addUpdateRange(0, i)
    records.needsUpdate = true
    mesh.geometry.instanceCount = i / 8
    stamp.uniforms.beam.value.set(bx, bz)
    stamp.uniforms.direct.value = tick / 12
    if (!page) {
      page = new T.WebGLRenderTarget(3072, 2048, { format: T.RedFormat, depthBuffer: false })
      page.texture.name = 'Refracted sunlight under the reef'
    }
    const target = gl.getRenderTarget(),
      alpha = gl.getClearAlpha()
    const shadow = gl.shadowMap,
      automatic = shadow.autoUpdate,
      pending = shadow.needsUpdate
    gl.getClearColor(clear)
    try {
      shadow.autoUpdate = false
      shadow.needsUpdate = false
      gl.setRenderTarget(page)
      gl.setClearColor(0, 0)
      gl.clear(true, false, false)
      gl.render(screen, eye)
      link.bedInk.value = page.texture
      guide.set(x, z, 1 / extent)
    } finally {
      gl.setRenderTarget(target)
      gl.setClearColor(clear, alpha)
      shadow.autoUpdate = automatic
      shadow.needsUpdate = pending
    }
  }
  return {
    update,
    clear: clearField,
    dispose() {
      clearField()
      copy.dispose()
      page?.dispose()
      stamp.dispose()
      mesh?.geometry.dispose()
      unit.dispose()
    },
  }
}
