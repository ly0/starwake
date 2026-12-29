// Lose a capital in the camera frustum. Rendering a torn outer surface
// must never detach, paint over or prematurely unload a shared ship mesh.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1344, 756)
    const report = await p.evaluate(async () => {
      const T = await import('three')
      const { hull, modelUsage } = await import('./hulls.js')
      const { breakLight } = await import('./breaklight.js')
      const check = (ok, message) => {
        if (!ok) throw Error(message)
      }
      const canvas = document.createElement('canvas')
      const scene = new T.Scene(),
        camera = new T.PerspectiveCamera(50, 16 / 9, 0.03, 290)
      const renderer = new T.WebGLRenderer({ canvas, antialias: true })
      renderer.setSize(1152, 648, false)
      camera.updateMatrixWorld()
      const state = { entities: [], scene: { sector: { id: 23, orbit: 1 } }, ruptures: [] }
      const event = breakLight(scene, canvas)
      const sun = new T.Vector3(0.36, 0.52, 0.77).normalize()
      const ship = () => hull(206, true)
      const before = modelUsage().active
      const actors = new Map()
      const T0 = performance.now() / 1000
      const removals = []
      let metal, lamps
      for (let i = 0; i < 4; i++) {
        const obj = new T.Group()
        const root = ship()
        obj.userData.solid = root
        const u = root.userData
        check(await u.detail, 'distant armour')
        check(!u.borrowOuter(), 'proxy requested a detail model')
        if (i !== 0) {
          check(await u.inspect(), 'fine armour')
          const skin = root.children[0]
          if (metal) check(metal === skin.children[0].geometry, 'armour is no longer shared')
          metal = skin.children[0].geometry
          lamps = skin.children[1].geometry
        }
        const victim = 'ship' + i,
          wreck = 'wreck' + i
        actors.set(victim, { model: 206, obj, prior: { kind: 'guard' } })
        state.entities.push({ id: wreck, kind: 'wreck' })
        state.ruptures.push({
          seq: 13240 + i,
          victim,
          wreck,
          model: 206,
          type: 'ship',
          start: T0,
          ignite: T0 + 0.2,
          size: 13.68,
          focus: 2,
          duration: 3.6,
          center: [(i - 1.5) * 13, 0, -44],
          motion: [0, 0, 0.06],
        })
      }
      const loaded = modelUsage().active
      const indices = metal.index.array.slice()
      const lights = lamps.index.array.slice()
      const parts = () => {
        let visible = []
        scene.traverseVisible((obj) => {
          if (obj.name.startsWith('Parted ')) visible.push(obj)
        })
        return visible
      }
      const draw = (time, saver = false) => {
        event.draw(state, camera, T0 + time, 648, saver, sun)
        renderer.render(scene, camera)
        return parts()
      }
      event.snapshot(state, actors, null, null, false)
      for (const actor of actors.values())
        check(
          event.coast(actor, T0, (obj) => {
            obj.userData.solid.userData.release()
            removals.push(actor)
          }),
          'hold before impact',
        )
      check(!draw(0.1).length && !removals.length, 'fractured before impact')
      const near = draw(0.37)
      check(
        removals.length === 4 && loaded === before + 2 && modelUsage().active === before + 1,
        'lease on wrong layer',
      )
      const hits = (meshes, g) => meshes.filter((obj) => obj.geometry === g)
      check(
        near.length === 8 && hits(near, metal).length === 2 && hits(near, lamps).length === 2,
        'near detail budget',
      )
      for (const obj of hits(near, metal)) {
        const cuts = obj.material.uniforms
        check(
          cuts.pieces.value.length === 124 &&
            cuts.pieces.value.every(Number.isFinite) &&
            cuts.cutPlane.value.z > 0,
          'cut transform',
        )
      }
      camera.position.z = 62
      camera.updateMatrixWorld()
      const far = draw(0.61)
      check(far.length === 4 && !hits(far, metal).length, 'distant mesh budget')
      camera.position.z = 0
      camera.updateMatrixWorld()
      check(!draw(0.65, true).length, 'reduced motion retained pieces')
      check(hits(draw(0.93), metal).length === 2, 'lost detail after camera change')
      const burned = draw(3)
      check(hits(burned, metal).length === 2 && !hits(burned, lamps).length, 'lights still powered')
      state.ruptures = []
      check(hits(draw(4.7), metal).length === 2, 'lost a registered wreck')
      state.entities.length = 0
      check(!draw(5).length, 'missing wreck still visible')
      event.clear()
      event.clear()
      check(modelUsage().active === before, 'wreck leaked model lease')
      check(
        indices.every((v, k) => v === metal.index.array[k]) &&
          lights.every((v, k) => v === lamps.index.array[k]),
        'modified shared index',
      )
      scene.traverse((obj) => {
        check(obj.geometry !== metal && obj.geometry !== lamps, 'retired slot holds a buffer')
      })
      check(renderer.getContext().getError() === 0, 'WebGL error')
      renderer.dispose()
      return { armour: indices.length, lamps: lights.length, near: near.length, far: far.length }
    })
    assert.deepEqual(errors, [])
    console.log('PASS capital plating and blackout', report)
  },
  { serverBinary: process.env.SW_SYSTEM_SERVER },
)
