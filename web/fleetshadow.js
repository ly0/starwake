import * as T from 'three'
import { illuminateHull } from './battlelight.js'

// A second camera follows the local sun over the fleet. The battle is
// measured in kilometres. The rectangle in light space never moves with
// the tracking camera, so the shadow also stands still between cuts.
const span = 96
const size = 1536
const bias = new T.Matrix4().makeScale(0.5, 0.5, 0.5).setPosition(0.5, 0.5, 0.5)

export function fleetShadows(renderer, scene) {
  const layers = new T.Scene()
  const depth = new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide })
  const lamp = new T.OrthographicCamera(-span / 2, span / 2, span / 2, -span / 2, 0, 2 * span)
  const solar = new T.Matrix4()
  const world = new T.Matrix4()
  const local = new T.Matrix4()
  const centre = new T.Vector3()
  const sunside = {
    atlas: null,
    fromEye: new T.Matrix4(),
    fromCentre: new T.Matrix4(),
    sun: new T.Vector3(),
    body: new T.Vector3(),
    strength: 0,
    angle: 0,
  }
  let map,
    count = 0
  function collect(root) {
    if (!root?.visible) return
    const shell = root.userData.shadowShell?.()
    if (!shell) return
    root.updateWorldMatrix(true, false)
    if (root.matrixWorld.getMaxScaleOnAxis() < 0.09) return
    let copy = layers.children[count++]
    if (!copy) {
      copy = new T.Mesh(shell.geometry, depth)
      copy.matrixAutoUpdate = false
      layers.add(copy)
    }
    shell.updateMatrix()
    shell.parent.updateMatrix()
    copy.geometry = shell.geometry
    copy.matrix.multiplyMatrices(root.matrixWorld, shell.parent.matrix).multiply(shell.matrix)
    copy.matrixWorldNeedsUpdate = true
    copy.visible = true
  }
  function clear() {
    illuminateHull(scene, null)
    if (!map) return
    map.dispose()
    map = sunside.atlas = null
    layers.clear()
  }
  function render(camera, focus, primary, planet, actors, active, angle = 0) {
    if (!focus) {
      clear()
      return null
    }
    centre.set(focus[0], focus[2], -focus[1])
    lamp.position.copy(centre).addScaledVector(primary.position, span)
    lamp.lookAt(centre)
    lamp.updateMatrixWorld(true)
    count = 0
    collect(active)
    for (const actor of actors.values()) {
      if (actor.model >= 0 && actor.obj.visible) collect(actor.obj.userData.solid)
    }
    for (let i = count; i < layers.children.length; i++) {
      layers.children[i].geometry = null
      layers.children[i].visible = false
    }
    if (!map) {
      const atlas = new T.DepthTexture(size, size, T.UnsignedIntType)
      atlas.minFilter = atlas.magFilter = T.NearestFilter
      map = new T.WebGLRenderTarget(size, size, { format: T.RedFormat, depthTexture: atlas })
      map.texture.name = 'Fleet shadow'
      sunside.atlas = atlas
    }
    const prior = renderer.getRenderTarget()
    try {
      renderer.setRenderTarget(map)
      if (!renderer.autoClear || !renderer.autoClearDepth) renderer.clear(false, true, false)
      renderer.render(layers, lamp)
    } finally {
      renderer.setRenderTarget(prior)
    }
    solar.multiplyMatrices(bias, lamp.projectionMatrix).multiply(lamp.matrixWorldInverse)
    local.makeTranslation(centre.x, centre.y, centre.z)
    sunside.fromCentre.multiplyMatrices(solar, local)
    camera.updateMatrixWorld(true)
    sunside.fromEye.multiplyMatrices(solar, camera.matrixWorld)
    sunside.sun.copy(primary.position).transformDirection(camera.matrixWorldInverse)
    sunside.body.copy(planet).transformDirection(camera.matrixWorldInverse)
    sunside.strength = Math.min(1, primary.intensity * 0.52)
    sunside.angle = angle
    illuminateHull(scene, sunside)
    return sunside
  }
  return { render, clear }
}
