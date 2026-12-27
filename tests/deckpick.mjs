import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { fromSeam } from './fieldseat.mjs'
import { radarContact } from '../web/bridgedials.js'

const contacts = [
  { id: 'one', x: 818, y: 110 },
  { id: 'two', x: 822, y: 117 },
]
assert.equal(radarContact(contacts, 822, 114, false), 'two')
assert.equal(radarContact(contacts, 818, 111, true), 'one')
assert.equal(radarContact(contacts, 842, 117, false), undefined)
assert.equal(radarContact(contacts, 842, 117, true), 'two')
assert.equal(radarContact(contacts, 790, 112, true), undefined)
assert.equal(radarContact([], 852, 112, true), undefined)

const small = process.argv.includes('--small')
const commands = []
async function prepare(p) {
  p.on('websocket', (socket) =>
    socket.on('framesent', ({ payload }) => {
      if (typeof payload !== 'string') return
      const { op } = JSON.parse(payload)
      if (
        [
          'cruise',
          'move',
          'approach',
          'stop',
          'attack',
          'lock',
          'mine',
          'scanPulse',
          'orbit',
          'keepRange',
        ].includes(op)
      )
        commands.push(op)
    }),
  )
  await p.route('**/orbit.js', async (route) => {
    const response = await route.fetch()
    const source = await response.text()
    const next = '    const nose = place({}, ship.localToWorld'
    assert(source.includes(next))
    const monitor = `
    if (seat) {
      window.bridgeState = {
        phase:s.self.action, power:seat.power,
        angle:seat.head.angleTo(new T.Quaternion()), selected:s.selected,
        bearing:ship.rotation.y, origin:ship.position.clone(),
        contacts:s.entities.filter(e=>e.id!==s.id && e.distance<=80 && actors.get(e.id)?.obj.visible)
          .map(e=>({id:e.id,km:e.distance,point:actors.get(e.id).obj.position.clone()})),
      }
    }
    `
    await route.fulfill({ response, body: source.replace(next, monitor + next) })
  })
}

// Read the actual projected monitor quads, independently of the game's
// ray caster. The instrument plane is oblique and moves as the head turns.
async function project() {
  const T = await import('three')
  const before = T.Scene.prototype.onBeforeRender
  const fill = CanvasRenderingContext2D.prototype.fillText
  CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...args) {
    if (
      this.canvas.width === 1024 &&
      this.canvas.height === 384 &&
      (x === 900 || x === 961) &&
      y === 238
    )
      window.readout = text
    if (this.canvas.width === 1024 && this.canvas.height === 384 && x === 842 && y === 238)
      window.identity = text
    return fill.call(this, text, x, y, ...args)
  }
  T.Scene.prototype.onBeforeRender = function (renderer, scene, cam, ...args) {
    if (scene.name === 'Flight bridge') {
      const screen = scene.children.find((o) => o.material?.map?.isCanvasTexture)
      const { position: pos, uv } = screen.geometry.attributes
      const at = (k) => new T.Vector3().fromBufferAttribute(pos, k)
      window.plate = (u, v) => {
        for (let k = 0; k < pos.count; k += 6) {
          const x = (u / 1024 - uv.getX(k)) / (uv.getX(k + 2) - uv.getX(k))
          const y = (1 - v / 384 - uv.getY(k)) / (uv.getY(k + 2) - uv.getY(k))
          if (x < 0 || x > 1 || y < 0 || y > 1) continue
          const a = at(k)
          const point = a
            .clone()
            .addScaledVector(at(k + 5).sub(a), x)
            .addScaledVector(at(k + 1).sub(a), y)
          point.applyMatrix4(screen.matrixWorld).project(cam)
          return [
            Math.round(((point.x + 1) * innerWidth) / 2),
            Math.round(((1 - point.y) * innerHeight) / 2),
          ]
        }
        throw Error('No screen at this atlas position')
      }
      window.post = () => {
        const test = new T.Raycaster()
        const panels = scene.children.filter((o) => o.isMesh)
        for (let y = Math.round(innerHeight * 0.88); y > innerHeight * 0.15; y -= 11) {
          for (let x = Math.round(innerWidth * 0.43); x > innerWidth * 0.28; x -= 9) {
            test.setFromCamera({ x: (2 * x) / innerWidth - 1, y: 1 - (2 * y) / innerHeight }, cam)
            const hit = test.intersectObjects(panels, false)[0]
            if (hit && hit.object !== screen && document.elementFromPoint(x, y)?.tagName === 'CANVAS')
              return [x, y]
          }
        }
      }
    }
    return before.call(this, renderer, scene, cam, ...args)
  }
}

function visibleMark() {
  const { origin, bearing, contacts, selected } = window.bridgeState
  const marks = contacts.map(({ id, point, km }) => {
    const theta = Math.atan2(point.x - origin.x, origin.z - point.z) + bearing - Math.PI / 2
    const r = (94 * Math.log1p(km)) / Math.log(81)
    const atlasWidth = (242 / 203) * (164 / 256)
    return { id, km, x: 900 + atlasWidth * r * Math.sin(theta), y: 119 - r * Math.cos(theta) }
  })
  for (const m of marks) {
    if (
      m.id === selected ||
      m.km < 2 ||
      marks.some((p) => p !== m && Math.hypot(p.x - m.x, p.y - m.y) < 22)
    )
      continue
    const [x, y] = window.plate(m.x, m.y)
    if (document.elementFromPoint(x, y)?.tagName === 'CANVAS') return { x, y, id: m.id, km: m.km }
  }
}

await game(
  async (pilot, errors) => {
    const { p, wait, snapshot } = await pilot(small ? 390 : 1536, small ? 844 : 900, 0)
    const key = (k) => p.keyboard.press(k)
    const plate = (u, v) => p.evaluate(([u, v]) => window.plate(u, v), [u, v])
    const point = async (x, y) => {
      assert(
        await p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName === 'CANVAS', [x, y]),
        [x, y].join(','),
      )
      if (small) await p.touchscreen.tap(x, y)
      else await p.mouse.click(x, y)
    }
    const home = async () => {
      await key('Home')
      await wait(() => bridgeState.angle < 1e-6 && bridgeState.power === 1)
    }
    const stable = async () => {
      await p.waitForTimeout(240)
      assert.equal(await p.evaluate(() => bridgeState.phase), 'idle')
      assert.deepEqual(commands, [])
    }
    await wait(
      () => messages.self.action === 'idle' && messages.brief.stats?.drive && messages.scene.owner,
    )
    await p.evaluate(project)
    await key('0')
    await wait(() => window.plate && window.bridgeState && window.readout)
    if (small) {
      // Sample the real, projected atlas with the full flight interface on.
      // Pure geometry cannot see a DOM button intercepting a pilot's tap.
      const clear = async (face) => {
        const blocked = await p.evaluate((i) => {
          const [left, right] = [[3,243],[261,763],[781,1021]][i]
          let hits = 0
          for (let u = 0; u <= 10; u++) for (let v = 0; v <= 10; v++) {
            const [x,y] = plate(left + (right-left)*u/10, 2 + 248*v/10)
            if (document.elementFromPoint(x,y)?.tagName !== 'CANVAS') hits++
          }
          return hits
        },face)
        assert.equal(blocked,0,JSON.stringify([p.viewportSize(),face,blocked]))
      }
      const focus = [[124,120], [512,126], [797,22]]
      const dimensions = [[390,844],[844,390],[1512,944],[1280,720],[1024,576],[667,375],[568,320]]
      for (const [width,height] of dimensions) {
        await p.setViewportSize({width,height})
        await stable()
        for (const face of [2,1,0]) {
          if (height <= 620) await clear(face)
          await point(...(await plate(...focus[face])))
          await wait(() => bridgeState.power > 1)
          await stable()
          await clear(face)
          await snapshot('panel-' + width + '-' + face)
          await home()
          await p.waitForTimeout(140)
        }
      }
      await p.setViewportSize({width:390,height:844})
      await stable()
    }
    await key('h')
    await wait(() => document.body.classList.contains('cinema'))
    const initial = await p.evaluate(() => bridgeState.bearing)
    const speed = await plate(512, 126)
    await p.mouse.dblclick(...speed)
    await stable()
    await wait(() => bridgeState.angle > 0.18 && bridgeState.power > 1.5)
    await home()
    const metal = await p.evaluate(() => window.post())
    assert(metal)
    await p.mouse.dblclick(...metal)
    await stable()
    await wait(() => bridgeState.angle < 1e-6)
    await p.keyboard.down('Shift')
    try {
      await p.mouse.dblclick(...speed)
    } finally {
      await p.keyboard.up('Shift')
    }
    await stable()
    assert.equal(await p.evaluate(() => bridgeState.power), 1)
    await p.mouse.click(...speed, { button: 'right' })
    assert(
      await p.evaluate(
        () =>
          !document.querySelector(
            '#sky-menu:not([hidden]),#body-menu:not([hidden]),#context:not([hidden])',
          ),
      ),
    )
    await p.keyboard.down('Control')
    try {
      await p.mouse.click(...speed)
    } finally {
      await p.keyboard.up('Control')
    }
    await stable()
    assert.equal(await p.evaluate(() => bridgeState.power), 1)
    // The lower row is large enough to use even when the face above it
    // is partly outside a tall viewport. It points to the same screen.
    await point(...(await plate(704, 320)))
    await wait(() => bridgeState.angle > 0.3 && bridgeState.power > 1.5)
    await point(...(await plate(797, 20)))
    await wait(() => bridgeState.angle < 1e-6 && bridgeState.power === 1)
    await point(...(await plate(121, 126)))
    await wait(() => bridgeState.angle > 0.3 && bridgeState.power > 1.5)
    await point(...(await plate(121, 126)))
    await wait(() => bridgeState.angle < 1e-6 && bridgeState.power === 1)
    await point(...(await plate(797, 20)))
    await wait(() => bridgeState.angle > 0.3 && bridgeState.power > 1.5)
    const mark = await p.evaluate(visibleMark)
    assert(mark)
    await point(mark.x, mark.y)
    await wait(
      ({ id, km }) => bridgeState.selected === id && Math.abs(parseFloat(window.readout) - km) < 0.45,
      mark,
    )
    await stable()
    assert(Math.abs((await p.evaluate(() => bridgeState.bearing)) - initial) < 0.001)
    assert(
      await p.evaluate(() => window.identity?.length > 0 && Array.from(window.identity).length <= 6),
    )
    await snapshot(small ? 'radar-small' : 'radar-aim')
    if (small) {
      await p.setViewportSize({ width: 844, height: 390 })
      await wait(() => innerWidth === 844 && bridgeState.angle > 0.3)
      await p.waitForTimeout(180)
    }
    await point(...(await plate(797, 20)))
    await wait(() => bridgeState.angle < 1e-6 && bridgeState.power === 1)
    await stable()
    const drag = await plate(512, 126)
    await p.mouse.move(...drag)
    await p.mouse.down()
    await p.mouse.move(drag[0] + 71, drag[1] - 38, { steps: 6 })
    await p.mouse.up()
    await wait(() => bridgeState.angle > 0.11 && bridgeState.power === 1)
    await home()
    await stable()
    assert.deepEqual(errors, [])
    console.log('PASS physical monitor, static hull, close-up, radar selection and return', {
      small,
      speed,
      metal,
      marks: await p.evaluate(() => bridgeState.contacts.length),
      commands,
    })
  },
  { states: [fromSeam(2.65, -8.2)], prepare, touch: small, serverBinary: process.env.SW_SYSTEM_SERVER },
)
