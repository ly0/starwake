// IM-24 conveyor. The two collectors are authored in tools/ship/flotilla.py.
// Root units here are hull lengths. Rendering never determines yield.
import * as T from 'three'
const zHub = 0.1677,
  yHub = -0.012,
  xLip = 0.4805
export function jaw(out, side) {
  return out.set(xLip, yHub, zHub * side)
}
const bright = new T.MeshBasicMaterial({ color: 0x6ddfff, toneMapped: false })
const teeth = new T.MeshStandardMaterial({ color: 0xd2aa70, roughness: 0.71, metalness: 0.39 })
const jawPlate = new T.BoxGeometry(0.015, 0.037, 0.009)
const intake = new T.TorusGeometry(0.057, 0.003, 5, 26)
const bulb = new T.BoxGeometry(0.047, 0.011, 0.009)
export function gantry(ship) {
  const parts = [
    new T.InstancedMesh(jawPlate, teeth, 24),
    new T.InstancedMesh(intake, bright, 2),
    new T.InstancedMesh(bulb, bright, 16),
  ]
  const [spokes, rims, hoppers] = parts
  const tmp = new T.Object3D()
  for (const part of parts) {
    part.frustumCulled = false
    ship.add(part)
  }
  for (const [j, side] of [-1, 1].entries()) {
    for (let n = 0; n < 4; n++) {
      tmp.position.set(-0.203 + 0.083 * n, 0.041, 0.153 * side)
      tmp.updateMatrix()
      hoppers.setMatrixAt(2 * n + j, tmp.matrix)
      tmp.position.set(-0.203 + 0.083 * n, -0.052, 0.16 * side)
      tmp.updateMatrix()
      hoppers.setMatrixAt(8 + 2 * n + j, tmp.matrix)
    }
  }
  tmp.rotation.set(0, Math.PI / 2, 0)
  for (const [j, side] of [-1, 1].entries()) {
    tmp.position.set(0.465, yHub, zHub * side)
    tmp.updateMatrix()
    rims.setMatrixAt(j, tmp.matrix)
  }
  function update(t, e, rock, visible, quiet) {
    const working = e.action === 'mine' && !!rock
    hoppers.count = Math.min(16, Math.ceil((e.units || 0) / 3) * 2)
    hoppers.visible = visible && hoppers.count > 0
    rims.visible = spokes.visible = visible && working
    if (!spokes.visible) return
    const time = quiet ? 0 : t
    tmp.scale.setScalar(1)
    for (let n = 0; n < 24; n++) {
      const sign = n % 2 ? 1 : -1
      const a = sign * (time * 2.25 + (Math.PI * Math.floor(n / 2)) / 6)
      tmp.position.set(0.459, yHub + Math.cos(a) * 0.041, zHub * sign + Math.sin(a) * 0.041)
      tmp.rotation.set(a, 0.0, 0.18)
      tmp.updateMatrix()
      spokes.setMatrixAt(n, tmp.matrix)
    }
    spokes.instanceMatrix.needsUpdate = true
  }
  return {
    update,
    release: () => {
      for (const part of parts) part.dispose()
    },
  }
}
