// Real Chrome WebGL, deterministic packets and a controlled lens. Read the
// same depth buffer used for the image, including a foreground obstruction.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(
  async (pilot) => {
    const { p } = await pilot(1230, 800)
    const stats = await p.evaluate(async () => {
      const T = await import('three')
      const { ingest } = await import('./plasma.js')
      const { breakLight } = await import('./breaklight.js')
      const check = (condition, label) => {
        if (!condition) throw Error(label)
      }
      const width = 800,
        height = 540
      const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
      r.setSize(width, height)
      const gl = r.getContext(),
        scene = new T.Scene(),
        canvas = r.domElement
      const eye = new T.PerspectiveCamera(49, width / height, 0.001, 300)
      eye.position.set(0, 0.12, 2.2)
      eye.lookAt(0, 0, 0)
      eye.updateMatrixWorld()
      const view = breakLight(scene, canvas)
      const ship = new T.Group()
      ship.rotation.set(0.1, 0.31, -0.47, 'YZX')
      const old = { id: 'p', kind: 'player', class: 2, face: [100, 0], x: 0, y: 0 }
      const prev = new Map([
        ['p', old],
        ['npc', { id: 'npc', kind: 'raider', x: -1, y: 1, z: 2 }],
      ])
      let cues = []
      const s = {
        id: 'p',
        catalog: { hulls: [{}, {}, { length: 920 }] },
        me: old,
        self: { class: 2, helm: { motion: [150000, -120000, 80000] } },
        breakSound: (q) => cues.push(q),
      }
      const event = (seq, effect) => ({
        seq,
        effect,
        source: 'npc',
        victim: 'p',
        x: 0,
        y: 0,
        amount: effect === 'pulse' ? 79 : 0,
      })
      const death = { effects: [event(1, 'pulse'), event(2, 'shatter')] }
      ingest(s, { effects: [] }, true)
      ingest(s, { entities: [], effects: [] }, false, prev)
      check(!s.ruptures.length, 'despawn must not explode')
      ingest(s, death, false, prev)
      ingest(s, death, false, prev)
      check(s.ruptures.length === 1 && s.impacts.length === 2 && s.impacts[0].detached, 'replay')
      const b = s.ruptures[0]
      view.snapshot(s, new Map(), ship, 2)
      const rotation = ship.quaternion.clone()
      ship.position.set(3, 2, 3)
      ship.rotation.set(0, 1.24, 0)
      s.self.class = 214
      s.me = { ...old, class: 214, x: 3 }
      view.snapshot(s, new Map(), ship, 214)
      const image = new Uint8Array(width * height * 4)
      const frame = (age, low = false) => {
        view.draw(s, eye, b.ignite + age * b.duration, height, low)
        r.render(scene, eye)
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, image)
        check(!gl.getError(), 'WebGL error')
        let n = 0,
          hot = 0,
          red = 0,
          blue = 0
        for (let j = 0; j < image.length; j += 4) {
          const u = image[j],
            v = image[j + 2]
          if (u > 8 || v > 8) n++
          if (u > 180 || v > 180) hot++
          red += u
          blue += v
        }
        return { n, hot, red, blue, calls: r.info.render.calls }
      }
      check(!frame(-0.01).n && !cues.length, 'burst preceded final shot')
      const live = frame(0.075)
      check(live.calls === 3 && live.n > 1600 && live.red > live.blue && live.hot > 10, 'no heat')
      const body = scene.children.find((u) => u.visible)
      check(
        rotation.equals(body.quaternion) && canvas.dataset.rupture === 'ship',
        'pod recomputed rotation',
      )
      check(body.position.length() < 1e-7, 'blast separated from salvage')
      const momentum = body.children[0].material.uniforms.momentum.value
        .clone()
        .applyQuaternion(body.quaternion)
      check(
        momentum.distanceTo(new T.Vector3(0.15, 0.08, 0.12).multiplyScalar(b.duration / 0.92)) < 1e-7,
        'drift or axis',
      )
      const later = frame(0.28)
      check(later.n > 400 && later.red !== live.red, 'frozen plume')
      check(cues.length === 1 && cues[0].type === 'ship', 'double cue')
      const low = frame(0.075, true)
      check(low.calls === 1 && low.hot < live.hot && low.n > 0, 'motion preference')
      const wall = new T.Mesh(new T.PlaneGeometry(10, 10), new T.MeshBasicMaterial({ color: 0 }))
      wall.position.z = 1.28
      scene.add(wall)
      check(!frame(0.075).n, 'visible behind obstruction')
      scene.remove(wall)
      check(!frame(1.03).n && !canvas.dataset.rupture, 'lifespan')
      b.type = 'node'
      const before = frame(-0.01)
      check(
        before.n > 0 && before.calls === 1 && !canvas.dataset.rupture,
        'relay disappeared before hit',
      )
      const ice = frame(0.075)
      check(ice.blue > ice.red && ice.calls === 4, 'node discharge')
      check(frame(0.66).calls === 3, 'node fragments leaked')
      b.type = 'scrap'
      check(frame(0.1).calls === 2, 'second reactor from wreck')
      b.type = 'light'
      b.size = 0.01
      const far = frame(0.075)
      check(far.calls === 1 && far.n > 0, 'distant speck')
      const single = s.ruptures
      const barrage = Array.from({ length: 12 }, (_, i) => ({
        ...b,
        seq: 4 + i,
        size: 0.116,
        type: 'ship',
        heard: false,
        center: [((i % 4) - 1.5) * 0.35, (Math.floor(i / 4) - 1) * 0.36, 0],
      }))
      s.ruptures = barrage
      const skirmish = frame(0.034)
      check(skirmish.n > 0 && skirmish.calls === 30 && cues.length === 2, 'excess shadows or sound')
      frame(0.045)
      check(cues.length === 2, 'repeated sound')
      s.ruptures = single
      check(frame(0.035).calls === 1, 'pool not reused')
      view.clear()
      check(!canvas.dataset.rupture && !scene.children.some((n) => n.visible), 'field hidden')
      ingest(s, death, true)
      check(!s.ruptures.length && !frame(0.12).n && !canvas.dataset.rupture, 'jump replayed kill')
      wall.geometry.dispose()
      wall.material.dispose()
      r.dispose()
      const { synth } = await import('./score.js')
      async function sound(type, pan, count = 1) {
        const rate = 32000
        const ctx = new OfflineAudioContext(2, Math.round(rate * 2.36), rate)
        const engine = synth(ctx, false)
        engine.master.gain.value = 0.87
        for (let n = 0; n < count; n++) engine.cue('rupture', { type, size: 2, level: 1, pan })
        const buffer = await ctx.startRendering()
        const energy = [0, 0]
        let peak = 0,
          tail = 0
        for (let ch = 0; ch < 2; ch++) {
          const a = buffer.getChannelData(ch)
          for (let i = 0; i < a.length; i++) {
            energy[ch] += a[i] ** 2
            if (i > rate * 0.8) tail += a[i] ** 2
            peak = Math.max(peak, Math.abs(a[i]))
          }
        }
        check(peak > 0.002 && peak < 0.91, 'headroom')
        return { energy, peak, tail }
      }
      const left = await sound('ship', -0.71)
      const right = await sound('node', 0.71)
      const scrap = await sound('scrap', 0.71)
      const many = await sound('ship', -0.71, 12)
      check(left.energy[0] > left.energy[1] && right.energy[0] < right.energy[1], 'event pan')
      check(left.tail > scrap.tail * 2 && Math.abs(left.peak - many.peak) < 0.001, 'tail or pileup')
      return { live, later, low, ice, far, skirmish, left, right, scrap }
    })
    assert(stats.ice.n > stats.far.n)
    console.log('PASS Chrome hull frame, receipt, depth, motion, audio, pod hand-off', stats)
  },
  { serverBinary: process.env.SW_SYSTEM_SERVER },
)
