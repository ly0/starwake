// Use a horizontal calibration plate in the actual local frame. Measure
// visible area from the fragment shader and direct light from the unmodified
// PBR path. The reference is a separate full sky at each sample on the plate.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1216, 760)
    const readings = await p.evaluate(
      async (catalog) => {
        const T = await import('three')
        const { yard } = await import('/architecture.js')
        const { structure } = await import('/dimensions.js')
        const { director } = await import('/skyframe.js')
        const { registerYard, yardLight } = await import('/yardlight.js')
        const { exposeStructures, shadowData, releaseSun } = await import('/sundial.js')
        const { deckSurvey } = await import('/terminatorindex.js')
        const { fieldShift } = await import('/deckshadow.js')
        const { fieldAt } = await import('/parallax.js')
        const { solarExposure } = await import('/daylight.js')
        const { objectScale, modelOffset } = await import('/proportions.js')
        const v = () => new T.Vector3()
        const renderer = new T.WebGLRenderer({ antialias: false })
        const W = 1536,
          H = 95,
          res = 0.004
        const target = new T.WebGLRenderTarget(W, H)
        renderer.setRenderTarget(target)
        const cam = new T.OrthographicCamera(
          (-W * res) / 2,
          (W * res) / 2,
          (H * res) / 2,
          (-H * res) / 2,
          0.1,
          30,
        )
        const world = new T.Scene(),
          primary = new T.DirectionalLight(0xff0000, 0)
        const bounce = new T.DirectionalLight(0x0000ff, 0.2)
        const key = new T.DirectionalLight(0x00ee00, 0.4)
        const planet = new T.DirectionalLight(0xfff999, 0.3)
        const lamps = { key, bounce, planet, vault: 0.35, reflected: 0.21 }
        world.add(bounce, primary, planet, key)
        const results = []
        for (const [id, way] of [
          [2996, 13],
          [2638, 10],
          [3202, 5],
          [3630, 28],
          [1656, 12],
        ]) {
          const site = structure(id, way, catalog)
          const base = fieldAt(id, way)
          const rot = director(base)
          const local = new T.Matrix3().setFromMatrix4(
            new T.Matrix4().makeRotationFromQuaternion(rot),
          )
          const mode = { id, way, local }
          const scale = objectScale(site.e, site.style)
          const offset = new T.Vector3(...modelOffset(site.e))
          const limb = deckSurvey(site)
          const { right, sun } = limb
          // Register at the actual centre. For a crossing, slide the test
          // plate along the local gradient to bracket the limb. Its full
          // width may be smaller than the offset to the new hull centre.
          const normal = local.clone().transpose()
          const shift = limb.crosses
            ? -fieldShift(limb.line, offset.clone().applyMatrix3(normal)).clearance
            : 0
          const centre = offset.clone().addScaledVector(right, shift)
          // The centre ray grazes the planet, but a curved limb need
          // not occult exactly half of a large apparent stellar disc.
          const clearance = (dx) =>
            fieldShift(limb.line, centre.clone().addScaledVector(right, dx).applyMatrix3(normal)).clearance
          if (limb.crosses && !(clearance(-res / 2) < 0 && clearance(res / 2) > 0)) {
            throw Error('calibration plate missed the limb')
          }
          const plate = yard(4326)
          plate.metal.box(1000 * shift / scale, -16 / scale, 0, 6480 / scale, 32 / scale, 512 / scale, 0xdddddd)
          const root = new T.Group()
          const solid = plate.finish(),
            mesh = solid.children[0].children[0]
          const mat = mesh.material
          mat.map = null
          mat.emissiveMap = null
          mat.emissive.set(0)
          mat.metalness = 0
          mat.roughness = 1
          const depthTest = { value: false }
          const build = mat.onBeforeCompile
          mat.onBeforeCompile = (shader) => {
            build(shader)
            shader.uniforms.testFraction = depthTest
            shader.fragmentShader =
              'uniform bool testFraction;\n' +
              shader.fragmentShader.replace(
                '#include <opaque_fragment>',
                `if(testFraction){
            float q=floor(localFraction*65535.+.5);
            outgoingLight=vec3(floor(q/256.),mod(q,256.),0.)/255.;
          }
          #include <opaque_fragment>`,
              )
          }
          root.userData.solid = solid
          root.add(solid)
          root.scale.setScalar(scale)
          root.position.copy(offset)
          root.quaternion.setFromRotationMatrix(
            new T.Matrix4().makeBasis(right, sun, right.clone().cross(sun)),
          )
          registerYard(root, site.e, id, way)
          world.add(root)
          cam.position.copy(centre).addScaledVector(sun, 10)
          cam.up.copy(sun).cross(right)
          cam.lookAt(centre)
          bounce.position.copy(sun)
          key.position.copy(sun)
          primary.position.set(1, 0.45, 0.68)
          const profile = (mesh) => yardLight(mesh, mode)
          if (
            !profile(mesh) ||
            yardLight(mesh, { ...mode, way: way + 1 }) ||
            yardLight(mesh, { ...mode, trip: {} })
          )
            throw Error('unregistered chart')
          const render = (amount, test = false) => {
            primary.intensity = amount
            key.intensity = amount / 2
            bounce.intensity = 0.1 + amount
            planet.intensity = amount
            planet.position.set(amount, 1, -amount)
            depthTest.value = test
            exposeStructures(renderer, world, primary, { local, profile, lamps })
            renderer.render(world, cam)
            const row = new Uint8Array(W * 4)
            renderer.readRenderTargetPixels(target, 0, (H - 1) / 2, W, 1, row)
            return row
          }
          const data = render(0, true)
          const dark = render(0)
          const lit = render(7)
          const u = shadowData(mat)
          let peak = 0,
            location = 0,
            all = 0,
            unstable = 0,
            transition = 0,
            partial = 0,
            lo = 255,
            hi = 0,
            bleed = 0
          const inverse = normal
          let at = -1,
            exact = -1
          for (let j = 0; j < W; j++) {
            const p = centre
              .clone()
              .addScaledVector(right, (j + 0.5 - W / 2) * res)
              .applyMatrix3(inverse)
            const eye = p.clone().add(v().fromArray(base.origin)).toArray()
            const truth = solarExposure(fieldAt(id, way, eye)).fraction
            const f = (data[4 * j] * 256 + data[4 * j + 1]) / 65535
            if (exact < 0 && truth >= 0.5) exact = j
            if (at < 0 && f >= 0.5) at = j
            const delta = Math.abs(truth - f)
            if (limb.line.pen < res && delta > 0.002) transition++
            else if (delta > peak) {
              peak = delta
              location = j
            }
            if (truth > 0.01 && truth < 0.99) partial++
            all += delta
            if (dark[j * 4] !== lit[j * 4] || dark[j * 4 + 1] !== lit[j * 4 + 1]) unstable++
            lo = Math.min(lo, dark[j * 4])
            hi = Math.max(hi, dark[j * 4])
            bleed = Math.max(bleed, Math.abs(dark[j * 4 + 2] - lit[j * 4 + 2]))
          }
          if ([u.keyNumber.value, u.bounceNumber.value, u.planetNumber.value].join('/') !== '3/0/2')
            throw Error('wrong fill binding')
          const r = {
            id,
            way,
            peak,
            location,
            avg: all / W,
            unstable,
            transition,
            partial,
            crosses: limb.crosses,
            lo,
            hi,
            bleed,
            at,
            exact,
            n: u.sourceWorld.value.distanceTo(sun),
            status: renderer.getContext().getError(),
          }
          results.push(r)
          world.remove(root)
          root.traverse((o) => {
            o.geometry?.dispose()
            o.material?.dispose()
          })
          if (u.silhouette.value) throw Error('curve retained')
        }
        releaseSun(renderer)
        target.dispose()
        renderer.dispose()
        return results
      },
      { sectors: catalog.sectors },
    )
    console.log(JSON.stringify(readings))
    for (const r of readings) {
      assert.equal(r.status, 0)
      assert.equal(r.unstable, 0)
      assert.equal(r.bleed, 0)
      assert.ok(r.n < 1e-6)
      assert.ok(r.hi > r.lo + 1)
      assert.ok(r.peak < 0.0001)
      assert.ok(r.transition < 2)
      assert.ok(Math.abs(r.at - r.exact) <= 1)
      if (r.crosses) assert.ok(r.exact > 0 && r.exact < 1536)
    }
    assert.ok(readings[0].lo < 5 && readings[0].hi > 35)
    assert.ok(readings[1].partial > 500)
    assert.ok(readings[4].partial > 350)
    assert.deepEqual(readings.map((r) => r.crosses), [true, true, true, false, true])
    assert.deepEqual(errors, [])
    console.log('PASS five registered plates and 7680 physical sightlines')
  },
  { gpu: true, states: [{ Docked: true }] },
)
