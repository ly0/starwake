import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { fromSeam } from './fieldseat.mjs'

const small = process.argv.includes('--small')
const flat = process.argv.includes('--flat')
const sent = []

// Read the final camera after all instrument and collision corrections.
// Compare actual commands with an independent unprojection at input time.
async function prepare(p) {
  p.on('websocket', (socket) =>
    socket.on('framesent', ({ payload }) => {
      if (typeof payload !== 'string') return
      const command = JSON.parse(payload)
      if (
        ['cruise', 'move', 'approach', 'stop', 'attack', 'lock', 'mine', 'scanPulse'].includes(command.op)
      )
        sent.push(command)
    }),
  )
  if (flat) return
  await p.addInitScript(() => {
    window.addEventListener(
      'dblclick',
      (e) => {
        window.steered = window.helmRay(e.clientX, e.clientY)
      },
      true,
    )
  })
  await p.route('**/orbit.js', async (route) => {
    const response = await route.fetch()
    const source = await response.text()
    const tag = '    const nose = place({}, ship.localToWorld'
    assert(source.includes(tag))
    const probe = `
    if (s.me) {
      const axis = cam.getWorldDirection(new T.Vector3())
      const bow = new T.Vector3(1,0,0).applyQuaternion(ship.quaternion)
      const p = cam.position.clone().add(axis).project(cam)
      window.helmRay = (x,y) => {
        const v = new T.Vector3(2*x/w-1,1-2*y/h,0).unproject(cam).sub(cam.position).normalize()
        return [v.x,-v.z,v.y]
      }
      window.helmEmpty = (x,y) => document.elementFromPoint(x,y) === canvas && !pick(x,y)
      const bridge=window.bridgeProbe
      if(seat){
        if(!bridge?.frames || bridge.rotation.angleTo(seat.head)>1e-6)
          throw Error('misaligned head')
        for(const i of [0,5,8,9]){
          if(Math.abs(bridge.projection[i]-cam.projectionMatrix.elements[i])>1e-8)
            throw Error('misaligned bridge')
        }
      }
      window.helmView = {
        enabled: !!seat, visible: ship.visible, angle: axis.angleTo(bow), fov: cam.fov,
        eye: ship.worldToLocal(cam.position.clone()).toArray(),
        error: Math.hypot((p.x+1)*.5*w-origin.x, (1-p.y)*.5*h-origin.y),
        action: m.action, frame: s.scene.frame
      }
    }
    `
    await route.fulfill({ response, body: source.replace(tag, probe + tag) })
  })
}

await game(
  async (pilot, errors) => {
    const { p, wait, snapshot } = await pilot(small ? 390 : 1536, small ? 844 : 900, 0)
    const button = p.locator('.viewtools [data-act=helmSeat]')
    const key = (k) => p.keyboard.press(k)
    const read = () => p.evaluate(() => helmView)
    const shot = (name) => snapshot('space-helm-' + (small ? 'phone-' : '') + name)
    const seated = async (on) => {
      await wait((on) => window.helmView?.enabled === on && helmView.visible !== on, on)
      assert.equal(await button.getAttribute('aria-pressed'), String(on))
      assert.match(await button.getAttribute('aria-label'), on ? /机外/ : /第一人称/)
    }
    await wait(() => messages.self.action === 'idle' && messages.brief.stats?.drive && messages.scene.owner)
    if (flat) {
      assert(!(await button.isVisible()))
      await key('0')
      assert.equal(await button.getAttribute('aria-pressed'), 'false')
      assert.deepEqual(sent, [])
      console.log('PASS tactical fallback has no first-person control')
      return
    }
    await p.evaluate(async () => {
      const T = await import('three')
      const bridge = (window.bridgeProbe = { frames: 0, paints: 0, speed: 0 })
      let first
      const render = T.Scene.prototype.onBeforeRender
      T.Scene.prototype.onBeforeRender = function (renderer, scene, cam, ...args) {
        if (this.name === 'Flight bridge') {
          if (first && this !== first) throw Error('bridge recreated')
          first = this
          const batches = this.children.filter((e) => e.isMesh)
          if (batches.length !== 3) throw Error('unexpected number of deck draws')
          const display = batches.find((e) => e.material.map)
          if (!display?.material.map.isCanvasTexture) throw Error('dark console')
          const { width, height } = display.material.map.image
          if (![1024, 2048].includes(width) || height * 8 !== 3 * width) throw Error('instrument atlas size')
          bridge.sheetWidth = width
          bridge.frames++
          bridge.rotation = cam.quaternion.clone()
          bridge.projection = cam.projectionMatrix.elements.slice()
          if (renderer.autoClear) throw Error('missing stars behind the windows')
        }
        return render.call(this, renderer, scene, cam, ...args)
      }
      const draw = CanvasRenderingContext2D.prototype.fillText
      CanvasRenderingContext2D.prototype.fillText = function (...args) {
        const [v, x, y] = args
        if ([1024, 2048].includes(this.canvas.width) && this.canvas.height * 8 === this.canvas.width * 3) {
          if (/NaN|Infinity|undefined/.test(v)) throw Error('invalid instrument')
          if (x === 512 && y === 139) {
            bridge.speed = Number(v)
            bridge.paints++
          }
          if (x === 512 && y === 56) bridge.heading = v
        }
        return draw.apply(this, args)
      }
    })
    await seated(false)
    if (small) {
      await p.setViewportSize({ width: 844, height: 390 })
      await button.tap()
      await seated(true)
      await wait(() => helmView.fov < 70 && helmView.error < 1e-5)
      await shot('landscape')
      await button.tap()
      await seated(false)
      await p.setViewportSize({ width: 390, height: 844 })
      await button.tap()
      await wait(() => helmView.fov > 85 && helmView.error < 1e-5)
    } else await key('0')
    await seated(true)
    const first = await read()
    assert(first.angle < 1e-6 && first.error < 1e-5)
    assert(first.eye[0] < 0 && first.eye[1] > 0 && Math.hypot(...first.eye) < 5)
    await wait(
      () => bridgeProbe.frames > 1 && bridgeProbe.paints > 0 && /^\d{3}°$/.test(bridgeProbe.heading),
    )
    assert.equal(await p.evaluate(() => bridgeProbe.sheetWidth), small ? 1024 : 2048)
    await shot('ahead')
    await key('h')
    await wait(() => document.body.classList.contains('cinema') && helmView.enabled)
    if (small) {
      const client = await p.context().newCDPSession(p)
      const touch = (type, points) =>
        client.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: points.map(([x, y], i) => ({ x, y, id: i + 1 })),
        })
      await touch('touchStart', [
        [146, 430],
        [244, 430],
      ])
      await touch('touchMove', [
        [101, 430],
        [289, 430],
      ])
      await touch('touchEnd', [])
      await touch('touchStart', [[130, 448]])
      await touch('touchMove', [[284, 488]])
      await touch('touchEnd', [])
      await client.detach()
    } else {
      await p.mouse.move(675, 400)
      await p.mouse.down()
      await p.mouse.move(812, 508, { steps: 8 })
      await p.mouse.up()
      await p.mouse.wheel(0, -310)
    }
    await wait((fov) => helmView.angle > 0.15 && helmView.fov < fov * 0.85, first.fov)
    const side = await read()
    assert(side.error < 1e-5)
    assert(first.eye.every((v, i) => Math.abs(v - side.eye[i]) < 1e-7))
    await shot('look')
    await key('Home')
    await wait((fov) => helmView.angle < 1e-6 && helmView.fov === fov, first.fov)
    assert.deepEqual(sent, [])
    if (!small) {
      const point = await p.evaluate(() => {
        for (const x of [940, 590, 655, 848])
          for (const y of [313, 571]) if (helmEmpty(x, y)) return { x, y }
      })
      assert(point)
      await p.mouse.dblclick(point.x, point.y)
      await wait(() => helmView.action === 'cruise' && messages.self.speed > 25)
      const axis = await p.evaluate(() => steered)
      assert.equal(sent.length, 1)
      assert.equal(sent[0].op, 'cruise')
      assert(axis.every((v, i) => Math.abs(v - sent[0]['xyz'[i]]) < 1e-6))
      await seated(true)
      assert((await read()).angle < 1e-6)
      await wait(() => bridgeProbe.speed > 25)
      await shot('cruise')
      await key('Space')
      await wait(() => helmView.action === 'idle')
      await seated(true)
    }
    await key('h')
    await key('Numpad0')
    await seated(false)
    await button.click()
    await seated(true)
    await key('r')
    await seated(false)
    await key('0')
    await seated(true)
    await key('t')
    await wait(() => document.body.classList.contains('tactical'))
    assert.equal(await button.getAttribute('aria-pressed'), 'false')
    await key('t')
    await seated(false)
    await key('0')
    await seated(true)
    await key('Shift+g')
    await wait(() => !document.getElementById('range-console').hidden)
    await seated(false)
    const counts = await p.evaluate(() => [bridgeProbe.frames, bridgeProbe.paints])
    await p.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
    assert.deepEqual(await p.evaluate(() => [bridgeProbe.frames, bridgeProbe.paints]), counts)
    assert.deepEqual(
      sent.map((c) => c.op),
      small ? [] : ['cruise', 'stop'],
    )
    assert.deepEqual(errors, [])
    console.log('PASS first-person space helm, mounted eye, steering, recovery and instrument handoff', {
      small,
      frames: counts[0],
      paints: counts[1],
      fov: first.fov,
      zoomed: side.fov,
      projection: Math.max(first.error, side.error),
    })
  },
  { states: [fromSeam(2.65, -8.2)], prepare, touch: small, gpu: !flat },
)
