// Instanced mechanical parts in the local tangent of one installation.
// Never turn a hole in a gantry or a wheel into a solid blue billboard.
import * as T from 'three'
import { monumentPaint } from './monumentpaint.js'
import { fitPressure } from './pressure.js'
import { conifer } from './evergreen.js'
import { fadeSunShadow } from './shadowfade.js'
import { skyline } from './liftport.js'

export const finish = {
  shell: 0,
  metal: 1,
  stone: 2,
  well: 3,
  rooms: 4,
  lamp: 5,
  charge: 6,
  foil: 7,
  crop: 8,
  enamel: 9,
  warning: 10,
  ident: 11,
  melt: 12,
  glass: 13,
  pipe: 14,
  grate: 15,
  worklight: 16,
}
export const palette = [
  // Outer armor, contrasting tile, accent, process light, glazing
  [0x8498a1, 0x394f61, 0xaf5430, 0x8eeeff, 0x2c4b5a],
  null,
  [0x66574c, 0x2e3036, 0x9f4121, 0xff6918, 0x56382b],
  [0xb7cddc, 0x485f75, 0xb05b30, 0x9cdeff, 0x468aba],
  [0x847868, 0x373e46, 0xb1752b, 0xffc688, 0x454448],
  [0xb89262, 0x4c4450, 0xb0582c, 0xffdf9c, 0xb18547],
  null,
  [0x779489, 0x304946, 0xb98841, 0x97ebbf, 0x336357],
]
const unitY = new T.Vector3(0, 1, 0)
const shape = {
  slab: () => new T.BoxGeometry(1, 1, 1),
  round: () => new T.CylinderGeometry(0.5, 0.5, 1, 48),
  neck: () => new T.CylinderGeometry(0.346, 0.5, 1, 48),
  flare: () => new T.CylinderGeometry(0.5, 0.346, 1, 48),
  cone: () => new T.CylinderGeometry(0.067, 0.5, 1, 36),
  pipe: () => new T.CylinderGeometry(0.5, 0.5, 1, 10),
  facet: () => new T.CylinderGeometry(0.5, 0.5, 1, 12, 1, false, Math.PI / 12),
  collar: () => new T.TorusGeometry(0.474, 0.026, 8, 64).rotateX(-Math.PI / 2).scale(1, 1 / 0.052, 1),
  belt: () => new T.TorusGeometry(0.488, 0.012, 6, 80).rotateX(-Math.PI / 2).scale(1, 1 / 0.024, 1),
}
export function fabrication(plan, terrain, seed, bark) {
  const root = new T.Group(),
    lights = [],
    effects = [],
    pivots = [],
    seats = [],
    meshes = [],
    occlusion = []
  const stamp = new T.Object3D(),
    strut = new T.Vector3()
  const colors = palette[terrain]
  const wreck = plan.stage === 0,
    building = plan.stage === 1,
    on = plan.stage === 3
  const [skin, shade, accent, fluor, glass] = colors
  const steel = 0x535a5f,
    black = 0x242a2e,
    silver = 0x989d99,
    amber = 0xffc478,
    white = 0xcbe8ff
  let serial = (seed ^ Math.imul(39109, plan.index)) >>> 0
  const rng = () => {
    serial = (Math.imul(serial, 1664525) + 1013904223) >>> 0
    return serial / 4294967296
  }
  let local = new T.Matrix4(),
    parent = root,
    level = 0
  const buckets = new Map(),
    greens = new Map()
  function grow(x, y, z, spread, height, species) {
    if (!bark) return
    const a = new T.Matrix4().makeRotationY(rng() * Math.PI * 2)
    a.scale(new T.Vector3(spread, height, spread))
    a.setPosition(x, y, z).premultiply(local)
    if (!greens.has(species)) greens.set(species, [])
    greens.get(species).push(a)
  }
  function store(name, col, finish, x, y, z, w, h, d, power) {
    const noise = rng()
    if (wreck && level > 0 && noise < (level === 1 ? 0.135 : 0.33)) return
    if (building && level > 0 && noise < 0.127) return
    const key = parent.id + '/' + level + '/' + name
    let b = buckets.get(key)
    if (!b) {
      b = { name, level, parent, matrices: [], inks: [], tones: [] }
      buckets.set(key, b)
    }
    stamp.position.set(x, y, z)
    stamp.scale.set(w, h, d)
    stamp.updateMatrix()
    const transform = new T.Matrix4().multiplyMatrices(local, stamp.matrix)
    b.matrices.push(transform)
    b.tones.push(col)
    b.inks.push(finish, noise, +!['slab'].includes(name), power)
    if (parent === root && (finish === 5 || finish === 6 || finish === 12 || finish === 16)) {
      const color = new T.Color(col)
      const p = new T.Vector3()
      const n = Math.min(18, Math.max(1, Math.ceil(Math.max(w, h, d) / 135)))
      const axis = w >= Math.max(h, d) ? 'x' : h > d ? 'y' : 'z'
      const radius = finish === 12 ? 452 : finish === 6 ? 322 : 179
      for (let i = 0; i < n; i++) {
        const pos = p.set(0, 0, 0).clone()
        pos[axis] = (i + 0.5) / n - 0.5
        lights.push([pos.applyMatrix4(transform), color, power * (finish === 5 ? 0.16 : 0.38), radius])
      }
    }
  }
  // All rotations are intrinsic YZX, matching the server contact basis.
  function part(name, col, coat, x, y, z, w, h, d, yaw = 0, lean = 0, pitch = 0, power = 1) {
    stamp.rotation.set(pitch, yaw, lean, 'YZX')
    store(name, col, coat, x, y, z, w, h, d, power)
  }
  function box(...a) {
    part('slab', ...a)
  }
  function drum(col, coat, x, y, z, diameter, height, style = 'round') {
    part(style, col, coat, x, y, z, diameter, height, diameter)
  }
  function beam(col, coat, a, b, width, depth = width, pipe = false) {
    strut.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const len = strut.length()
    stamp.quaternion.setFromUnitVectors(unitY, strut.normalize())
    store(
      pipe ? 'pipe' : 'slab',
      col,
      coat,
      (a[0] + b[0]) * 0.5,
      (a[1] + b[1]) * 0.5,
      (a[2] + b[2]) * 0.5,
      width,
      len,
      depth,
      1,
    )
  }
  function tube(col, a, b, width) {
    beam(col, finish.pipe, a, b, width, width, true)
  }
  function group(x, y, z, yaw, lean, pitch, fn) {
    const old = local
    local = new T.Matrix4()
      .makeRotationFromEuler(new T.Euler(pitch, yaw, lean, 'YZX'))
      .setPosition(x, y, z)
      .premultiply(old)
    fn()
    local = old
  }
  function spin(axis, rate, fn, travel) {
    const node = new T.Group()
    local.decompose(node.position, node.quaternion, node.scale)
    const old = local,
      up = parent
    local = new T.Matrix4()
    parent = node
    fn()
    parent = up
    local = old
    up.add(node)
    if (on || (building && travel?.service))
      pivots.push({ node, rate, axis, travel, q: node.quaternion.clone(), start: node.position.clone() })
  }
  function lod(n, fn) {
    const before = level
    level = Math.max(n, before)
    fn()
    level = before
  }
  function around(n, r, y, fn, offset = 0) {
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * (i + offset)) / n
      group(r * Math.sin(a), y, r * Math.cos(a), a, 0, 0, () => fn(i, a))
    }
  }
  function glow(col, x, y, z, w, h, d, power = 1, signal = false) {
    box(col, signal ? 10 : 5, x, y, z, w, h, d, 0, 0, 0, power)
  }
  function mount(name, x, y, z, size = 1, yaw = 0, pitch = 0) {
    const pose = new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch, yaw, 0, 'YZX'))
    pose.scale(new T.Vector3(size, size, size))
    pose.setPosition(x, y, z).premultiply(local)
    seats.push({ name, matrix: pose, size })
    if (name === 'pressure') seats.push({ name: 'runner', matrix: pose, size })
  }
  function effect(kind, x, y, z, w, h, d, col = fluor, power = 1) {
    const pos = new T.Vector3(x, y, z).applyMatrix4(local)
    const rot = new T.Quaternion().setFromRotationMatrix(local)
    effects.push({ kind, pos, rot, w, h, d, col, power })
  }
  function structure(material) {
    for (const { parent, name, level, matrices, inks, tones } of buckets.values()) {
      const geometry = shape[name]()
      const mesh = new T.InstancedMesh(geometry, material, matrices.length)
      mesh.name = 'Works / ' + name + ' / ' + level
      const ink = new T.InstancedBufferAttribute(new Float32Array(inks), 4)
      geometry.setAttribute('finish', ink)
      for (let i = 0; i < matrices.length; i++) {
        mesh.setMatrixAt(i, matrices[i])
        mesh.setColorAt(i, new T.Color(tones[i]))
      }
      mesh.castShadow = mesh.receiveShadow = true
      mesh.userData.reach = level
      parent.add(mesh)
      if (parent === root && level === 0 && name !== 'collar' && name !== 'belt') occlusion.push(mesh)
      meshes.push(mesh)
    }
    buckets.clear()
    return root
  }
  function assemble(sky) {
    const paint = monumentPaint(plan, terrain, sky, lights)
    structure(paint.mat)
    let leaves
    if (greens.size) {
      // Share the forest's actual crown meshes and alpha atlas. The atlas
      // belongs to the landscape, so withdrawing a station never frees it.
      leaves = new T.MeshLambertMaterial({
        vertexColors: true,
        map: bark,
        side: T.DoubleSide,
        alphaTest: 0.244,
        alphaToCoverage: true,
      })
      leaves.onBeforeCompile = fadeSunShadow
      leaves.customProgramCacheKey = () => 'district-crowns'
      for (const [species, poses] of greens) {
        const geometry = conifer({ terrain }, 1, species)
        const mesh = new T.InstancedMesh(geometry, leaves, poses.length)
        poses.forEach((p, i) => mesh.setMatrixAt(i, p))
        mesh.name = 'District / terraces'
        mesh.userData.reach = 1
        mesh.castShadow = mesh.receiveShadow = true
        meshes.push(mesh)
        root.add(mesh)
      }
      greens.clear()
    }
    const shadow = skyline(occlusion)
    const fitted = fitPressure(root, seats, paint, on)
    const q = new T.Quaternion()
    let baked
    return {
      root,
      paint,
      shadow,
      effects,
      update(t, range, time, zoom) {
        fitted?.update(time, range, zoom)
        if (range < 9300 && !baked) {
          baked = paint.bake(occlusion)
          root.userData.baked = Promise.all([baked, paint.mat.userData.ready, fitted?.ready])
        }
        const lod = range < 5900 ? 2 : range < 12600 ? 1 : 0
        for (const mesh of meshes) mesh.visible = mesh.userData.reach <= lod
        for (const m of pivots) {
          if (m.travel) m.travel(m.node, m.start, time)
          else m.node.quaternion.multiplyQuaternions(m.q, q.setFromAxisAngle(m.axis, m.rate * time))
        }
      },
      dispose() {
        shadow.dispose()
        fitted?.dispose()
        for (const mesh of meshes) {
          mesh.dispose()
          mesh.geometry.dispose()
        }
        leaves?.dispose()
        paint.dispose()
      },
    }
  }
  return {
    plan,
    terrain,
    root,
    skin,
    shade,
    accent,
    fluor,
    glass,
    steel,
    black,
    silver,
    amber,
    white,
    rng,
    wreck,
    building,
    on,
    box,
    part,
    drum,
    tube,
    beam,
    group,
    around,
    spin,
    lod,
    glow,
    effect,
    mount,
    grow,
    structure,
    assemble,
  }
}
