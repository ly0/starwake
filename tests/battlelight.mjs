// Exercise the production resolve with surveyed depth planes. Scene readback
// belongs to this separate renderer, never to a player's persistent profile.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(
  async (pilot, errors) => {
    const { p } = await pilot(1310, 760)
    const report = await p.evaluate(async () => {
      const T = await import('three')
      const { optics } = await import('./optics.js')
      const { flashBank, fireUniforms, incidentLight, expandingFront } = await import('./battlelight.js')
      const { broadside } = await import('./broadside.js')
      const { breakLight } = await import('./breaklight.js')
      const check = (q, m) => {
        if (!q) throw Error(m)
      }
      const w = 960,
        h = 640
      const camera = new T.PerspectiveCamera(58, w / h, 0.003, 370)
      camera.updateMatrixWorld()
      const centre = new T.Vector3(0, 0, -8)
      const samples = []
      for (const fallback of [false, true]) {
        const canvas = document.createElement('canvas')
        const gl = canvas.getContext('webgl2', { antialias: true, preserveDrawingBuffer: true })
        if (fallback) {
          const get = gl.getExtension.bind(gl)
          gl.getExtension = (n) =>
            ['EXT_color_buffer_float', 'EXT_clip_control'].includes(n) ? null : get(n)
        }
        const renderer = new T.WebGLRenderer({ canvas, context: gl })
        renderer.setSize(w, h)
        const scene = new T.Scene()
        const surface = new T.ShaderMaterial({
          vertexShader: 'void main() { gl_Position=projectionMatrix*modelViewMatrix*vec4(position.xyz,1.); }',
          fragmentShader:
            'void main() { gl_FragColor=vec4(vec3(.128+.1*sin(gl_FragCoord.x*.67+gl_FragCoord.y*.42)),1.); }',
        })
        // Right side is four km away, in front of the advancing wave.
        for (const [x, z] of [
          [0, -19],
          [20, -4],
        ]) {
          const panel = new T.Mesh(new T.PlaneGeometry(40, 30), surface)
          panel.position.set(x, 0, z)
          scene.add(panel)
        }
        const lens = optics(renderer, scene)
        lens.resize(true)
        const rig = flashBank(scene)
        const binding = fireUniforms()
        const shader = { uniforms: {}, fragmentShader: '' }
        binding.wire(shader)
        const { flashCount, flashColor } = shader.uniforms
        const capture = (age) => {
          rig.start(camera)
          for (let i = 0; i < 300; i++) rig.lamp(centre, null, 0xff8235, 2, i === 299 ? 22 : 1)
          rig.front(centre, 2.6, age)
          rig.finish(age + 10, 16)
          binding.use(scene)
          check(flashCount.value === 10 && flashColor.value.includes((22 * 2) / 8), 'light budget')
          binding.use(new T.Scene())
          check(flashCount.value === 0, 'dock preview received other scene lights')
          lens.draw(scene, camera)
          const a = new Uint8Array(w * h * 4)
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a)
          check(gl.getError() === gl.NO_ERROR, 'depth readback')
          return a
        }
        const first = capture(0),
          refracted = capture(0.134),
          clear = capture(0.65)
        let front = 0,
          back = 0,
          residue = 0
        for (let i = 0; i < first.length; i += 4) {
          if (first[i] !== clear[i]) residue++
          if (Math.abs(first[i] - refracted[i]) < 4) continue
          const x = (i / 4) % w
          if (x > w / 2 + 3) front++
          if (x < w / 2 - 3) back++
        }
        check(back > 700 && !front && !residue, 'foreground or residual distortion ' + [back, front, residue])
        check(!expandingFront(scene), 'expired wave')
        const depth = canvas.dataset.depth
        if (fallback) check(depth === 'linear', 'fallback ignored')
        lens.resize(false)
        samples.push({ fallback, depth, back, front, residue })
        renderer.dispose()
      }
      // Fill the draw pools well past the peak exercise salvo. A stopped
      // battle or a switch into power saving must release all light.
      const fleet = new T.Scene()
      const guns = broadside(fleet)
      guns.start(camera)
      guns.finish(9)
      check(fleet.children.length === 0, 'idle pools added to the scene')
      const start = new T.Vector3(-2.63, 0.38, -8)
      const contact = new T.Vector3(1.28, 0.55, -10)
      const normal = new T.Vector3(-1, 0, 0)
      for (let round = 0; round < 2; round++) {
        guns.start(camera, 10 + round, 'first')
        for (let i = 1; i <= 750; i++) {
          const fx = { seq: i, amount: 139, effect: 'shard', start: i % 7 }
          guns.fire(fx, start, contact, 1.4, 0xeeb467, 0.11, 0.25)
          guns.hit(fx, contact, normal, 1.9, 0xf19765, 0.2, false)
          guns.torpedo(fx, start, contact, 0.5, i % 2, new T.Vector3())
        }
        guns.finish(10 + round)
        const lit = fleet.children.filter((c) => c.visible)
        check(lit.length === 5 && incidentLight(fleet) > 0, 'missing light')
        check(fleet.children.length === lit.length, 'unused or duplicate salvo layer')
        for (const { name, geometry: g, count, instanceMatrix } of lit) {
          if (name === 'Rocket bodies') {
            check(
              count === 80 && instanceMatrix.count === count && instanceMatrix.array.every(Number.isFinite),
              'round pool',
            )
            continue
          }
          if (name === 'Torpedo exhaust') {
            const trail = g.attributes.position.data
            check(g.drawRange.count === 80 * 36 * 6 && g.drawRange.count <= g.index.count, 'trail bounds')
            check(trail.array.every(Number.isFinite), 'bad motor path')
            continue
          }
          const a = g.attributes.origin.data
          check(
            a.count >= g.instanceCount && g.instanceCount > 0 && a.array.every(Number.isFinite),
            'bad draw bounds',
          )
        }
      }
      for (const [length, age, visible] of [
        [2, 0.1, false],
        [17, 0.15, true],
        [17, 0.6, false],
      ]) {
        guns.start(camera)
        guns.fire({ seq: 119, effect: 'prism' }, start, contact, length, 0x71b4ff, age, 0.028)
        guns.finish(13 + age)
        const optical = fleet.getObjectByName('Discharge channels')
        check(optical?.visible === age < 0.58, 'laser lifetime')
        if (optical.visible) {
          const g = optical.geometry
          const line = g.attributes.origin.data.array
          check(g.instanceCount === 1 && g.attributes.curve.getY(0) === 5, 'duplicate or deflected beam')
          check(new T.Vector3().fromArray(line).distanceTo(start) < 1e-5, 'detached laser')
          check(new T.Vector3().fromArray(line, 4).distanceTo(contact) < 1e-5, 'misplaced laser terminus')
        }
        const throat = fleet.getObjectByName('Prism vent')
        if (length === 2) check(!throat, 'small prism primed a capital vent')
        else check(throat?.visible === visible, 'wrong prism calibre')
        if (visible) {
          const geo = throat.geometry
          const c = geo.attributes.curve
          const up = new T.Vector3(c.getX(0), c.getY(0), c.getZ(0))
          const firing = contact.clone().sub(start)
          check(
            geo.instanceCount === 1 &&
              Math.abs(up.dot(firing)) < 0.00001 &&
              Math.abs(up.length() - 1) < 0.00001,
            'misaligned prism',
          )
          const data = geo.attributes.origin.data.array
          const extent = new T.Vector3().fromArray(data, 4).sub(start)
          check(extent.dot(firing) > 0 && extent.length() <= firing.length() * 0.49, 'overshot impact')
        }
      }
      guns.start(null)
      guns.finish(14)
      check(fleet.children.length === 7, 'unexpected idle layer after ceasefire')
      check(incidentLight(fleet) === 0 && fleet.children.every((c) => !c.visible), 'retained light')
      // Simultaneous losses at the same coordinates. A piece of material
      // must only linger with its own public wreck contact.
      const deck = new T.Scene(),
        canvas = document.createElement('canvas')
      const breakup = breakLight(deck, canvas)
      const hull = new T.BoxGeometry(10, 1.7, 1.22, 12, 4, 3)
      const n = hull.attributes.position.count
      hull.setAttribute('normal', new T.BufferAttribute(new Int8Array(3 * n).fill(91), 3, true))
      hull.setAttribute('color', new T.BufferAttribute(new Float32Array(3 * n).fill(0.39), 3))
      const actors = new Map()
      const t = performance.now() / 1000
      const state = { entities: [], scene: { sector: { id: 3, orbit: 2 } }, ruptures: [] }
      for (let seq = 1; seq <= 2; seq++) {
        const obj = new T.Group()
        obj.userData.solid = { userData: { outerPlate: () => ({ geometry: hull, scale: 1 }) } }
        const victim = 's' + seq,
          wreck = 'w' + seq
        actors.set(victim, { model: 2, obj, prior: { kind: 'pirate' } })
        state.entities.push({ id: wreck, kind: 'wreck' })
        state.ruptures.push({
          seq,
          victim,
          wreck,
          model: 2,
          motion: [0.01, 0, 0],
          duration: 3,
          type: 'ship',
          ignite: t,
          start: t,
          center: [0, 0, -8],
          focus: 2,
          size: 2,
        })
      }
      for (const hit of state.ruptures) hit.ignite += 0.24
      breakup.snapshot(state, actors, null, null, false)
      let releases = 0,
        coasting = 0
      const retire = (obj) => {
        deck.remove(obj)
        releases++
      }
      for (const actor of actors.values()) {
        deck.add(actor.obj)
        actor.obj.userData.solid.userData.coast = () => coasting++
        check(!breakup.coast({ ...actor }, t, retire), 'different contact took over the hull')
        check(breakup.coast(actor, t, retire), 'hull disappeared before impact')
      }
      breakup.draw(state, camera, t + 0.2, h, false)
      check(
        !shells().length &&
          !canvas.dataset.rupture &&
          !releases &&
          coasting === 2 &&
          [...actors.values()].every(({ obj }) => obj.parent === deck && obj.position.z === -8),
        'premature change to burning plates',
      )
      breakup.draw(state, camera, t + 0.4, h, false)
      check(releases === 2, 'intact hull overlaps the blast')
      function shells() {
        const list = []
        deck.traverseVisible((m) => {
          if (m.name === 'Parted hull') list.push(m.geometry)
        })
        return list
      }
      const [one, two] = shells()
      check(
        one !== two &&
          one?.attributes.section.count > hull.index.count &&
          one.attributes.wall.array.includes(255),
        'break planes',
      )
      let freed = 0
      for (const g of [one, two]) g.addEventListener('dispose', () => freed++)
      state.ruptures = []
      breakup.draw(state, camera, t + 4, h, false)
      check(shells().length === 2 && !canvas.dataset.rupture, 'cold remnants')
      state.entities.shift()
      breakup.draw(state, camera, t + 5, h, false)
      check(shells().length === 1 && shells()[0] === two && freed === 1, 'wrong salvage contact')
      state.scene.sector.orbit++
      breakup.draw(state, camera, t + 6, h, false)
      check(!shells().length && freed === 2, 'other orbit kept fragments')
      breakup.clear()
      check(freed === 2 && releases === 2, 'double release')
      // Leaving the grid between the receipt and the flash also
      // returns the held hull, even if no more frames are drawn.
      state.ruptures = [
        {
          victim: 's1',
          model: 2,
          type: 'ship',
          start: t + 7,
          ignite: t + 7.3,
          center: [0, 0, -9],
        },
      ]
      breakup.snapshot(state, actors, null, null, false)
      check(breakup.coast(actors.get('s1'), t + 7, retire), 'second approach')
      breakup.clear()
      breakup.clear()
      check(releases === 3, 'held hull leaked after grid change')
      return samples
    })
    assert.deepEqual(errors, [])
    console.log('PASS scene lights and occluded refraction', report)
  },
  { serverBinary: process.env.SW_SYSTEM_SERVER },
)
