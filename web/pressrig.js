// The table and the removable tools share the Z-up coordinate system
// of the Blender castings. The live job and the manual inspection both use
// this stage. It never sends flight, purchase or job commands.
import * as T from 'three'
import { unpackCasting } from './partsweep.js'

const smooth = (a, b, x) => T.MathUtils.smoothstep(x, a, b)
export function processPose(start, end, clock, open, reduced = false) {
  if (!(end > start && start > 0)) return { apart: open, cut: 0, completion: -1 }
  const f = T.MathUtils.clamp((clock - start) / (end - start), 0, 1)
  // The grips withdraw before the completed assembly is handed over.
  return {
    completion: f,
    apart: reduced ? 0 : 0.67 * (1 - smooth(0.06, 0.74, f)),
    cut: reduced ? 0 : smooth(0, 0.08, f) * (1 - smooth(0.88, 0.985, f)),
  }
}

export async function assemblyRig(signal, create) {
  const r = await fetch('media/assembly/1.bin', { signal })
  if (!r.ok) throw Error('装配台未就绪')
  const rig = unpackCasting(await r.arrayBuffer(), 401)
  if (signal.aborted) return
  return mountPress(rig, create)
}
export function mountPress(rig, create) {
  if (rig.parts.length !== 9) throw Error('装配台数据版本不匹配')
  const group = new T.Group()
  const parts = rig.parts.map(create)
  group.add(...parts)
  const [, ring, , port, starboard, left, right, headL, headR] = parts
  const out = new T.Box3(),
    tmp = new T.Box3(),
    center = new T.Vector3()
  const slide = new T.Vector3()
  function pose(meshes, angle, time, cut, apart) {
    out.makeEmpty()
    for (const m of meshes) out.union(tmp.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld))
    out.getCenter(center)
    out.getSize(slide)
    const radius = Math.hypot(slide.x, slide.y) * 0.5
    // Keep every corner inside the opposing heads in an exploded view.
    const unit = Math.max(1.04, radius * 0.97, slide.z * 0.86)
    const bottom = out.min.z - unit * 0.124
    const scan = 0.5 + 0.5 * Math.sin(time * 2.36 - 0.33)
    group.scale.setScalar(unit)
    group.position.set(center.x, center.y, bottom)
    group.rotation.z = angle
    ring.rotation.z = time * (0.035 + cut * 0.19)
    const gap = 0.16 + 0.106 * (1 - cut)
    const stroke = cut * (0.06 + Math.sin(time * 0.93) * 0.024)
    const level = 0.304 + 0.83 * scan
    port.position.x = left.position.x = -gap
    starboard.position.x = right.position.x = gap
    left.position.z = right.position.z = level
    headL.position.set(-gap + stroke, 0, level)
    headR.position.set(gap - stroke, 0, level)
    for (const m of parts) {
      m.material.uniforms.load.value = 0.06 + 0.73 * cut
      m.material.uniforms.mist.value = 0.42 + 0.14 * cut
    }
    const height = bottom + unit * level
    for (const m of meshes) m.material.uniforms.assembly.value.set(height, unit, cut, apart)
    group.updateMatrixWorld()
    return { unit, bottom }
  }
  function dispose() {
    group.removeFromParent()
    for (const m of parts) {
      m.geometry.dispose()
      m.material.dispose()
    }
  }
  return { group, pose, dispose }
}
