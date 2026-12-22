import * as T from 'three'
import { bristle, bristleMesh } from './bristle.js'
import { windray, windrayMesh } from './windray.js'
import { pennant, pennantMesh } from './pennant.js'

import { baleen, baleenMesh } from './baleen.js'
import { exhalation } from './exhalation.js'
import { pinion, pinionMesh } from './pinion.js'
import { tine, tineMesh } from './tine.js'
const animate = [windray, pennant, baleen, tine, bristle, pinion]
export function wildlife(terrain) {
  if (terrain === 0) return Promise.all([windrayMesh(), pennantMesh(), baleenMesh()])
  if (terrain === 7) return Promise.all([null, null, null, tineMesh(), bristleMesh(), pinionMesh()])
  return null
}
import { rangeBearing, basis } from './crust.js'
import { localPoint } from './terrainkit.js'

function specimen(spec, sky, track, gravity, field) {
  const { rig, bones, pose, detail, dispose } = animate[track.kind](spec, sky, track.small)
  // All three levels have the same bind bounds. Enclose the entire
  // wing stroke and tail sweep so the camera and the sun can reject
  // separate draws without recomputing an animated mesh each frame.
  const size = spec.geometry.boundingBox.getSize(new T.Vector3()).length()
  rig.boundingSphere = new T.Sphere(new T.Vector3(), size * 1.375)
  rig.frustumCulled = true
  const node = new T.Group()
  node.add(rig)
  const spray = track.kind === 2 ? exhalation(node, bones, sky, track.small, gravity) : null
  return {
    node,
    bones,
    mesh: rig,
    dispose() {
      spray?.dispose()
      dispose()
    },
    update(t, state, d, observer) {
      detail(d)
      pose(t, state, field, d)
      spray?.update(state, d, observer)
    },
  }
}
export function herd(c, wild, sky, tide) {
  const root = new T.Group(),
    units = new Map()
  function update(player, t, focus = false, zoom = 1) {
    const have = new Set()
    tide.clear()
    const frame = basis(player.at)
    if (player.height < 6500)
      for (const v of player.life || []) {
        const r = rangeBearing(player.at, v.at, c.R).range
        if (r > 3390 && !focus) continue
        let a = units.get(v.id)
        if (!a) {
          if (!wild[v.kind]) continue
          a = specimen(wild[v.kind], sky, v, c.chart.gravity, c)
          a.node.name = 'field-' + v.id
          units.set(v.id, a)
          root.add(a.node)
        }
        have.add(v.id)
        a.node.position.fromArray(localPoint(frame, c.R, v.at, v.height))
        a.node.position.y -= player.height
        a.node.rotation.set(v.pitch || 0, -v.yaw, v.bank || 0, 'YXZ')
        a.node.visible = true
        a.mesh.castShadow = r < 362 || !!focus
        a.update(t, v, Math.hypot(r, v.height - player.height) / Math.max(0.51, zoom), player)
        tide.mark(v, a, player.height)
      }
    for (const [i, u] of units) if (!have.has(i)) u.node.visible = false
  }
  return {
    root,
    units,
    update,
    dispose() {
      for (const a of units.values()) a.dispose()
      if (wild) for (const model of wild) if (model) for (const g of model.levels) g.dispose()
    },
  }
}
