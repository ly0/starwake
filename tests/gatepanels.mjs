// One renderer and one pool per pass. Switch repeatedly between moving
// and rigid hulls as one pilot would do while boarding different ships.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(async (pilot, errors) => {
  const { p } = await pilot(1300, 820)
  const checks = await p.evaluate(async () => {
    const T = await import('three')
    const { hull } = await import('/hulls.js')
    const { gateGlass } = await import('/gateglass.js')
    const { shoreLight } = await import('/shorelight.js')
    const { damagePass } = await import('/hulldamage.js')
    const { vesselScreen } = await import('/vesselscreen.js')
    const gpu = new T.WebGLRenderer({ antialias: false })
    gpu.setSize(448, 320)
    const canvas = gpu.domElement
    const world = new T.Scene()
    const ship = new T.Group()
    const lamp = new T.DirectionalLight(0xfff1e2, 2)
    lamp.position.set(2, 1, 3)
    world.add(ship, lamp)
    const cam = new T.PerspectiveCamera(46, 448 / 320, 0.003, 120)
    cam.position.set(2, 4, 10)
    cam.lookAt(ship.position)
    cam.updateMatrixWorld()
    const shelters = new Map([
      [1, { kind: 'station', obj: new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial()) }],
    ])
    shelters.get(1).obj.position.copy(cam.position).multiplyScalar(0.5)
    const s = {
      self: {
        hull: 35,
        maxHull: 100,
        shield: 0,
        maxShield: 100,
        tether: { active: true, repair: true, work: { frame: 1, plate: 1 } },
      },
      id: 'fixture',
      impacts: [],
      features: { gateVeil: true },
      scene: { sector: { id: 1, orbit: 0 }, tethers: { fixture: { repair: true } } },
    }
    const gate = gateGlass(canvas),
      shore = shoreLight(world, canvas),
      damage = damagePass(world, canvas),
      screen = vesselScreen(gpu)
    const actors = new Map()
    let samples = 0,
      results = []
    const lens = {
      draw(_scene, _camera, _source, pass) {
        if (!pass || ship.visible) throw Error('jump veil missing')
        gpu.clear()
        pass.draw(gpu, cam)
      },
    }
    const draw = gpu.render.bind(gpu)
    let poses, passes
    gpu.render = (scene, camera) => {
      scene.traverseVisible((m) => {
        if (!m.isMesh || !m.material?.isShaderMaterial || !m.morphTargetInfluences?.length) return
        const code = m.material.vertexShader
        const kind = code.includes('toKeel')
          ? 'veil'
          : code.includes('uniform mat4 deck')
            ? 'damage'
            : code.includes('uniform vec4 crop')
              ? 'mask'
              : code.includes('uniform vec3 at, along')
                ? 'repair'
                : ''
        if (!kind) return
        if (!code.includes('#include <morphtarget_vertex>')) throw Error('undeformed pass ' + kind)
        if (String(m.morphTargetInfluences) !== String(poses)) throw Error('proxy lost pose ' + kind)
        passes.add(kind)
        samples++
      })
      draw(scene, camera)
    }
    for (const id of [1, 186, 205, 193, 1, 203]) {
      const art = hull(id)
      await art.userData.detail
      if (art.userData.modelState !== 'ready') throw Error('model unavailable')
      ship.add(art)
      for (const open of [0, 0.6, 1]) {
        poses = []
        passes = new Set()
        art.traverseVisible((o) => {
          if (!o.morphTargetInfluences?.length) return
          const a = o.morphTargetInfluences
          a[a.length - 1] = open
          poses = a
        })
        if ((id === 1) !== !poses.length) throw Error('invalid assembly')
        screen.draw(cam, ship, 10, shelters, true, false)
        screen.hide()
        shore.draw(s, actors, ship, 4, 320, false, false)
        damage.draw(s, actors, ship, art, cam, 320, 4, lamp.position, '', false)
        gpu.render(world, cam)
        if (!canvas.dataset.plating) throw Error('missing damage layer')
        damage.clear()
        shore.clear()
        s.scene.reception = { fixture: true }
        gate.render(lens, world, cam, null, ship, art, s, 4, false)
        if (!ship.visible || !canvas.dataset.gateVeil) throw Error('unrestored veil')
        s.scene.reception = null
        gate.clear()
        if (poses.length && passes.size !== 4) throw Error(id + ' missing filters ' + [...passes])
        if (!poses.length && passes.size) throw Error('carried over weights')
        const gl = gpu.getContext()
        if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL')
        results.push([id, poses.length, open, passes.size])
      }
      ship.remove(art)
      art.userData.release?.()
    }
    gpu.dispose()
    return { samples, results }
  })
  assert.equal(checks.results.length, 18)
  assert.equal(checks.samples, 48)
  assert.deepEqual(errors, [])
  console.log(
    'PASS gate cloak, silhouette, exterior repair and hull damage on independent door strokes',
    checks.samples,
  )
})
