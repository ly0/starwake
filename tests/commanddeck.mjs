// Exercise the live instrument atlas, picking, optical centre, lighting
// and release path across the six interiors. The scene is isolated from
// any save or player controls.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { commandTier, watchPlan } from '../web/galleryframe.js'
const sizes = [
  0.028, 0.164, 0.319, 0.32, 0.388, 0.679, 0.68, 0.694, 2.499, 2.5, 3.47, 6.499, 6.5, 8.37, 9.999, 10, 17.46,
]
assert.deepEqual(sizes.map(commandTier), [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5])
let desks = 0
for (const [i, depth] of [0, 11, 18, 24, 33, 45].entries()) {
  if (!i) continue
  const plan = watchPlan(i)
  assert.equal(plan.depth, depth)
  const occupied = plan.stations.filter((p) => p.kind === 'operator' || p.kind === 'officer')
  assert(occupied.length > desks)
  desks = occupied.length
  assert(plan.blocks.every((p) => p.placement.elements.every(Number.isFinite)))
}

await game(
  async (pilot, errors) => {
    const { p } = await pilot(1512, 936)
    const report = await p.evaluate(async () => {
      const T = await import('three')
      const { bridgeGlass } = await import('./bridgeglass.js')
      const { helmCamera } = await import('./spacehelm.js')
      const { gasField } = await import('./astralfog.js')
      const { flashBank } = await import('./battlelight.js')
      const renderer = new T.WebGLRenderer({ antialias: true, stencil: true })
      const gl = renderer.getContext()
      const check = (v, m) => {
        if (!v) throw Error(m)
      }
      const source = new T.Scene(),
        sun = new T.DirectionalLight(0xffdc99, 1.4)
      sun.position.set(0.16, 0.17, -0.974)
      const bank = flashBank(source)
      const cam = new T.PerspectiveCamera()
      const hull = new T.Group(),
        target = new T.Mesh()
      target.position.set(22, 1, -9)
      const actors = new Map([['contact', { obj: target }]])
      const state = {
        id: 'self',
        selected: 'contact',
        self: {
          speed: 0,
          maxSpeed: 320,
          hull: 187,
          maxHull: 220,
          shield: 10,
          maxShield: 20,
          energy: 100,
          action: 'idle',
          cargo: 0,
        },
        entities: [
          { id: 'self', distance: 0 },
          { id: 'contact', distance: 27 },
          { id: 'stale', distance: 4 },
        ],
      }
      const layouts = []
      let t = 0
      // Swap before the crew or the baked light have arrived.
      const retired = bridgeGlass(5, gasField())
      const building = retired.prepare(renderer)
      retired.dispose()
      await building
      for (const variant of [0, 1, 2, 3, 4, 5, -1, -2, -3, -4, -5]) {
        const tier = Math.abs(variant)
        const saver = variant < 0
        state.saver = saver
        const bridge = bridgeGlass(tier, gasField())
        const pilot = helmCamera(0, tier)
        const loading = bridge.prepare(renderer, saver)
        check(loading === bridge.prepare(renderer), 'duplicate preparation')
        await loading
        let room, lens
        const draw = renderer.render
        renderer.render = function (scene, camera) {
          room = scene
          lens = camera
          return draw.call(renderer, scene, camera)
        }
        let samples = 0
        for (const [w, h, edge, bottom] of [
          [1600, 900],
          [844, 390, 400, 272],
          [390, 844],
        ]) {
          renderer.setSize(w, h)
          pilot.room = bottom ? { edge, bottom, top: 51 } : undefined
          const frame = () => {
            t += 0.1
            pilot.apply(cam, hull, 0.16, w, h, 0)
            cam.updateMatrixWorld()
            bank.start(cam)
            bank.lamp(new T.Vector3(2, 1, 0), null, 0xff8e13, 4, 1)
            bank.finish(t, 1)
            bridge.collect(source, cam, pilot.head)
            renderer.clear()
            bridge.draw(renderer, cam, pilot, state, hull, actors, t, sun)
            check(gl.getError() === gl.NO_ERROR, 'deck GL error')
            check(!!room.getObjectByName('Bridge castings'), 'missing metal')
            check(
              [0, 5, 8, 9].every(
                (i) => Math.abs(lens.projectionMatrix.elements[i] - cam.projectionMatrix.elements[i]) < 1e-10,
              ),
              'separate projection',
            )
            check(!!room.getObjectByName('Watch contacts') === !!tier, 'plot tier')
            if (tier) {
              check(
                room.getObjectByName('Watch contacts').geometry.drawRange.count === 1,
                'unobserved contact',
              )
              check(
                room.getObjectByName('Watch operator').material.uniforms.lit.value,
                'baked deck not ready',
              )
            }
          }
          pilot.home()
          frame()
          const display = room.children.find((m) => m.material?.map?.isCanvasTexture)
          const pos = display.geometry.attributes.position
          for (let i = 0; i < pos.count; i += 6) {
            const x = new T.Vector3().fromBufferAttribute(pos, i)
            const y = new T.Vector3().fromBufferAttribute(pos, i + 1)
            const z = new T.Vector3().fromBufferAttribute(pos, i + 2)
            if (Math.max(x.distanceTo(y), x.distanceTo(z)) < 0.09) continue
            x.add(y)
              .add(z)
              .multiplyScalar(1 / 3)
              .applyMatrix4(display.matrixWorld)
              .project(lens)
            check(Math.abs(x.x) < 1 && Math.abs(x.y) < 1, 'off screen ' + [tier, w, i, x.x, x.y])
            const panel = bridge.hit(pilot, x.x, x.y, false)?.panel
            check(panel, 'unreachable instrument ' + [tier, w, i])
            pilot.inspect(panel)
            frame()
            check(
              bridge.hit(pilot, 0, 1 - (2 * pilot.y) / h, false)?.panel === panel,
              'off-centre zoom ' + [tier, w, i],
            )
            pilot.home()
            frame()
            samples++
          }
        }
        check(samples === 9, 'main instruments ' + samples)
        // Exercise both previously hidden shaders, including gas depth,
        // reserve power and the same camera transform used for picking.
        const fault = room.getObjectByName('Damage control')
        const arcs = room.getObjectByName('Arc showers')
        const flames = room.getObjectByName('Burning conduits')
        check(fault && !arcs.visible && !flames.visible, 'damage before contact')
        pilot.room = undefined
        renderer.setSize(1032, 586)
        const normal = { ...state.self }
        state.impacts = []
        function receive(health, parts, quiet = false, dt = 0.21) {
          t += dt
          Object.assign(state.self, health)
          if (parts)
            state.impacts.push({
              victim: 'self',
              source: 'contact',
              effect: 'pulse',
              parts,
              start: t,
              seq: state.impacts.length + 1,
            })
          pilot.receive(state, null, actors, hull, t, quiet)
          pilot.apply(cam, hull, 0, 1032, 586, 0)
          cam.updateMatrixWorld()
          renderer.clear()
          bridge.draw(renderer, cam, pilot, state, hull, actors, t, sun)
          check(gl.getError() === gl.NO_ERROR, 'damage shader')
          check(lens.quaternion.angleTo(pilot.head) < 1e-6, 'cabin drift')
          return pilot.shock.stage
        }
        check(receive(normal) === 0, 'unexpected warning')
        check(receive({ shield: 0, hull: 164 }, [10, 23, 0]) === 1, 'armor missing')
        check(arcs.visible && !flames.visible && pilot.shock.pitch !== 0, 'armor arc and recoil')
        check(receive({ hull: 48, breach: 40 }, [0, 76, 40]) === 2, 'structure missing')
        check(arcs.visible && flames.visible, 'burning bay')
        const ember = room.getObjectByName('Hot air scatter')
        const cover = room.getObjectByName('Split switch housings')
        const thermal = flames.material.uniforms
        const field = thermal.burningGas.value
        check(ember.visible && cover.visible, 'unlit switch')
        if (gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) >= 288 && globalThis.DecompressionStream) {
          check(field?.isData3DTexture && thermal.fieldReady.value, 'cold fire atlas')
        }
        const resolved = gl.getContextAttributes().stencil && gl.getParameter(gl.DEPTH_BITS) === 24
        if (resolved) {
          check(
            thermal.frontDepth.value?.isDepthTexture && thermal.underFire.value?.isTexture,
            'missing depth resolve',
          )
          check(thermal.stepUV.value.x === 1 / 1032 && thermal.stepUV.value.y === 1 / 586, 'bad fire extent')
        }
        receive({}, null, false, 0.14)
        const running = flames.geometry.attributes.flow
        check(running.getY(0) > 0 !== running.getY(1) > 0, 'simultaneous ignition')
        if (tier) check(!room.getObjectByName('Watch contacts').visible, 'powered repeater')
        // The live emergency instruments can still be picked through a
        // shower, and the resting reduced-motion view has no impulse.
        const screen = room.children.find((m) => m.material?.map?.isCanvasTexture)
        const target = new T.Vector3().fromBufferAttribute(screen.geometry.attributes.position, 0)
        target.lerp(new T.Vector3().fromBufferAttribute(screen.geometry.attributes.position, 2), 0.5)
        target.applyMatrix4(screen.matrixWorld).project(lens)
        check(bridge.hit(pilot, target.x, target.y, false)?.panel, 'blocked primary')
        receive({}, null, true)
        check(!arcs.visible && flames.visible && !pilot.shock.pitch, 'quiet damage')
        const cold = running.array.slice()
        receive({}, null, true)
        check(
          cold.every((value, i) => value === running.array[i]),
          'gas moving under reduced motion',
        )
        check(receive({ ...normal, breach: 0 }) === 0, 'failed restart')
        check(!arcs.visible && !flames.visible, 'fire after restoration')
        check(
          !ember.visible && !cover.visible && !thermal.frontDepth.value && !thermal.underFire.value,
          'fault leaked after repair',
        )
        if (tier) check(room.getObjectByName('Watch contacts').visible, 'repeater remained down')
        state.impacts = []
        const meshes = room.children.filter((m) => m.isMesh)
        check(!tier ? meshes.length === 3 : meshes.length > 8, 'room count')
        const uniforms = room.getObjectByName('Watch operator')?.material.uniforms
        const glints = uniforms?.diffuseSky.value
        const released = [
          arcs.geometry,
          arcs.material,
          flames.geometry,
          flames.material,
          cover.geometry,
          cover.material,
          ember.geometry,
          ember.material,
        ]
        if (field) released.push(field)
        if (uniforms) {
          const { poses, finishAtlas, markings, workMap, shadowsOn } = uniforms
          check(
            finishAtlas.value.image.depth === 6 && finishAtlas.value.image.width === 256,
            'missing finishes',
          )
          check(markings.value.image.width === 512, 'missing equipment paint')
          check(poses.value.image.width === 38, 'joint stride')
          const heads = meshes
            .filter((m) => /^Watch (comms|headset)/.test(m.name))
            .reduce((n, m) => n + m.count, 0)
          check(heads === poses.value.image.height, 'shared crew palette')
          if (tier === 5) check(heads === 94, 'flagship complement')
          check(
            shadowsOn.value === (!saver && renderer.capabilities.maxTextureSize >= 1536),
            'crew shadow quality',
          )
          check(room.getObjectByName('Watch dust').visible !== saver, 'saver beam visibility')
          const index = room.getObjectByName('Watch operator').geometry
          check(index.drawRange.count < index.index.count === saver, 'saver triangle count')
          check(renderer.getRenderTarget() === null && renderer.autoClear, 'shadow state leaked')
          released.push(poses.value, finishAtlas.value, markings.value)
          // The colour texture and depth attachment are owned by the target.
          if (workMap.value) released.push(workMap.value.renderTarget)
        }
        if (tier) {
          const small =
            saver || renderer.capabilities.maxTextureSize < 6144 || matchMedia('(pointer: coarse)').matches
          check(glints.image.width === (small ? 2048 : 6144), 'wrong bounce resolution')
          check(glints.source.dataReady && glints.mipmapsAutoUpdate, 'lightmap not fully resident')
          check(gl.getError() === gl.NO_ERROR, 'WebGL error during bridge projection')
          check(glints.image.height * 2 === glints.image.width, 'wrong projection')
        }
        let clean = 0
        glints?.addEventListener('dispose', () => clean++)
        const cleared = new Set()
        for (const resource of released) resource.addEventListener('dispose', () => cleared.add(resource))
        const calls = renderer.info.render.calls
        bridge.dispose()
        bridge.dispose()
        check(clean === Number(tier > 0) && !room.children.length, 'leaked bridge')
        check(cleared.size === released.length, 'leaked crew resource')
        if (uniforms) check(!renderer.properties.has(uniforms.poses.value), 'pose texture remained resident')
        layouts.push({
          saver,
          tier,
          samples,
          calls,
          crew: meshes.length,
          textures: renderer.info.memory.textures,
          geometries: renderer.info.memory.geometries,
        })
        renderer.render = draw
      }
      renderer.dispose()
      return layouts
    })
    assert.deepEqual(errors, [])
    console.log(
      'PASS six bridge interiors, contact plot, panel zoom, three viewport shapes, warmup and disposal',
      report,
    )
  },
  { serverBinary: process.env.SW_SYSTEM_SERVER },
)
