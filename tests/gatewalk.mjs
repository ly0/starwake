// Read the projected landing and receiver sphere on the preview,
// then fly both steps manually on a separate, isolated simulation.
import { game } from './harness.mjs'
import { coastFrame } from './coastframe.mjs'
import assert from 'node:assert/strict'
import { gateKey, gateWay } from '../web/galaxy.js'
import { doorway, approachVector, move } from '../web/lightyear.js'
import { viewingBox, getFrame, screenSpace, gatePad } from '../web/voyageframe.js'

await game(async (pilot) => {
  const { p, click, wait, snapshot } = await pilot(1580, 960)
  await p.emulateMedia({ reducedMotion: 'reduce' })
  const key = (k) => p.keyboard.press(k)
  const viewer = p.locator('dialog.voyage')
  const name = await p.evaluate(() => messages.self.id)
  const ref = doorway(0, 34)
  const chart = async (way) => {
    await click('.orbital-row[data-way="' + way + '"]')
    await click('.orbit-target [data-doorway]')
    await wait(() => document.querySelector('.voyage')?.dataset.render)
  }
  async function select(i) {
    await click('.voyage [data-stage="' + i + '"]')
    await wait((n) => document.querySelector('.voyage')?.dataset.step === String(n), i)
    await p.waitForTimeout(245)
  }
  const predicted = async (i, expected) => {
    await select(i)
    const s = ref.shots[i]
    assert.equal(await viewer.getAttribute('data-site'), String(s.p.way))
    assert.equal(s.drop, i === 4 ? 7.8 : 12)
    if (i === 4) assert.match(await viewer.innerText(), /观测带距门/)
    const pad = gatePad(name, s)
    if(i === 4) assert.deepEqual(pad, approachVector(name, s.drop + 1.333))
    else {
      assert.equal(pad, null)
      assert.match(await viewer.innerText(), /方位随机/)
      assert.doesNotMatch(await viewer.innerText(), /默认接收位置/)
    }
    const rect = await viewer.locator('canvas').boundingBox()
    const box = viewingBox(rect.width, rect.height)
    const camera = screenSpace(getFrame(s, box, null, name), box)
    const point = camera.project(pad ? move(s.p, pad) : s.p)
    await p.mouse.move(point.x + rect.x, point.y + rect.y)
    await viewer.locator('.voyage-tip').waitFor({ state: 'visible' })
    const text = await viewer.locator('.voyage-tip').innerText()
    assert.ok(text.includes(expected) && text.includes(s.drop + ' km'), text)
    await snapshot('gatewalk-' + i)
    return pad
  }
  const actual = async (from, to, point, coast) => {
    const id = gateKey(from, to)
    const [x, y, z, rim, ports, exits, frame, speed] = await p.evaluate((key) => {
      const items = messages.scene.entities,
        me = items.find((i) => i.id === messages.self.id),
        gate = items.find((i) => i.id === key)
      return [
        me.x - gate.x,
        gate.y - me.y,
        (me.z || 0) - (gate.z || 0),
        gate.rimM / 1000,
        items.filter((i) => i.kind === 'station').length,
        items.filter((i) => i.kind === 'gate').length,
        messages.scene.frame, messages.self.speed,
      ]
    }, id)
    assert.equal(rim, 1.333)
    // The preview denotes the point of emergence. Advance its inbound
    // vector to the actual server frame using the ship's stopping law.
    const predicted = coast?.(frame)
    if(predicted) assert.equal(predicted.speed,speed)
    const factor=point?1-predicted.km/Math.hypot(...point):1
    const residual = point ? Math.hypot(x-point[0]*factor,y-point[1]*factor,z) : Math.abs(Math.hypot(x,y,z)-rim-12)
    console.log(
      'gate',
      from,
      gateWay(from, to),
      'km',
      Math.hypot(x, y, z) - rim,
      'error',
      residual * 1000,
      'm',
      ports,
      exits,
    )
    assert.ok(residual <= Math.SQRT2 * 0.005 + 1e-7)
    assert.equal(ports, 0)
    assert.equal(exits, 1)
  }
  await key('.')
  await click('.sky-filter [data-changes*="gates"]')
  await chart(35)
  await select(3)
  assert.equal(await viewer.getAttribute('data-type'), 'deep')
  assert.match(await viewer.locator('.voyage-value').innerText(), /21\.26 AU/)
  await snapshot('gatewalk-deep')
  await key('Escape')
  await viewer.waitFor({ state: 'detached' })
  await chart(34)
  const a = await predicted(4, '折航落点')
  const b = await predicted(6, '接收球面')
  await key('Escape')
  await viewer.waitFor({ state: 'detached' })
  assert.ok(await p.locator('.local-sky').isVisible())
  await click('.orbit-target [data-do=setOrbit]')
  await wait(()=>messages.self.action==='cross')
  const coast=coastFrame(...await p.evaluate(()=>[messages.scene,messages.brief.stats.drive]))
  await wait(
    () => messages.scene.sector.orbit === 34 && messages.self.action === 'idle',
    null,
    26000,
  )
  await actual(0, 16, a, coast)
  await click('#rows [data-select="' + gateKey(0, 16) + '"]')
  await key('d')
  await wait(() => messages.scene.sector.id === 16, null, 21000)
  await actual(16, 0, b)
  console.log(
    'PASS direct gate preview, deep space, projected landing and whole receiving sphere agree with live arrivals and no local port',
  )
})
