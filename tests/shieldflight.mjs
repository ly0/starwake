// The flight shaders, mesh pool and depth buffer run on Chrome itself.
// Read back the transparent field alone, separate from the art and HUD.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(
  async (pilot) => {
    const { p } = await pilot(1280, 850)
    const readings = await p.evaluate(async () => {
      const T = await import('three')
      const { pulses, ingest } = await import('./plasma.js')
      const { contactDelay } = await import('./salvolight.js')
      const check = (condition, label) => {
        if (!condition) throw Error(label)
      }
      const w = 704,
        h = 440
      const renderer = new T.WebGLRenderer()
      renderer.setSize(w, h, false)
      const gl = renderer.getContext()
      const scene = new T.Scene(),
        ship = new T.Group(),
        peer = new T.Group(),
        other = new T.Group()
      const eye = new T.OrthographicCamera(-0.8, 0.8, 0.5, -0.5, 0.1, 8)
      eye.position.z = 3
      const draw = pulses(scene, null, renderer.domElement)
      const units = new Map([
        ['ship', { model: 8, obj: peer }],
        ['support', { model: 14, obj: other }],
      ])
      ship.scale.setScalar(0.1)
      peer.position.set(2, 0, 0)
      other.position.set(-2, 0, 0)
      const state = { id: 'pilot', self: { class: 0 }, entities: [{ id: 'pilot' }], impacts: [] }
      let seq = 0
      const event = (effect, parts = [8, 0, 0], src = 'ship', dst = 'pilot') => ({
        seq: ++seq,
        source: src,
        victim: dst,
        start: 0,
        amount: parts.reduce((a, b) => a + b, 0),
        x: 0,
        y: 0,
        effect,
        parts: parts.length ? parts : undefined,
      })
      const shown = (key) => scene.children.filter((n) => n.visible && n.name === key)
      const shells = () => shown('Deflection front')
      const paths = () => shown('Fire path')
      const sparks = () => shown('Ion flare')
      const frame = (t, events = state.impacts) => {
        state.impacts = events
        draw(state, units, ship, t)
        renderer.render(scene, eye)
        check(gl.getError() === 0, 'render error')
      }
      const pixels = (keep) => {
        for (const n of scene.children) n.visible = keep.includes(n)
        renderer.render(scene, eye)
        const data = new Uint8Array(w * h * 4)
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data)
        let left = 0,
          right = 0,
          bright = 0,
          sum = 0,
          min = w,
          weighted = 0
        for (let i = 0; i < data.length; i += 4) {
          const a = data[i] + data[i + 1] + data[i + 2]
          if (a > 12) {
            if ((i / 4) % w < w / 2) left++
            else right++
          }
          if (a > 285) {
            bright++
            min = Math.min(min, (i / 4) % w)
          }
          weighted += a * ((i / 4) % w)
          sum += a
        }
        return { left, right, bright, sum, min, centre: weighted / sum }
      }

      // A recorded pulse arriving along the bow. No predicted strike.
      const e = event('pulse')
      frame(0.134, [e])
      check(paths().length === 1 && !shells().length, 'early hit')
      frame(0.255)
      const ray = paths()[0],
        shell = shells()[0]
      const impact = shell.material.uniforms.spot.value.clone()
      const glued = () => {
        const end = ray.material.uniforms.b.value
        const fixed = shell.material.uniforms.spot.value
        check(impact.equals(fixed), 'contact moved over the hull')
        check(
          end.distanceTo(fixed.clone().applyQuaternion(ship.quaternion).add(ship.position)) < 1e-7,
          'endpoint',
        )
        check(
          shell.quaternion.equals(ship.quaternion) && shell.position.equals(ship.position),
          'posture',
        )
      }
      glued()
      const first = pixels([shell])
      frame(0.43)
      const wave = pixels(shells())
      check(
        !first.left && first.right > 800 && first.bright > 8,
        'no local flash ' + JSON.stringify(first),
      )
      check(
        !wave.left && wave.min + 9 < first.min && wave.sum !== first.sum,
        'wave did not travel ' + JSON.stringify({ first, wave }),
      )
      state.saver = true
      frame(0.43)
      const low = pixels(shells())
      check(low.sum < wave.sum * 0.82 && low.right > 0, 'reduced intensity')
      state.saver = false
      peer.position.set(0, 3, 1)
      ship.rotation.set(0.3, 0.7, Math.PI, 'YZX')
      ship.position.set(0.1, -0.12, 0.2)
      frame(0.45)
      glued()
      check(pixels(shells()).left > 50, 'bow rotated to port side of screen')
      ship.position.setScalar(0)
      ship.quaternion.identity()
      peer.position.set(2, 0, 0)
      frame(0.91)
      check(!scene.children.some((n) => n.visible), 'expired mesh')

      // Trace the three different firing envelopes, including the transit
      // before contact and afterglow. A fired missile has its own track.
      for (const [kind, mode] of [
        ['pulse', 0],
        ['prism', 3],
        ['shard', 4],
        ['null', 5],
      ]) {
        const a = event(kind),
          delay = contactDelay(kind)
        frame(delay * 0.55, [a])
        const u = paths()[0].material.uniforms
        check(u.type.value === mode && u.transit.value === delay && !shells().length, kind + ' advance')
        frame(delay + 0.007)
        check(
          shells().length === 1 && sparks().some((n) => n.position.equals(u.b.value)),
          kind + ' contact',
        )
      }
      frame(0.16, [event('miss', [])])
      const path = paths()[0].material.uniforms
      const segment = new T.Line3(path.a.value, path.b.value)
      check(
        segment.closestPointToPoint(ship.position, true, new T.Vector3()).length() > 0.57 &&
          path.b.value.x < 0 &&
          !shells().length &&
          !sparks().length,
        'false miss',
      )
      for (const kind of ['echo', 'null']) {
        frame(0.32, [event(kind, [])])
        check(!shells().length && !sparks().length && paths().length, kind + ' implied damage')
      }
      for (const kind of ['immune', 'limit']) {
        frame(0.3, [event(kind, [])])
        check(shells().length && !sparks().length, kind + ' penetrated protection')
      }
      frame(0.27, [event('prism', [0, 5, 3])])
      check(!shells().length && sparks().length, 'armour spark')
      frame(0.28, [event('pulse', [4, 2, 0])])
      check(shells().length === 1 && paths().length === 2 && sparks().length === 2, 'shield pierced')
      frame(0.12, [event('link', [0, 10, 0])])
      check(!shells().length && renderer.domElement.dataset.service === 'armor/surface', 'plate repair')
      frame(0.12, [event('link', [4, 0, 0])])
      check(
        shells().length === 1 && renderer.domElement.dataset.service === 'shield/surface',
        'shield transfer',
      )

      state.received = 0
      const signal = { seq: 30, ship: 'ship', mark: 'pilot', from: [2, 0, 0], start: 1, end: 8 }
      state.scene = { signals: [signal], frame: 3 }
      state.self.shield = 30
      frame(0, [])
      check(paths().length === 1 && !shells().length, 'missile flight')
      const far = sparks()[0].position.clone()
      state.scene.frame = 7
      frame(0.2)
      const last = sparks()[0].position.clone()
      check(last.distanceTo(impact) < 1e-7 && far.distanceTo(last) > 0.3, 'missile not at shield')
      state.scene.signals = []
      frame(0, [event('tide')])
      check(
        !paths().length && shells().length && sparks()[0].position.equals(impact),
        'missile explosion',
      )

      // A full broadcast interval of other people's fire and barriers
      // must not displace the pilot's most recent hit or reorder the log.
      state.entities.push(...Array.from({ length: 23 }, () => ({ id: 'support', barrier: true })))
      const many = [
        event('pulse'),
        ...Array.from({ length: 95 }, () => event('pulse', [1, 0, 0], 'support', 'ship')),
      ]
      const order = many.map((b) => b.seq).join()
      frame(0.27, many)
      check(shells().length === 18 && paths().length === 28 && sparks().length === 32, 'pool limit')
      check(
        shells()[0].position.equals(ship.position) &&
          paths()[0].material.uniforms.b.value.equals(impact),
        'lost pilot',
      )
      check(state.impacts.map((b) => b.seq).join() === order, 'mutated history')
      state.entities.length = 1
      frame(1)
      check(!scene.children.some((n) => n.visible), 'leaked batch')
      const report = { effects: [event('shard'), event('shatter', [])] }
      ingest(state, report, true)
      ingest(state, report, false)
      frame(state.impacts[0].start + 0.25)
      check(
        !shells().length && state.impacts.length === 2 && state.impacts[0].detached,
        'pod inherited shield',
      )
      renderer.dispose()
      return { first, wave, low }
    })
    assert(readings.wave.min < readings.first.min)
    console.log('PASS Chrome local strike, turning, weapons, repairs, barrage and pod', readings)
  },
  { serverBinary: process.env.SW_SYSTEM_SERVER },
)
