// Exercise the same public mesh controls used by watch, fleets and the
// inspection windows. Distinct pilots must never share livery or engine time.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { capsuleModel } from '../web/capspec.js'
import { readFile } from 'node:fs/promises'
const manifest = JSON.parse(await readFile('web/media/hulls/manifest.json', 'utf8'))
// The pod has its own metadata sheet. Its model number stays fixed as
// new classes are appended to the pilot roster.
const pod = JSON.parse(await readFile('web/media/hulls/' + capsuleModel + '.json', 'utf8'))
assert.equal(pod.hull, capsuleModel)
assert.equal(manifest[capsuleModel], undefined)
manifest[capsuleModel] = pod
await game(async (pilot, errors) => {
  const { p } = await pilot(1280, 840)
  const measurements = await p.evaluate(async (countModels) => {
    const { hull } = await import('./hulls.js')
    const pairs = []
    const { Box3 } = await import('three')
    let plates
    const check = (test, why) => {
      if (!test) throw Error(why)
    }
    function count(model) {
      let n = 0
      model.traverse((part) => {
        if (part.isMesh && !part.material.isShaderMaterial)
          n += (part.geometry.index?.count || part.geometry.attributes.position.count) / 3
      })
      return n
    }
    function scale(root) {
      root.updateMatrixWorld(true)
      const box = new Box3()
      root.traverse((o) => {
        if (!o.isMesh || o.material.isShaderMaterial) return
        const geo = o.geometry
        if (!geo.boundingBox) geo.computeBoundingBox()
        box.union(geo.boundingBox.clone().applyMatrix4(o.matrixWorld))
      })
      return box.max.x - box.min.x
    }
    function read(root) {
      let lamp,
        aperture,
        jet,
        metal,
        shine = 0
      root.traverse((o) => {
        if (o.isPoints) lamp = o
        if (o.material?.name === 'Thruster galleries') aperture = o
        if (o.material?.uniforms?.jetColor) jet = o.material.uniforms
        if (o.material?.isMeshStandardMaterial && !metal) metal = o
        if (o.isMesh && o.material.isMeshBasicMaterial) shine++
      })
      return { lamp, jet, metal, shine, aperture }
    }
    for (const i of [
      7,
      0,
      17,
      18,
      19,
      20,
      21,
      1,
      2,
      3,
      4,
      5,
      6,
      8,
      9,
      10,
      11,
      12,
      13,
      14,
      15,
      16,
      ...Array.from({ length: countModels - 22 }, (_, i) => 22 + i),
    ]) {
      const a = hull(i, true),
        b = hull(i, true)
      const u = a.userData,
        v = b.userData
      await Promise.all([u.detail, v.detail])
      const distant = count(a)
      const stock = read(a).metal.material
      plates ??= stock.normalMap
      check(plates?.image?.width === 2048 && stock.normalMap === plates, 'atlas ' + i)
      check(Math.abs(scale(a) - 10) < 1e-5, 'proxy length ' + i)
      check(!u.detailed() && !v.detailed(), 'proxy ' + i)
      check(distant > 0 && distant === count(b), 'far ' + i)
      const job = u.inspect()
      u.standOff()
      await job
      check(!u.detailed() && count(a) === distant, 'delayed ' + i)
      u.setFit(0, 1)
      const coat = read(a).metal.material
      check(coat !== stock && read(b).metal.material === stock, 'livery ' + i)
      await Promise.all([u.inspect(), v.inspect()])
      const view = read(a),
        other = read(b)
      const full = count(a)
      check(Math.abs(scale(a) - 10) < 1e-5, 'near length ' + i)
      check(view.metal.material.normalMap === plates, 'paint relief ' + i)
      check(view.aperture?.geometry.userData.drivePoints > 10, 'drive points ' + i)
      check(view.aperture.material !== other.aperture.material, 'drive colour isolation ' + i)
      check(u.detailed() && v.detailed() && full > distant && count(b) === full, 'inspect ' + i)
      check(
        view.metal.geometry === other.metal.geometry && view.metal.material !== other.metal.material,
        'buffers ' + i,
      )
      u.animate(3.5, 0.69)
      v.animate(1, 0.23)
      check(view.jet.power.value === 0.69 && other.jet.power.value === 0.23, 'engine ' + i)
      check(view.shine && other.shine, 'light set ' + i)
      for (let j = 0; j < 12; j++) {
        u.standOff()
        check(count(a) === distant && !u.detailed() && !read(a).jet, 'distant after switch ' + i)
        u.setFit(0, 0)
        check(read(a).metal.material === stock, 'original ' + i)
        await u.inspect()
        check(read(a).metal.material === other.metal.material, 'clean ' + i)
        check(read(a).jet.jetColor.value.equals(other.jet.jetColor.value), 'plume reset ' + i)
        u.setFit(0, 1)
        check(read(a).metal.material === view.metal.material, 'respray ' + i)
        check(count(a) === full, 'stable count ' + i)
        if (i === 17) check(read(a).lamp === view.lamp && view.lamp !== other.lamp, 'lantern signal')
      }
      u.standOff()
      check(read(a).metal.material === coat, 'coat preserved ' + i)
      u.release()
      check(!a.children.length && count(b) === full, 'release ' + i)
      v.release()
      const detached = hull(i, true)
      const tasks = [detached.userData.detail, detached.userData.inspect()]
      detached.userData.release()
      await Promise.all(tasks)
      check(!detached.children.length, 'late model ' + i)
      pairs.push([i, distant, full])
    }
    return pairs
  }, 229)
  assert.equal(measurements.length, 229)
  assert.equal(new Set(measurements.map(([i]) => i)).size, 229)
  for (const [id, far, fine] of measurements)
    if (id) {
      assert.equal(far, manifest[id].proxy)
      assert.equal(fine, manifest[id].triangles)
    }
  assert.deepEqual(errors, [])
  console.log(measurements)
  console.log('PASS 229 classes, late surfaces, livery removal, dual pilots and 2748 switches')
})
