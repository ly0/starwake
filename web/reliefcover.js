// Retain the surveyed variant, silhouette, yaw and extent at each root.
import * as T from 'three'
import { conifer, treeBark } from './evergreen.js'
import { islandBark } from './coastal.js'
import { outcrop } from './outcrop.js'
import { crownSide, crownPrints } from './roofprints.js'
import { surfaceAt } from './reliefgrid.js'

// At forestry scale use the paper map's canopy exposures on overlapping
// folded whorls. A gap survives a yaw change, even when looking down the trunk.
function whorls(index) {
  const crown = atob(crownPrints[index])
  const pixels = new Uint8Array(crownSide * crownSide * 4)
  for (let i = 0; i < crown.length; i++) {
    const a = crown.charCodeAt(i)
    const ink = Math.min(255, 76 + (a & 15) * 12)
    pixels.set([ink, ink, ink, (a >> 4) * 17], i * 4)
  }
  const texture = new T.DataTexture(pixels, crownSide, crownSide)
  texture.magFilter = T.LinearFilter
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  const p = [],
    tint = [],
    tex = []
  const broad = index % 10 >= 4
  const levels = broad ? 3 : 5
  for (let n = 0; n < levels; n++) {
    const f = n / (levels - 1),
      y = 1 - f * (broad ? 0.31 : 0.6)
    const r = broad ? 0.73 + 0.27 * Math.sin(f * Math.PI) : 0.42 + 0.58 * f
    const drop = broad ? 0.25 : 0.17
    const angle = n * 2.392
    function fan(j) {
      const a = (j * Math.PI) / 4,
        u = Math.cos(a),
        v = Math.sin(a)
      const k = 0.4 + 0.23 * (1 - f)
      p.push(r * Math.cos(a + angle), y - drop, r * Math.sin(a + angle))
      tex.push(0.5 + 0.5 * u, 0.5 + 0.5 * v)
      tint.push(k, k, k)
    }
    for (let j = 0; j < 8; j++) {
      p.push(0, y, 0)
      tex.push(0.5, 0.5)
      const l = 1.76 - 0.59 * f
      tint.push(l, l, l)
      fan(j + 1)
      fan(j)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(tex, 2))
  geometry.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  geometry.computeVertexNormals()
  return { geometry, texture }
}

export function coverLibrary(c) {
  const assets = new Map(),
    materials = new Map()
  function wood(key, make) {
    if (!materials.has(key))
      materials.set(
        key,
        new T.MeshLambertMaterial({
          vertexColors: true,
          side: T.DoubleSide,
          map: make(),
          alphaTest: 0.28,
          alphaToCoverage: true,
        }),
      )
    return materials.get(key)
  }
  function material(index) {
    if (index >= 16) return wood('palm', islandBark)
    return wood('leaves', () => treeBark(c.terrain === 0))
  }
  const stone = new T.MeshStandardMaterial({ roughness: 0.85, vertexColors: true })
  const work = new T.Object3D()
  const tint = new T.Color()
  function plant(tile, root) {
    const batches = new Map(),
      meshes = []
    const counts = tile.props.length
    for (const obj of tile.props) {
      const { plan, kind, x, z } = obj
      const near = counts < 3700 || Math.hypot(x, z) < tile.radius * 0.35
      const detail =
        kind === 1
          ? tile.radius < 475 && counts < 1900
            ? 2
            : tile.radius < 740 && near
              ? 1
              : 0
          : tile.radius < 410
            ? 0
            : 2
      const index = kind === 1 ? plan.index : plan.variety
      const id = kind + '-' + detail + '-' + index
      if (!batches.has(id)) batches.set(id, { detail, kind, index, rows: [] })
      batches.get(id).rows.push(obj)
    }
    for (const [id, { detail, kind, index, rows }] of batches) {
      if (!assets.has(id)) {
        if (kind !== 1) assets.set(id, { layers: [outcrop(c, kind, detail, index)], paint: stone })
        else if (!detail) {
          const { geometry, texture } = whorls(index)
          assets.set(id, { layers: [geometry], paint: wood(id, () => texture) })
        } else {
          const layers = [conifer(c, 1, index % 10)]
          if (detail === 2 && index < 16) layers.push(conifer(c, 2, index % 10))
          assets.set(id, { layers, paint: material(index) })
        }
      }
      const { layers, paint } = assets.get(id)
      for (const geometry of layers) {
        const mesh = new T.InstancedMesh(geometry, paint, rows.length)
        mesh.name = kind === 1 ? 'Tree crowns' : 'Outcrops'
        mesh.castShadow = mesh.receiveShadow = true
        rows.forEach(({ x, z, w, h, y, seed, plan }, i) => {
          const ground = surfaceAt(tile, x, z)
          work.position.set(x, Math.min(y, ground), z)
          work.rotation.set(0, plan.yaw, 0)
          work.scale.set(w, h, w * (plan.depth ?? 1))
          work.updateMatrix()
          mesh.setMatrixAt(i, work.matrix)
          if (kind === 1 && !detail) tint.setRGB(...plan.rgb.map((v) => v / 255), T.SRGBColorSpace)
          else tint.setScalar(kind === 1 ? 1.31 : 1)
          mesh.setColorAt(i, tint.multiplyScalar(0.85 + 0.35 * Math.sin(seed * 17.4) ** 2))
        })
        mesh.computeBoundingSphere()
        root.add(mesh)
        meshes.push(mesh)
      }
    }
    return () => {
      for (const m of meshes) m.dispose()
    }
  }
  return {
    plant,
    bark: () => material(0).map,
    dispose() {
      for (const { layers } of assets.values()) for (const geometry of layers) geometry.dispose()
      for (const m of materials.values()) {
        m.map.dispose()
        m.dispose()
      }
      stone.dispose()
      materials.clear()
      assets.clear()
    },
  }
}
